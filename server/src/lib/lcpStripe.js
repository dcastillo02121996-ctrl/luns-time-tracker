/** Stripe webhook handling — syncs billing to LCP subscriptions. */

import crypto from 'crypto';
import { defaultOnboardingSteps, logAudit } from './lcp.js';
import { defaultMrrForPackage } from './lcpGhl.js';
import { logWebhookEvent } from './lcpIntegrations.js';

export const STRIPE_PRICE_MRR = {
  // Map Stripe Price IDs from env: STRIPE_PRICE_GHL_PRO=price_xxx
};

export function stripePriceToMrr(priceId) {
  if (!priceId) return null;
  const envMap = {
    [process.env.STRIPE_PRICE_GHL_PRO]: 297,
    [process.env.STRIPE_PRICE_GHL_STARTER]: 97,
    [process.env.STRIPE_PRICE_GHL_AGENCY]: 497,
  };
  if (envMap[priceId]) return envMap[priceId];
  return null;
}

export function verifyStripeSignature(rawBody, signatureHeader, secret) {
  if (!secret || !signatureHeader) return null;
  const parts = {};
  for (const item of signatureHeader.split(',')) {
    const [k, v] = item.split('=');
    parts[k.trim()] = v;
  }
  const timestamp = parts.t;
  const sig = parts.v1;
  if (!timestamp || !sig) return null;

  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (age > 300) return null;

  const signedPayload = `${timestamp}.${rawBody}`;
  const expected = crypto.createHmac('sha256', secret).update(signedPayload, 'utf8').digest('hex');
  if (expected !== sig) return null;

  return JSON.parse(rawBody);
}

function centsToDollars(cents) {
  return cents ? Math.round(cents) / 100 : 0;
}

async function findClientByStripe(prisma, customerId, email, metadata) {
  if (metadata?.lcpClientId) {
    const c = await prisma.lcpClient.findUnique({ where: { id: metadata.lcpClientId } });
    if (c) return c;
  }
  if (customerId) {
    const c = await prisma.lcpClient.findUnique({ where: { stripeCustomerId: customerId } });
    if (c) return c;
  }
  if (email) {
    return prisma.lcpClient.findFirst({ where: { contactEmail: email.toLowerCase() } });
  }
  return null;
}

export async function upsertStripeSubscription(prisma, client, subObject) {
  const priceId = subObject.items?.data?.[0]?.price?.id || subObject.plan?.id;
  const amount = stripePriceToMrr(priceId)
    ?? centsToDollars(subObject.items?.data?.[0]?.price?.unit_amount)
    ?? defaultMrrForPackage(client.packageName);

  const statusMap = {
    active: 'active',
    trialing: 'trialing',
    past_due: 'past_due',
    canceled: 'cancelled',
    unpaid: 'past_due',
  };
  const billingStatus = statusMap[subObject.status] || 'active';
  const isCancelled = subObject.status === 'canceled' || subObject.cancel_at_period_end;

  const data = {
    monthlyRevenue: amount,
    billingSource: 'stripe',
    billingStatus,
    stripeSubscriptionId: subObject.id,
    stripePriceId: priceId || null,
    cancelledAt: isCancelled ? new Date(subObject.canceled_at * 1000 || Date.now()) : null,
    cancelReason: isCancelled ? 'Stripe subscription ended' : null,
  };

  const existing = await prisma.lcpSubscription.findUnique({ where: { clientId: client.id } });
  if (existing) {
    return prisma.lcpSubscription.update({ where: { id: existing.id }, data });
  }
  return prisma.lcpSubscription.create({
    data: { clientId: client.id, startedAt: new Date(), ...data },
  });
}

export async function handleStripeEvent(prisma, event) {
  const type = event.type;
  const obj = event.data?.object;

  if (type === 'checkout.session.completed') {
    const email = obj.customer_email || obj.customer_details?.email;
    const customerId = typeof obj.customer === 'string' ? obj.customer : obj.customer?.id;
    let client = await findClientByStripe(prisma, customerId, email, obj.metadata);

    if (!client && email) {
      client = await prisma.lcpClient.create({
        data: {
          companyName: obj.metadata?.companyName || email.split('@')[0],
          contactEmail: email.toLowerCase(),
          contactName: obj.metadata?.contactName || null,
          packageName: obj.metadata?.packageName || null,
          stripeCustomerId: customerId || null,
          status: 'onboarding',
          signupDate: new Date(),
          notes: 'Created via Stripe checkout',
          onboardingSteps: { create: defaultOnboardingSteps() },
        },
      });
      await logAudit(prisma, client.id, null, 'stripe_checkout_create', type);
    } else if (client && customerId && !client.stripeCustomerId) {
      await prisma.lcpClient.update({
        where: { id: client.id },
        data: { stripeCustomerId: customerId },
      });
    }

    if (client && obj.subscription) {
      await logAudit(prisma, client.id, null, 'stripe_checkout', `subscription ${obj.subscription}`);
    }
    return { action: 'checkout', clientId: client?.id };
  }

  if (type.startsWith('customer.subscription.')) {
    const customerId = typeof obj.customer === 'string' ? obj.customer : obj.customer?.id;
    const client = await findClientByStripe(prisma, customerId, null, obj.metadata);
    if (!client) return { action: 'ignored', reason: 'no matching client' };

    if (type === 'customer.subscription.deleted' || obj.status === 'canceled') {
      const sub = await prisma.lcpSubscription.findUnique({ where: { clientId: client.id } });
      if (sub) {
        await prisma.lcpSubscription.update({
          where: { id: sub.id },
          data: {
            billingStatus: 'cancelled',
            cancelledAt: new Date(),
            cancelReason: 'Stripe subscription deleted',
          },
        });
      }
      await prisma.lcpClient.update({ where: { id: client.id }, data: { status: 'cancelled' } });
      await logAudit(prisma, client.id, null, 'stripe_cancel', type);
      return { action: 'cancelled', clientId: client.id };
    }

    await upsertStripeSubscription(prisma, client, obj);
    if (client.status === 'lead' || client.status === 'onboarding') {
      await prisma.lcpClient.update({ where: { id: client.id }, data: { status: 'onboarding' } });
    }
    await logAudit(prisma, client.id, null, 'stripe_subscription_sync', `${type} · ${obj.status}`);
    return { action: 'synced', clientId: client.id };
  }

  if (type === 'invoice.payment_failed') {
    const customerId = typeof obj.customer === 'string' ? obj.customer : obj.customer?.id;
    const client = await findClientByStripe(prisma, customerId, null, {});
    if (client) {
      const sub = await prisma.lcpSubscription.findUnique({ where: { clientId: client.id } });
      if (sub) {
        await prisma.lcpSubscription.update({
          where: { id: sub.id },
          data: { billingStatus: 'past_due' },
        });
      }
      await prisma.lcpSupportTicket.create({
        data: {
          clientId: client.id,
          title: 'Stripe payment failed',
          description: `Invoice ${obj.id} — follow up with client on billing.`,
          priority: 'high',
          category: 'billing',
          source: 'stripe',
        },
      });
      return { action: 'payment_failed', clientId: client.id };
    }
  }

  return { action: 'ignored', reason: type };
}
