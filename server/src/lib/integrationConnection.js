/** Shared OAuth connection storage and token refresh. */

import crypto from 'crypto';
import { encryptSecret, decryptSecret } from './integrationCrypto.js';
import { logIntegrationAudit } from './integrationAudit.js';
import { refreshGhlTokens } from './ghlOAuth.js';
import { refreshStripeTokens } from './stripeOAuth.js';

export function publicApiBase(req) {
  return (process.env.API_PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
}

export function clientAppUrl(path = '') {
  const base = (process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].trim().replace(/\/$/, '');
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

export async function createOAuthState(prisma, { provider, userId }) {
  const state = crypto.randomBytes(24).toString('hex');
  const expiresAt = new Date(Date.now() + 15 * 60_000);
  await prisma.lcpOAuthState.create({
    data: { state, provider, userId, expiresAt },
  });
  await prisma.lcpOAuthState.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  return state;
}

export async function consumeOAuthState(prisma, state, provider) {
  const row = await prisma.lcpOAuthState.findUnique({ where: { state } });
  if (!row || row.provider !== provider || row.expiresAt < new Date()) {
    return null;
  }
  await prisma.lcpOAuthState.delete({ where: { id: row.id } });
  return row;
}

export async function getConnection(prisma, provider) {
  return prisma.lcpIntegrationConnection.findUnique({ where: { provider } });
}

export async function updateConnectionTokens(prisma, provider, { accessToken, refreshToken, expiresAt, scope }) {
  const data = {
    accessTokenEnc: encryptSecret(accessToken),
    expiresAt: expiresAt || null,
    status: 'connected',
    lastError: null,
  };
  if (refreshToken) data.refreshTokenEnc = encryptSecret(refreshToken);
  if (scope) data.scope = scope;
  await prisma.lcpIntegrationConnection.update({ where: { provider }, data });
}

export async function saveConnection(prisma, {
  provider, accessToken, refreshToken, expiresAt, scope,
  externalAccountId, externalAccountName, metadata, userId,
}) {
  const data = {
    status: 'connected',
    accessTokenEnc: encryptSecret(accessToken),
    refreshTokenEnc: refreshToken ? encryptSecret(refreshToken) : null,
    expiresAt: expiresAt || null,
    scope: scope || null,
    externalAccountId: externalAccountId || null,
    externalAccountName: externalAccountName || null,
    metadata: metadata ? JSON.stringify(metadata) : null,
    connectedByUserId: userId || null,
    lastError: null,
  };

  const conn = await prisma.lcpIntegrationConnection.upsert({
    where: { provider },
    create: { provider, ...data },
    update: data,
  });

  await logIntegrationAudit(prisma, {
    provider,
    userId,
    action: 'connected',
    detail: externalAccountName || externalAccountId || 'OAuth connection established',
  });

  return conn;
}

export async function disconnectConnection(prisma, provider, userId) {
  const conn = await getConnection(prisma, provider);
  if (!conn) return null;

  await prisma.lcpIntegrationConnection.update({
    where: { provider },
    data: {
      status: 'disconnected',
      accessTokenEnc: null,
      refreshTokenEnc: null,
      expiresAt: null,
      lastError: null,
    },
  });

  await logIntegrationAudit(prisma, {
    provider,
    userId,
    action: 'disconnected',
    detail: conn.externalAccountName || conn.externalAccountId || provider,
  });

  return conn;
}

export async function getValidAccessToken(prisma, provider) {
  const conn = await getConnection(prisma, provider);
  if (!conn || conn.status !== 'connected' || !conn.accessTokenEnc) {
    return { conn, accessToken: null, error: 'Not connected' };
  }

  const accessToken = decryptSecret(conn.accessTokenEnc);
  const refreshToken = conn.refreshTokenEnc ? decryptSecret(conn.refreshTokenEnc) : null;
  const needsRefresh = conn.expiresAt && conn.expiresAt.getTime() < Date.now() + 120_000;

  if (!needsRefresh) {
    return { conn, accessToken, refreshToken };
  }

  if (!refreshToken) {
    return { conn, accessToken, error: 'Token expired — reconnect required' };
  }

  try {
    const refreshed = provider === 'ghl'
      ? await refreshGhlTokens(refreshToken)
      : await refreshStripeTokens(refreshToken);

    const expiresAt = refreshed.expires_in
      ? new Date(Date.now() + refreshed.expires_in * 1000)
      : null;

    await updateConnectionTokens(prisma, provider, {
      accessToken: refreshed.access_token,
      refreshToken: refreshed.refresh_token || refreshToken,
      expiresAt,
      scope: refreshed.scope || conn.scope,
    });

    await logIntegrationAudit(prisma, {
      provider,
      userId: conn.connectedByUserId,
      action: 'token_refreshed',
      detail: 'Access token refreshed automatically',
    });

    return { conn, accessToken: refreshed.access_token, refreshToken: refreshed.refresh_token || refreshToken };
  } catch (e) {
    await prisma.lcpIntegrationConnection.update({
      where: { provider },
      data: { status: 'error', lastError: e.message },
    });
    return { conn, accessToken: null, error: e.message };
  }
}

export function connectionPublicView(conn) {
  if (!conn) return { connected: false, status: 'disconnected' };
  let metadata = null;
  try {
    metadata = conn.metadata ? JSON.parse(conn.metadata) : null;
  } catch {
    metadata = null;
  }
  return {
    connected: conn.status === 'connected' && Boolean(conn.accessTokenEnc),
    status: conn.status,
    externalAccountId: conn.externalAccountId,
    externalAccountName: conn.externalAccountName,
    scope: conn.scope,
    lastSyncAt: conn.lastSyncAt,
    lastError: conn.lastError,
    expiresAt: conn.expiresAt,
    connectedAt: conn.updatedAt,
    metadata,
  };
}
