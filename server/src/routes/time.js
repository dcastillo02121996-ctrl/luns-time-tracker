import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/async.js';
import {
  workDurationSec,
  statusDurationSec,
  accrueStatusTime,
  applyStatusChange,
} from '../lib/timeCalc.js';
import { centralStartOfDay, centralWeekRange, centralMonthStart } from '../lib/datetime.js';
import { overtimeForPeriod, formatHoursMinutes } from '../lib/timeReport.js';

const router = Router();

router.use(authMiddleware);

function deriveStatus(entry) {
  if (!entry || entry.clockOut) return 'offline';
  return entry.status || 'working';
}

router.post('/clock-in', asyncHandler(async (req, res) => {
  const active = await prisma.timeEntry.findFirst({
    where: { userId: req.user.id, clockOut: null },
    include: { project: true, task: true },
  });
  if (active) {
    return res.json({ entry: active, agentStart: true, resumed: true });
  }

  const { projectId, taskId, note } = req.body || {};
  const now = new Date();
  const entry = await prisma.timeEntry.create({
    data: {
      userId: req.user.id,
      clockIn: now,
      status: 'working',
      statusStartedAt: now,
      note: note || null,
      projectId: projectId || null,
      taskId: taskId || null,
    },
    include: { project: true, task: true },
  });
  res.json({ entry, agentStart: true });
}));

router.post('/clock-out', asyncHandler(async (req, res) => {
  const active = await prisma.timeEntry.findFirst({
    where: { userId: req.user.id, clockOut: null },
  });
  if (!active) return res.status(400).json({ error: 'Not clocked in' });

  const updates = {
    ...accrueStatusTime(active),
    clockOut: new Date(),
    status: 'offline',
    statusStartedAt: null,
  };
  const { note } = req.body || {};
  if (note !== undefined) updates.note = note;

  const entry = await prisma.timeEntry.update({ where: { id: active.id }, data: updates });
  res.json({ entry, agentStop: true });
}));

router.post('/set-status', asyncHandler(async (req, res) => {
  const active = await prisma.timeEntry.findFirst({ where: { userId: req.user.id, clockOut: null } });
  if (!active) return res.status(400).json({ error: 'Not clocked in' });

  const { status, note } = req.body;
  const allowed = ['working', 'overtime', 'meeting', 'break', 'lunch', 'away', 'paused'];
  if (!allowed.includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }

  const data = applyStatusChange(active, status);
  if (note !== undefined) data.note = note;

  const entry = await prisma.timeEntry.update({ where: { id: active.id }, data });
  res.json({ entry });
}));

router.post('/note', asyncHandler(async (req, res) => {
  const active = await prisma.timeEntry.findFirst({ where: { userId: req.user.id, clockOut: null } });
  if (!active) return res.status(400).json({ error: 'Not clocked in' });

  const { note } = req.body || {};
  if (!note?.trim()) return res.status(400).json({ error: 'Note cannot be empty' });

  const combined = active.note ? `${active.note}\n${note.trim()}` : note.trim();
  const entry = await prisma.timeEntry.update({
    where: { id: active.id },
    data: { note: combined },
  });
  res.json({ entry, note: combined });
}));

router.post('/pause', asyncHandler(async (req, res) => {
  const active = await prisma.timeEntry.findFirst({ where: { userId: req.user.id, clockOut: null } });
  if (!active) return res.status(400).json({ error: 'Not clocked in' });

  const data = applyStatusChange(active, 'paused');
  if (req.body?.note) data.note = req.body.note;
  const entry = await prisma.timeEntry.update({ where: { id: active.id }, data });
  res.json({ entry });
}));

router.post('/resume', asyncHandler(async (req, res) => {
  const active = await prisma.timeEntry.findFirst({ where: { userId: req.user.id, clockOut: null } });
  if (!active) return res.status(400).json({ error: 'Not clocked in' });

  const data = applyStatusChange(active, 'working');
  const entry = await prisma.timeEntry.update({ where: { id: active.id }, data });
  res.json({ entry });
}));

router.post('/break', asyncHandler(async (req, res) => {
  const active = await prisma.timeEntry.findFirst({ where: { userId: req.user.id, clockOut: null } });
  if (!active) return res.status(400).json({ error: 'Not clocked in' });

  const data = applyStatusChange(active, 'break');
  if (req.body?.note) data.note = req.body.note;
  const entry = await prisma.timeEntry.update({ where: { id: active.id }, data });
  res.json({ entry });
}));

router.get('/status', asyncHandler(async (req, res) => {
  const active = await prisma.timeEntry.findFirst({
    where: { userId: req.user.id, clockOut: null },
    include: { project: true, task: true },
  });

  let displayStatus = deriveStatus(active);

  if (active && displayStatus === 'working') {
    const intervalMin = (await prisma.monitoringSettings.findFirst({ where: { isGlobal: true } }))
      ?.activityIntervalMin || 10;
    const freshMs = (intervalMin + 2) * 60 * 1000;

    const latestActivity = await prisma.activityInterval.findFirst({
      where: { userId: req.user.id },
      orderBy: { endTime: 'desc' },
    });

    const isFresh = latestActivity &&
      Date.now() - new Date(latestActivity.endTime).getTime() < freshMs;

    if (isFresh && latestActivity.activityPct <= 10) {
      displayStatus = 'idle';
    }
  }

  const latestActivity = active
    ? await prisma.activityInterval.findFirst({
        where: { userId: req.user.id },
        orderBy: { endTime: 'desc' },
      })
    : null;

  const entryStatus = active?.status || 'offline';

  res.json({
    clockedIn: !!active,
    entry: active,
    status: displayStatus,
    entryStatus,
    durationSec: workDurationSec(active),
    statusDurationSec: statusDurationSec(active),
    statusTotals: active ? {
      meeting: active.totalMeetingSec || 0,
      break: active.totalBreakSec || 0,
      lunch: active.totalLunchSec || 0,
      away: active.totalAwaySec || 0,
      paused: active.totalPauseSec || 0,
    } : null,
    activityPct: latestActivity?.activityPct ?? null,
    note: active?.note ?? null,
  });
}));

router.get('/entries', asyncHandler(async (req, res) => {
  const userId = ['admin', 'manager'].includes(req.user.role) && req.query.userId
    ? req.query.userId
    : req.user.id;

  const entries = await prisma.timeEntry.findMany({
    where: { userId },
    include: { project: true, task: true },
    orderBy: { clockIn: 'desc' },
    take: 100,
  });
  res.json(entries);
}));

router.get('/summary', asyncHandler(async (req, res) => {
  const userId = req.query.userId && ['admin', 'manager'].includes(req.user.role)
    ? req.query.userId
    : req.user.id;

  const now = new Date();
  const dayStart = centralStartOfDay(now);
  const { start: weekStart } = centralWeekRange(now);
  const monthStart = centralMonthStart(now);

  const entries = await prisma.timeEntry.findMany({
    where: { userId, clockIn: { gte: monthStart } },
  });

  const calcHours = (from) =>
    entries
      .filter((e) => new Date(e.clockIn) >= from)
      .reduce((sum, e) => sum + workDurationSec(e) / 3600, 0);

  const dailyHours = calcHours(dayStart);
  const weeklyHours = calcHours(weekStart);
  const monthlyHours = calcHours(monthStart);

  res.json({
    daily: Math.round(dailyHours * 100) / 100,
    weekly: Math.round(weeklyHours * 100) / 100,
    monthly: Math.round(monthlyHours * 100) / 100,
    dailyOvertime: overtimeForPeriod(dailyHours, 'day'),
    weeklyOvertime: overtimeForPeriod(weeklyHours, 'week'),
    monthlyOvertime: overtimeForPeriod(monthlyHours, 'month'),
    dailyOvertimeLabel: formatHoursMinutes(overtimeForPeriod(dailyHours, 'day')),
    weeklyOvertimeLabel: formatHoursMinutes(overtimeForPeriod(weeklyHours, 'week')),
  });
}));

export default router;
