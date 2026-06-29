import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/async.js';
import { parseGhlWebhook, upsertClientFromGhl, PACKAGE_MRR_DEFAULTS } from '../lib/lcpGhl.js';
import { integrationStatus, logWebhookEvent } from '../lib/lcpIntegrations.js';
import { LCP_AUTOMATION_PLAYBOOK } from '../lib/lcpPlaybook.js';
import {
  createOAuthState,
  consumeOAuthState,
  saveConnection,
  disconnectConnection,
  getConnection,
  getValidAccessToken,
  connectionPublicView,
  clientAppUrl,
  publicApiBase,
} from '../lib/integrationConnection.js';
import {
  buildStripeAuthorizeUrl,
  exchangeStripeCode,
  deauthorizeStripe,
  fetchStripeAccountName,
  stripeOAuthConfigured,
} from '../lib/stripeOAuth.js';
import {
  buildGhlAuthorizeUrl,
  exchangeGhlCode,
  fetchGhlLocationName,
  ghlOAuthConfigured,
} from '../lib/ghlOAuth.js';
import { syncStripeSubscriptions } from '../lib/stripeSync.js';
import { syncGhlContacts } from '../lib/ghlSync.js';
import { logIntegrationAudit, listIntegrationAudit } from '../lib/integrationAudit.js';

const router = Router();

function requireOpsRole(req, res, next) {
  if (!['admin', 'manager'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  next();
}

function oauthRedirect(path, query = {}) {
  const qs = new URLSearchParams(query).toString();
  return `${clientAppUrl(path)}${qs ? `?${qs}` : ''}`;
}

// ─── Public OAuth callbacks (no JWT) ─────────────────────────────────────────

router.get('/stripe/callback', asyncHandler(async (req, res) => {
  const { code, state, error, error_description: errorDesc } = req.query;
  if (error) {
    return res.redirect(oauthRedirect('/lcp/integrations', { stripe: 'error', message: errorDesc || error }));
  }
  if (!code || !state) {
    return res.redirect(oauthRedirect('/lcp/integrations', { stripe: 'error', message: 'Missing OAuth code' }));
  }

  const oauthState = await consumeOAuthState(prisma, String(state), 'stripe');
  if (!oauthState) {
    return res.redirect(oauthRedirect('/lcp/integrations', { stripe: 'error', message: 'Invalid or expired OAuth state' }));
  }

  try {
    const tokens = await exchangeStripeCode(String(code), req);
    const stripeAccountId = tokens.stripe_user_id;
    const accountName = await fetchStripeAccountName(tokens.access_token, stripeAccountId);
    const expiresAt = tokens.expires_in ? new Date(Date.now() + tokens.expires_in * 1000) : null;

    await saveConnection(prisma, {
      provider: 'stripe',
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      expiresAt,
      scope: tokens.scope,
      externalAccountId: stripeAccountId,
      externalAccountName: accountName,
      metadata: { livemode: tokens.livemode, publishableKey: tokens.stripe_publishable_key },
      userId: oauthState.userId,
    });

    try {
      await syncStripeSubscriptions(prisma, tokens.access_token, stripeAccountId, oauthState.userId);
    } catch (syncErr) {
      await prisma.lcpIntegrationConnection.update({
        where: { provider: 'stripe' },
        data: { lastError: `Connected but sync failed: ${syncErr.message}` },
      });
    }

    return res.redirect(oauthRedirect('/lcp/integrations', { stripe: 'connected' }));
  } catch (e) {
    await logIntegrationAudit(prisma, {
      provider: 'stripe',
      userId: oauthState.userId,
      action: 'connect_failed',
      detail: e.message,
    });
    return res.redirect(oauthRedirect('/lcp/integrations', { stripe: 'error', message: e.message }));
  }
}));

router.get('/ghl/callback', asyncHandler(async (req, res) => {
  const { code, state, error, error_description: errorDesc } = req.query;
  if (error) {
    return res.redirect(oauthRedirect('/lcp/integrations', { ghl: 'error', message: errorDesc || error }));
  }
  if (!code || !state) {
    return res.redirect(oauthRedirect('/lcp/integrations', { ghl: 'error', message: 'Missing OAuth code' }));
  }

  const oauthState = await consumeOAuthState(prisma, String(state), 'ghl');
  if (!oauthState) {
    return res.redirect(oauthRedirect('/lcp/integrations', { ghl: 'error', message: 'Invalid or expired OAuth state' }));
  }

  try {
    const tokens = await exchangeGhlCode(String(code), req);
    const locationId = tokens.locationId || tokens.location_id;
    const locationName = locationId
      ? await fetchGhlLocationName(tokens.access_token, locationId)
      : 'GHL Location';
    const expiresAt = tokens.expires_in ? new Date(Date.now() + tokens.expires_in * 1000) : null;

    await saveConnection(prisma, {
      provider: 'ghl',
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      expiresAt,
      scope: tokens.scope,
      externalAccountId: locationId,
      externalAccountName: locationName,
      metadata: { companyId: tokens.companyId, userId: tokens.userId },
      userId: oauthState.userId,
    });

    if (locationId) {
      try {
        await syncGhlContacts(prisma, tokens.access_token, locationId, oauthState.userId);
      } catch (syncErr) {
        await prisma.lcpIntegrationConnection.update({
          where: { provider: 'ghl' },
          data: { lastError: `Connected but sync failed: ${syncErr.message}` },
        });
      }
    }

    return res.redirect(oauthRedirect('/lcp/integrations', { ghl: 'connected' }));
  } catch (e) {
    await logIntegrationAudit(prisma, {
      provider: 'ghl',
      userId: oauthState.userId,
      action: 'connect_failed',
      detail: e.message,
    });
    return res.redirect(oauthRedirect('/lcp/integrations', { ghl: 'error', message: e.message }));
  }
}));

// ─── Authenticated integration routes ────────────────────────────────────────

router.get('/status', authMiddleware, requireOpsRole, asyncHandler(async (req, res) => {
  const base = publicApiBase(req);
  const status = integrationStatus();
  const [stripeConn, ghlConn, recentEvents] = await Promise.all([
    getConnection(prisma, 'stripe'),
    getConnection(prisma, 'ghl'),
    prisma.lcpWebhookEvent.findMany({ orderBy: { createdAt: 'desc' }, take: 20 }),
  ]);

  res.json({
    ...status,
    oauth: {
      stripe: { configured: stripeOAuthConfigured(), ...connectionPublicView(stripeConn) },
      ghl: { configured: ghlOAuthConfigured(), ...connectionPublicView(ghlConn) },
    },
    urls: {
      ghlWebhook: `${base}/api/lcp/webhooks/ghl`,
      stripeWebhook: `${base}/api/lcp/webhooks/stripe`,
      stripeOAuthRedirect: `${base}/api/lcp/integrations/stripe/callback`,
      ghlOAuthRedirect: `${base}/api/lcp/integrations/ghl/callback`,
    },
    headers: {
      ghl: 'x-ghl-webhook-secret',
      stripe: 'stripe-signature (auto from Stripe dashboard)',
    },
    packageMrrDefaults: PACKAGE_MRR_DEFAULTS,
    stripePriceEnvVars: [
      'STRIPE_PRICE_GHL_PRO',
      'STRIPE_PRICE_GHL_STARTER',
      'STRIPE_PRICE_GHL_AGENCY',
    ],
    recentEvents,
  });
}));

router.get('/playbook', authMiddleware, requireOpsRole, asyncHandler(async (_req, res) => {
  res.json(LCP_AUTOMATION_PLAYBOOK);
}));

router.get('/audit', authMiddleware, requireOpsRole, asyncHandler(async (req, res) => {
  const provider = req.query.provider || undefined;
  const logs = await listIntegrationAudit(prisma, { limit: 50, provider });
  res.json(logs);
}));

router.get('/stripe/connect', authMiddleware, requireOpsRole, asyncHandler(async (req, res) => {
  if (!stripeOAuthConfigured()) {
    return res.status(503).json({ error: 'Stripe OAuth not configured. Set STRIPE_CONNECT_CLIENT_ID and STRIPE_SECRET_KEY.' });
  }
  const state = await createOAuthState(prisma, { provider: 'stripe', userId: req.user.id });
  const url = buildStripeAuthorizeUrl(state, req);
  await logIntegrationAudit(prisma, { provider: 'stripe', userId: req.user.id, action: 'connect_started' });
  res.json({ url });
}));

router.post('/stripe/disconnect', authMiddleware, requireOpsRole, asyncHandler(async (req, res) => {
  const conn = await getConnection(prisma, 'stripe');
  if (conn?.externalAccountId && conn.status === 'connected') {
    try {
      await deauthorizeStripe(conn.externalAccountId);
    } catch (e) {
      console.warn('[Stripe disconnect]', e.message);
    }
  }
  await disconnectConnection(prisma, 'stripe', req.user.id);
  res.json({ ok: true, message: 'Stripe disconnected' });
}));

router.post('/stripe/sync', authMiddleware, requireOpsRole, asyncHandler(async (req, res) => {
  const { accessToken, conn, error } = await getValidAccessToken(prisma, 'stripe');
  if (!accessToken || !conn?.externalAccountId) {
    return res.status(400).json({ error: error || 'Stripe is not connected' });
  }
  const result = await syncStripeSubscriptions(prisma, accessToken, conn.externalAccountId, req.user.id);
  res.json({ ok: true, ...result });
}));

router.post('/stripe/refresh', authMiddleware, requireOpsRole, asyncHandler(async (req, res) => {
  const { accessToken, error } = await getValidAccessToken(prisma, 'stripe');
  if (!accessToken) return res.status(400).json({ error: error || 'Refresh failed' });
  res.json({ ok: true, message: 'Stripe token refreshed' });
}));

router.get('/ghl/connect', authMiddleware, requireOpsRole, asyncHandler(async (req, res) => {
  if (!ghlOAuthConfigured()) {
    return res.status(503).json({ error: 'GHL OAuth not configured. Set GHL_CLIENT_ID and GHL_CLIENT_SECRET.' });
  }
  const state = await createOAuthState(prisma, { provider: 'ghl', userId: req.user.id });
  const url = buildGhlAuthorizeUrl(state, req);
  await logIntegrationAudit(prisma, { provider: 'ghl', userId: req.user.id, action: 'connect_started' });
  res.json({ url });
}));

router.post('/ghl/disconnect', authMiddleware, requireOpsRole, asyncHandler(async (req, res) => {
  await disconnectConnection(prisma, 'ghl', req.user.id);
  res.json({ ok: true, message: 'GHL disconnected' });
}));

router.post('/ghl/sync', authMiddleware, requireOpsRole, asyncHandler(async (req, res) => {
  const { accessToken, conn, error } = await getValidAccessToken(prisma, 'ghl');
  if (!accessToken || !conn?.externalAccountId) {
    return res.status(400).json({ error: error || 'GHL is not connected' });
  }
  const result = await syncGhlContacts(prisma, accessToken, conn.externalAccountId, req.user.id);
  res.json({ ok: true, ...result });
}));

router.post('/ghl/refresh', authMiddleware, requireOpsRole, asyncHandler(async (req, res) => {
  const { accessToken, error } = await getValidAccessToken(prisma, 'ghl');
  if (!accessToken) return res.status(400).json({ error: error || 'Refresh failed' });
  res.json({ ok: true, message: 'GHL token refreshed' });
}));

router.post('/test/ghl', authMiddleware, requireOpsRole, asyncHandler(async (req, res) => {
  const parsed = parseGhlWebhook(req.body || {});
  const result = await upsertClientFromGhl(prisma, parsed);
  await logWebhookEvent(prisma, {
    provider: 'ghl',
    eventType: parsed.eventType,
    clientId: result.client?.id,
    payload: req.body,
    status: result.action === 'ignored' ? 'ignored' : 'processed',
    detail: `test · ${result.action}`,
  });
  res.json({ ok: true, ...result, clientId: result.client?.id });
}));

export default router;
