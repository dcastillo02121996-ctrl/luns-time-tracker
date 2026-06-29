/** Log inbound integration webhooks for debugging and audit. */

export async function logWebhookEvent(prisma, {
  provider, eventType, clientId, payload, status, detail,
}) {
  try {
    const payloadStr = payload
      ? (typeof payload === 'string' ? payload : JSON.stringify(payload)).slice(0, 8000)
      : null;
    await prisma.lcpWebhookEvent.create({
      data: {
        provider,
        eventType: eventType || null,
        clientId: clientId || null,
        payload: payloadStr,
        status: status || 'processed',
        detail: detail || null,
      },
    });
  } catch (e) {
    console.error('[LCP webhook log]', e.message);
  }
}

export function publicApiBase(req) {
  return (process.env.API_PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
}

export function integrationStatus() {
  return {
    ghl: {
      secretConfigured: Boolean(process.env.GHL_WEBHOOK_SECRET),
      apiKeyConfigured: Boolean(process.env.GHL_API_KEY),
      oauthConfigured: Boolean(process.env.GHL_CLIENT_ID || process.env.GHL_OAUTH_CLIENT_ID),
      locationId: process.env.GHL_LOCATION_ID || null,
    },
    stripe: {
      secretKeyConfigured: Boolean(process.env.STRIPE_SECRET_KEY),
      webhookSecretConfigured: Boolean(process.env.STRIPE_WEBHOOK_SECRET),
      oauthConfigured: Boolean(process.env.STRIPE_CONNECT_CLIENT_ID || process.env.STRIPE_CLIENT_ID),
      publishableKey: process.env.STRIPE_PUBLISHABLE_KEY || null,
    },
    notion: {
      tokenConfigured: Boolean(process.env.NOTION_API_TOKEN),
      databaseId: process.env.NOTION_KB_DATABASE_ID || null,
    },
  };
}
