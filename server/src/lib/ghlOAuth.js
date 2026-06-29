/** GoHighLevel OAuth + API helpers. */

const GHL_AUTHORIZE = 'https://marketplace.gohighlevel.com/oauth/chooselocation';
const GHL_TOKEN = 'https://services.leadconnectorhq.com/oauth/token';
const GHL_API = 'https://services.leadconnectorhq.com';

const DEFAULT_SCOPES = [
  'contacts.readonly',
  'contacts.write',
  'locations.readonly',
  'users.readonly',
  'conversations.write',
  'conversations.readonly',
].join(' ');

function ghlClientId() {
  return process.env.GHL_CLIENT_ID || process.env.GHL_OAUTH_CLIENT_ID;
}

function ghlClientSecret() {
  return process.env.GHL_CLIENT_SECRET || process.env.GHL_OAUTH_CLIENT_SECRET;
}

export function ghlOAuthConfigured() {
  return Boolean(ghlClientId() && ghlClientSecret());
}

export function ghlRedirectUri(req) {
  return process.env.GHL_OAUTH_REDIRECT_URI
    || `${(process.env.API_PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '')}/api/lcp/integrations/ghl/callback`;
}

export function buildGhlAuthorizeUrl(state, req) {
  const clientId = ghlClientId();
  if (!clientId) throw new Error('GHL_CLIENT_ID is not configured');

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: ghlRedirectUri(req),
    scope: process.env.GHL_OAUTH_SCOPES || DEFAULT_SCOPES,
    state,
  });

  return `${GHL_AUTHORIZE}?${params}`;
}

async function ghlFormPost(body) {
  const res = await fetch(GHL_TOKEN, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body).toString(),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error_description || data.message || data.error || 'GHL OAuth failed');
  }
  return data;
}

export async function exchangeGhlCode(code, req) {
  const clientId = ghlClientId();
  const clientSecret = ghlClientSecret();
  if (!clientId || !clientSecret) throw new Error('GHL OAuth credentials not configured');

  return ghlFormPost({
    grant_type: 'authorization_code',
    client_id: clientId,
    client_secret: clientSecret,
    code,
    redirect_uri: ghlRedirectUri(req),
  });
}

export async function refreshGhlTokens(refreshToken) {
  const clientId = ghlClientId();
  const clientSecret = ghlClientSecret();
  if (!clientId || !clientSecret) throw new Error('GHL OAuth credentials not configured');

  return ghlFormPost({
    grant_type: 'refresh_token',
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
  });
}

async function ghlGet(path, accessToken, locationId) {
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    Version: '2021-07-28',
  };
  if (locationId) headers.LocationId = locationId;

  const res = await fetch(`${GHL_API}${path}`, { headers });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || data.error || 'GHL API error');
  }
  return data;
}

export async function fetchGhlLocationName(accessToken, locationId) {
  try {
    const data = await ghlGet(`/locations/${locationId}`, accessToken, locationId);
    return data.location?.name || data.name || locationId;
  } catch {
    return locationId;
  }
}

export async function listGhlContacts(accessToken, locationId) {
  const contacts = [];
  let skip = 0;
  const limit = 100;

  for (let page = 0; page < 50; page++) {
    const qs = new URLSearchParams({ locationId, limit: String(limit), skip: String(skip) });
    const data = await ghlGet(`/contacts/?${qs}`, accessToken, locationId);
    const batch = data.contacts || data.data || [];
    contacts.push(...batch);
    if (batch.length < limit) break;
    skip += limit;
  }

  return contacts;
}

export function ghlContactToParsed(contact, locationId) {
  const tags = contact.tags || [];
  const tagList = Array.isArray(tags) ? tags : String(tags).split(',').map((t) => t.trim());
  const custom = contact.customFields || contact.custom_fields || {};

  return {
    eventType: 'oauth.sync',
    ghlContactId: contact.id || contact.contactId,
    ghlLocationId: locationId,
    companyName: contact.companyName || contact.company_name || contact.businessName
      || [contact.firstName || contact.first_name, contact.lastName || contact.last_name].filter(Boolean).join(' ')
      || contact.email
      || 'GHL Client',
    contactName: contact.contactName || contact.name
      || [contact.firstName || contact.first_name, contact.lastName || contact.last_name].filter(Boolean).join(' ')
      || null,
    contactEmail: (contact.email || contact.contactEmail)?.toLowerCase() || null,
    contactPhone: contact.phone || contact.phoneNumber || null,
    packageName: custom.package || custom.package_name || tagList.find((t) => /ghl|pro|starter|agency/i.test(t)) || null,
    notes: 'Synced via GHL OAuth',
  };
}
