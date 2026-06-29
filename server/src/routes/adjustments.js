import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, adminMiddleware, strictAdminMiddleware } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/async.js';
import { formatCentralDate } from '../lib/datetime.js';

const router = Router();

router.use(authMiddleware);

function isManagerOrAdmin(role) {
  return role === 'admin' || role === 'manager';
}

/** Apply an approved adjustment to the actual time records. */
async function applyAdjustment(adj) {
  const clockIn = adj.requestedIn ? new Date(adj.requestedIn) : null;
  const clockOut = adj.requestedOut ? new Date(adj.requestedOut) : null;

  if (adj.timeEntryId) {
    const data = {};
    if (clockIn) data.clockIn = clockIn;
    if (clockOut) data.clockOut = clockOut;
    await prisma.timeEntry.update({ where: { id: adj.timeEntryId }, data });
    return;
  }

  // Missed punch with no existing entry → create a completed manual entry.
  await prisma.timeEntry.create({
    data: {
      userId: adj.userId,
      clockIn: clockIn || new Date(adj.date),
      clockOut: clockOut || null,
      status: 'offline',
      note: adj.reason ? `[Adjustment] ${adj.reason}` : '[Manual adjustment]',
    },
  });
}

async function notify(userId, title, message) {
  try {
    await prisma.notification.create({
      data: { userId, type: 'adjustment', title, message },
    });
  } catch {
    // notifications are best-effort
  }
}

// List adjustments — employees see their own, admins/managers see everyone's.
router.get('/', asyncHandler(async (req, res) => {
  const where = {};
  if (isManagerOrAdmin(req.user.role)) {
    if (req.query.userId) where.userId = req.query.userId;
    if (req.query.status) where.status = req.query.status;
  } else {
    where.userId = req.user.id;
  }

  const adjustments = await prisma.timeAdjustment.findMany({
    where,
    include: { user: { select: { id: true, name: true, email: true } } },
    orderBy: { createdAt: 'desc' },
    take: 200,
  });
  res.json(adjustments);
}));

// Employee submits a time-adjustment request (pending admin approval).
router.post('/', asyncHandler(async (req, res) => {
  const { date, requestedIn, requestedOut, reason, timeEntryId } = req.body || {};
  if (!date && !requestedIn) {
    return res.status(400).json({ error: 'A date or requested clock-in time is required' });
  }
  if (!reason || !reason.trim()) {
    return res.status(400).json({ error: 'Please include a reason for the adjustment' });
  }

  const adjustment = await prisma.timeAdjustment.create({
    data: {
      userId: req.user.id,
      timeEntryId: timeEntryId || null,
      date: new Date(date || requestedIn),
      requestedIn: requestedIn ? new Date(requestedIn) : null,
      requestedOut: requestedOut ? new Date(requestedOut) : null,
      reason: reason.trim(),
      origin: 'employee',
      status: 'pending',
    },
  });
  res.json(adjustment);
}));

// Admin creates an adjustment and applies it immediately (miss-punch fix).
router.post('/admin', strictAdminMiddleware, asyncHandler(async (req, res) => {
  const { userId, date, requestedIn, requestedOut, reason, timeEntryId } = req.body || {};
  if (!userId) return res.status(400).json({ error: 'Employee is required' });
  if (!requestedIn && !requestedOut) {
    return res.status(400).json({ error: 'Provide a clock-in and/or clock-out time' });
  }

  const adjustment = await prisma.timeAdjustment.create({
    data: {
      userId,
      timeEntryId: timeEntryId || null,
      date: new Date(date || requestedIn),
      requestedIn: requestedIn ? new Date(requestedIn) : null,
      requestedOut: requestedOut ? new Date(requestedOut) : null,
      reason: reason?.trim() || null,
      origin: 'admin',
      status: 'approved',
      reviewedById: req.user.id,
      reviewedAt: new Date(),
    },
  });

  await applyAdjustment(adjustment);
  await notify(userId, 'Time adjusted', `An administrator adjusted your time for ${formatCentralDate(adjustment.date)}.`);
  res.json(adjustment);
}));

// Admin approves a pending request and applies it.
router.put('/:id/approve', strictAdminMiddleware, asyncHandler(async (req, res) => {
  const existing = await prisma.timeAdjustment.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: 'Request not found' });
  if (existing.status !== 'pending') {
    return res.status(400).json({ error: 'This request has already been reviewed' });
  }

  const adjustment = await prisma.timeAdjustment.update({
    where: { id: existing.id },
    data: {
      status: 'approved',
      reviewedById: req.user.id,
      reviewedAt: new Date(),
      reviewNote: req.body?.reviewNote || null,
    },
  });

  await applyAdjustment(adjustment);
  await notify(adjustment.userId, 'Adjustment approved', `Your time adjustment for ${formatCentralDate(adjustment.date)} was approved.`);
  res.json(adjustment);
}));

// Admin rejects a pending request.
router.put('/:id/reject', strictAdminMiddleware, asyncHandler(async (req, res) => {
  const existing = await prisma.timeAdjustment.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: 'Request not found' });
  if (existing.status !== 'pending') {
    return res.status(400).json({ error: 'This request has already been reviewed' });
  }

  const adjustment = await prisma.timeAdjustment.update({
    where: { id: existing.id },
    data: {
      status: 'rejected',
      reviewedById: req.user.id,
      reviewedAt: new Date(),
      reviewNote: req.body?.reviewNote || null,
    },
  });

  await notify(adjustment.userId, 'Adjustment rejected', `Your time adjustment for ${formatCentralDate(adjustment.date)} was not approved.`);
  res.json(adjustment);
}));

export default router;
