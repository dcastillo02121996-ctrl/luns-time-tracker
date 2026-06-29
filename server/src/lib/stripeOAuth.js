/** Stripe Connect OAuth + API helpers. */

const STRIPE_OAUTH_AUTHORIZE = 'https://connect.stripe.com/oauth/authorize';
const STRIPE_OAUTH_TOKEN = 'https://connect.stripe.com/oauth/token';
const STRIPE_API = 'https://api.stripe.com/v1';

function stripeClientId() {
  return process.env.STRIPE_CONNECT_CLIENT_ID || process.env.STRIPE_CLIENT_ID;
}

function stripePlatformSecret() {
  return process.env.STRIPE_SECRET_KEY;
}

export function stripeOAuthConfigured() {
  return Boolean(stripeClientId() && stripePlatformSecret());
}

export function stripeRedirectUri(req) {
  return process.env.STRIPE_OAUTH_REDIRECT_URI
    || `${(process.env.API_PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '')}/api/lcp/integrations/stripe/callback`;
}

export function buildStripeAuthorizeUrl(state, req) {
  const clientId = stripeClientId();
  if (!clientId) throw new Error('STRIPE_CONNECT_CLIENT_ID is not configured');

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    scope: 'read_write',
    state,
    redirect_uri: stripeRedirectUri(req),
  });

  return `${STRIPE_OAUTH_AUTHORIZE}?${params}`;
}

async function stripeFormPost(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body).toString(),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error_description || data.error?.message || data.error || 'Stripe OAuth failed');
  }
  return data;
}

export async function exchangeStripeCode(code, req) {
  const secret = stripePlatformSecret();
  if (!secret) throw new Error('STRIPE_SECRET_KEY is not configured');

  return stripeFormPost(STRIPE_OAUTH_TOKEN, {
    grant_type: 'authorization_code',
    client_secret: secret,
    code,
    redirect_uri: stripeRedirectUri(req),
  });
}

export async function refreshStripeTokens(refreshToken) {
  const secret = stripePlatformSecret();
  if (!secret) throw new Error('STRIPE_SECRET_KEY is not configured');

  return stripeFormPost(STRIPE_OAUTH_TOKEN, {
    grant_type: 'refresh_token',
    client_secret: secret,
    refresh_token: refreshToken,
  });
}

export async function deauthorizeStripe(stripeUserId) {
  const secret = stripePlatformSecret();
  const clientId = stripeClientId();
  if (!secret || !clientId || !stripeUserId) return;

  await stripeFormPost('https://connect.stripe.com/oauth/deauthorize', {
    client_secret: secret,
    client_id: clientId,
    stripe_user_id: stripeUserId,
  });
}

async function stripeGet(path, accessToken, stripeAccount) {
  const headers = { Authorization: `Bearer ${accessToken}` };
  if (stripeAccount) headers['Stripe-Account'] = stripeAccount;

  const res = await fetch(`${STRIPE_API}${path}`, { headers });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || 'Stripe API error');
  }
  return data;
}

export async function fetchStripeAccountName(accessToken, stripeAccountId) {
  try {
    const acct = await stripeGet(`/accounts/${stripeAccountId}`, accessToken);
    return acct.business_profile?.name || acct.settings?.dashboard?.display_name || stripeAccountId;
  } catch {
    return stripeAccountId;
  }
}

/** OAuth access token is account-scoped — no Stripe-Account header needed. */
export async function listStripeSubscriptions(accessToken) {
  const subs = [];
  let startingAfter = null;

  for (let page = 0; page < 20; page++) {
    const qs = new URLSearchParams({ limit: '100', status: 'all' });
    if (startingAfter) qs.set('starting_after', startingAfter);
    const data = await stripeGet(`/subscriptions?${qs}`, accessToken);
    subs.push(...(data.data || []));
    if (!data.has_more) break;
    startingAfter = data.data?.[data.data.length - 1]?.id;
    if (!startingAfter) break;
  }

  return subs;
}

export async function getStripeCustomer(accessToken, customerId) {
  return stripeGet(`/customers/${customerId}`, accessToken);
}
