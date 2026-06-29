/** Pull Stripe subscriptions into LCP after OAuth connect. */

import { listStripeSubscriptions, getStripeCustomer } from './stripeOAuth.js';
import { upsertStripeSubscription } from './lcpStripe.js';
import { defaultOnboardingSteps } from './lcp.js';
import { logIntegrationAudit } from './integrationAudit.js';

export async function syncStripeSubscriptions(prismaClient, accessToken, _stripeAccountId, userId) {
  const subscriptions = await listStripeSubscriptions(accessToken);
  let synced = 0;
  let created = 0;

  for (const sub of subscriptions) {
    const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer?.id;
    if (!customerId) continue;

    let client = await prismaClient.lcpClient.findUnique({ where: { stripeCustomerId: customerId } });

    if (!client) {
      let email = null;
      let name = null;
      try {
        const customer = await getStripeCustomer(accessToken, customerId);
        email = customer.email?.toLowerCase() || null;
        name = customer.name || customer.description || null;
      } catch {
        /* ignore */
      }

      if (email) {
        client = await prismaClient.lcpClient.findFirst({ where: { contactEmail: email } });
      }

      if (!client) {
        client = await prismaClient.lcpClient.create({
          data: {
            companyName: name || email?.split('@')[0] || 'Stripe Client',
            contactName: name,
            contactEmail: email,
            stripeCustomerId: customerId,
            status: 'onboarding',
            signupDate: new Date(sub.created * 1000),
            notes: 'Created via Stripe OAuth sync',
            onboardingSteps: { create: defaultOnboardingSteps() },
          },
        });
        created++;
      } else if (!client.stripeCustomerId) {
        await prismaClient.lcpClient.update({
          where: { id: client.id },
          data: { stripeCustomerId: customerId },
        });
      }
    }

    await upsertStripeSubscription(prismaClient, client, sub);
    synced++;
  }

  await prismaClient.lcpIntegrationConnection.update({
    where: { provider: 'stripe' },
    data: { lastSyncAt: new Date(), lastError: null },
  });

  await logIntegrationAudit(prismaClient, {
    provider: 'stripe',
    userId,
    action: 'sync_complete',
    detail: `${synced} subscriptions · ${created} new clients`,
  });

  return { synced, created, updated: synced - created, total: subscriptions.length };
}
