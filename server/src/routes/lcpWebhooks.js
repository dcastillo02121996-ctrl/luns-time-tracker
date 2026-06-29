import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { asyncHandler } from '../middleware/async.js';
import { parseGhlWebhook, upsertClientFromGhl } from '../lib/lcpGhl.js';
import { logWebhookEvent } from '../lib/lcpIntegrations.js';
import { verifyStripeSignature, handleStripeEvent } from '../lib/lcpStripe.js';

const router = Router();

function verifyGhlSecret(req, res, next) {
  const configured = process.env.GHL_WEBHOOK_SECRET;
  if (!configured) {
    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({ error: 'GHL_WEBHOOK_SECRET not configured' });
    }
    return next();
  }
  const provided = req.headers['x-ghl-webhook-secret']
    || req.headers['x-webhook-secret']
    || req.query.secret;
  if (provided !== configured) {
    return res.status(401).json({ error: 'Invalid webhook secret' });
  }
  next();
}

router.post('/ghl', verifyGhlSecret, asyncHandler(async (req, res) => {
  const parsed = parseGhlWebhook(req.body || {});
  let result;
  let status = 'processed';
  try {
    result = await upsertClientFromGhl(prisma, parsed);
    if (result.action === 'ignored') status = 'ignored';
  } catch (e) {
    await logWebhookEvent(prisma, {
      provider: 'ghl',
      eventType: parsed.eventType,
      payload: req.body,
      status: 'failed',
      detail: e.message,
    });
    throw e;
  }
  await logWebhookEvent(prisma, {
    provider: 'ghl',
    eventType: parsed.eventType,
    clientId: result.client?.id,
    payload: req.body,
    status,
    detail: result.action,
  });
  res.json({ ok: true, event: parsed.eventType, ...result, clientId: result.client?.id });
}));

router.get('/ghl', (_req, res) => {
  res.json({ ok: true, message: 'LCP GHL webhook endpoint ready — use POST' });
});

router.get('/stripe', (_req, res) => {
  res.json({ ok: true, message: 'LCP Stripe webhook endpoint ready — use POST from Stripe' });
});

export default router;

/** Stripe needs raw body — mount separately in index.js */
export const stripeWebhookHandler = asyncHandler(async (req, res) => {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const rawBody = req.body?.toString?.('utf8') || req.body;
  const sig = req.headers['stripe-signature'];

  let event;
  if (secret && sig) {
    event = verifyStripeSignature(rawBody, sig, secret);
    if (!event) {
      return res.status(400).json({ error: 'Invalid Stripe signature' });
    }
  } else if (process.env.NODE_ENV !== 'production') {
    event = typeof rawBody === 'string' ? JSON.parse(rawBody) : req.body;
  } else {
    return res.status(503).json({ error: 'STRIPE_WEBHOOK_SECRET not configured' });
  }

  let result;
  try {
    result = await handleStripeEvent(prisma, event);
  } catch (e) {
    await logWebhookEvent(prisma, {
      provider: 'stripe',
      eventType: event.type,
      payload: event,
      status: 'failed',
      detail: e.message,
    });
    throw e;
  }

  await logWebhookEvent(prisma, {
    provider: 'stripe',
    eventType: event.type,
    clientId: result.clientId,
    payload: { id: event.id, type: event.type },
    status: result.action === 'ignored' ? 'ignored' : 'processed',
    detail: result.action,
  });

  res.json({ ok: true, ...result });
});
