/** Password validation and reset token helpers. */

import crypto from 'crypto';

const MIN_LENGTH = 8;

export function validatePassword(password) {
  if (!password || password.length < MIN_LENGTH) {
    return `Password must be at least ${MIN_LENGTH} characters`;
  }
  return null;
}

export function normalizeEmail(email) {
  return email?.trim()?.toLowerCase() || '';
}

export function createResetToken() {
  return crypto.randomBytes(32).toString('hex');
}

export function resetExpiresAt(hours = 1) {
  return new Date(Date.now() + hours * 3600_000);
}

export function buildResetUrl(token) {
  const client = (process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].trim();
  return `${client.replace(/\/$/, '')}/reset-password?token=${token}`;
}

export async function sendPasswordResetEmail(email, resetUrl) {
  // Log for local dev. Configure SMTP_* in .env when ready for production email.
  console.log(`[Password reset] ${email} → ${resetUrl}`);
  return { sent: false, logged: true };
}
