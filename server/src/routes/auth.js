import { Router } from 'express';
import bcrypt from 'bcryptjs';
import prisma from '../lib/prisma.js';
import { authMiddleware, signToken, strictAdminMiddleware } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/async.js';
import {
  validatePassword,
  normalizeEmail,
  createResetToken,
  resetExpiresAt,
  buildResetUrl,
  sendPasswordResetEmail,
} from '../lib/password.js';

const router = Router();

const userPublicSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
  jobTitle: true,
  departmentId: true,
  department: { select: { id: true, name: true } },
};

function publicSignupAllowed() {
  return process.env.ALLOW_PUBLIC_SIGNUP !== 'false';
}

router.get('/config', (_req, res) => {
  res.json({
    allowPublicSignup: publicSignupAllowed(),
    minPasswordLength: 8,
  });
});

router.post('/login', asyncHandler(async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const { password } = req.body || {};
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !(await bcrypt.compare(password, user.password))) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  const token = signToken({ id: user.id, email: user.email, role: user.role, name: user.name });
  res.json({
    token,
    user: { id: user.id, email: user.email, role: user.role, name: user.name, jobTitle: user.jobTitle },
  });
}));

router.post('/register', asyncHandler(async (req, res) => {
  if (!publicSignupAllowed()) {
    return res.status(403).json({ error: 'Public registration is disabled. Contact your administrator.' });
  }

  const { name, password, jobTitle } = req.body || {};
  const email = normalizeEmail(req.body?.email);
  if (!email || !name?.trim()) {
    return res.status(400).json({ error: 'Email and name are required' });
  }
  const pwErr = validatePassword(password);
  if (pwErr) return res.status(400).json({ error: pwErr });

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return res.status(409).json({ error: 'An account with this email already exists' });

  const hash = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: {
      email,
      name: name.trim(),
      password: hash,
      role: 'employee',
      jobTitle: jobTitle?.trim() || null,
    },
    select: userPublicSelect,
  });

  const token = signToken({ id: user.id, email: user.email, role: user.role, name: user.name });
  res.status(201).json({ token, user });
}));

router.post('/forgot-password', asyncHandler(async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const generic = { message: 'If an account exists for that email, password reset instructions have been sent.' };

  if (!email) {
    return res.json(generic);
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    return res.json(generic);
  }

  await prisma.passwordResetToken.deleteMany({ where: { userId: user.id } });

  const token = createResetToken();
  await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      token,
      expiresAt: resetExpiresAt(1),
    },
  });

  const resetUrl = buildResetUrl(token);
  const mailResult = await sendPasswordResetEmail(email, resetUrl);

  const payload = { ...generic };
  if (process.env.NODE_ENV !== 'production' && !mailResult.sent) {
    payload.devResetUrl = resetUrl;
  }

  res.json(payload);
}));

router.post('/reset-password', asyncHandler(async (req, res) => {
  const { token, password } = req.body || {};
  if (!token) return res.status(400).json({ error: 'Reset token is required' });

  const pwErr = validatePassword(password);
  if (pwErr) return res.status(400).json({ error: pwErr });

  const record = await prisma.passwordResetToken.findUnique({
    where: { token },
    include: { user: true },
  });

  if (!record || record.expiresAt < new Date()) {
    return res.status(400).json({ error: 'Invalid or expired reset link. Request a new one.' });
  }

  const hash = await bcrypt.hash(password, 10);
  await prisma.$transaction([
    prisma.user.update({ where: { id: record.userId }, data: { password: hash } }),
    prisma.passwordResetToken.delete({ where: { id: record.id } }),
  ]);

  res.json({ message: 'Password updated. You can sign in with your new password.' });
}));

router.get('/me', authMiddleware, asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: userPublicSelect,
  });
  res.json(user);
}));

router.put('/me/password', authMiddleware, asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  const pwErr = validatePassword(newPassword);
  if (pwErr) return res.status(400).json({ error: pwErr });

  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!user || !(await bcrypt.compare(currentPassword, user.password))) {
    return res.status(401).json({ error: 'Current password is incorrect' });
  }

  const hash = await bcrypt.hash(newPassword, 10);
  await prisma.user.update({ where: { id: user.id }, data: { password: hash } });
  res.json({ message: 'Password updated' });
}));

router.get('/users', authMiddleware, asyncHandler(async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
  const users = await prisma.user.findMany({
    select: userPublicSelect,
    orderBy: { name: 'asc' },
  });
  res.json(users);
}));

router.post('/users', strictAdminMiddleware, asyncHandler(async (req, res) => {
  const { name, password, role, jobTitle, departmentId } = req.body || {};
  const email = normalizeEmail(req.body?.email);

  if (!email || !name?.trim()) {
    return res.status(400).json({ error: 'Email and name are required' });
  }
  const pwErr = validatePassword(password);
  if (pwErr) return res.status(400).json({ error: pwErr });

  const allowedRoles = ['employee', 'manager', 'admin'];
  const userRole = allowedRoles.includes(role) ? role : 'employee';

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return res.status(409).json({ error: 'Email already in use' });

  const hash = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: {
      email,
      name: name.trim(),
      password: hash,
      role: userRole,
      jobTitle: jobTitle?.trim() || null,
      departmentId: departmentId || null,
    },
    select: userPublicSelect,
  });

  res.status(201).json(user);
}));

router.put('/users/:id', strictAdminMiddleware, asyncHandler(async (req, res) => {
  const { role, jobTitle, departmentId, name } = req.body || {};
  const data = {};
  if (role !== undefined) data.role = role;
  if (jobTitle !== undefined) data.jobTitle = jobTitle;
  if (departmentId !== undefined) data.departmentId = departmentId || null;
  if (name !== undefined) data.name = name.trim();

  const user = await prisma.user.update({
    where: { id: req.params.id },
    data,
    select: userPublicSelect,
  });
  res.json(user);
}));

router.put('/users/:id/password', strictAdminMiddleware, asyncHandler(async (req, res) => {
  const { newPassword } = req.body || {};
  const pwErr = validatePassword(newPassword);
  if (pwErr) return res.status(400).json({ error: pwErr });

  const target = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!target) return res.status(404).json({ error: 'User not found' });

  const hash = await bcrypt.hash(newPassword, 10);
  await prisma.user.update({ where: { id: target.id }, data: { password: hash } });
  await prisma.passwordResetToken.deleteMany({ where: { userId: target.id } });

  res.json({ message: `Password updated for ${target.name}` });
}));

export default router;
