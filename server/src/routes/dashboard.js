import { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { authMiddleware, adminMiddleware, strictAdminMiddleware } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/async.js';
import { calcIntervalSummary } from '../lib/activityCalc.js';
import { enrichClockedInEntries } from '../lib/employeeStatus.js';
import { centralStartOfDay, centralEndOfDay, parseCentralDateInput, utcFromCentral } from '../lib/datetime.js';

const prisma = new PrismaClient();
const router = Router();

router.use(authMiddleware);

function isManagerOrAdmin(role) {
  return role === 'admin' || role === 'manager';
}

router.get('/stats', async (req, res) => {
  const isAdmin = req.user.role === 'admin';
  const isManager = req.user.role === 'manager';

  const today = centralStartOfDay();

  const [employees, clockedIn, todayEntries, intervals, screenshots] = await Promise.all([
    prisma.user.count({ where: { role: 'employee' } }),
    prisma.timeEntry.findMany({
      where: { clockOut: null, user: { role: 'employee' } },
      include: { user: { select: { id: true, name: true, email: true } } },
    }),
    prisma.timeEntry.findMany({ where: { clockIn: { gte: today } } }),
    prisma.activityInterval.findMany({
      where: { startTime: { gte: today } },
      select: { activityPct: true, userId: true },
    }),
    isAdmin || isManager
      ? prisma.screenshot.count({ where: { capturedAt: { gte: today } } })
      : Promise.resolve(0),
  ]);

  const totalHoursToday = todayEntries.reduce((sum, e) => {
    const end = e.clockOut ? new Date(e.clockOut) : new Date();
    return sum + (end - new Date(e.clockIn)) / 3600000;
  }, 0);

  const avgActivity = intervals.length
    ? intervals.reduce((s, i) => s + i.activityPct, 0) / intervals.length
    : 0;

  const attendanceRate = employees > 0
    ? Math.round((new Set(todayEntries.map((e) => e.userId)).size / employees) * 100)
    : 0;

  const clockedInEnriched = await enrichClockedInEntries(prisma, clockedIn);

  res.json({
    totalHoursToday: Math.round(totalHoursToday * 10) / 10,
    activeEmployees: clockedInEnriched.length,
    totalEmployees: employees,
    attendanceRate,
    productivityScore: Math.round(avgActivity),
    screenshotsToday: screenshots,
    clockedIn: clockedInEnriched,
    onlineWorkforce: clockedInEnriched.length,
  });
});

router.get('/productivity', asyncHandler(async (req, res) => {
  const userId = isManagerOrAdmin(req.user.role) && req.query.userId
    ? req.query.userId
    : req.user.id;

  const since = new Date();
  since.setDate(since.getDate() - 7);

  const [intervals, apps, websites, idles] = await Promise.all([
    prisma.activityInterval.findMany({ where: { userId, startTime: { gte: since } }, orderBy: { startTime: 'desc' } }),
    prisma.appUsage.findMany({ where: { userId, startTime: { gte: since } }, orderBy: { durationSec: 'desc' }, take: 10 }),
    prisma.websiteUsage.findMany({ where: { userId, startTime: { gte: since } }, orderBy: { durationSec: 'desc' }, take: 10 }),
    prisma.idlePeriod.findMany({ where: { userId, startTime: { gte: since } } }),
  ]);

  const avgActivity = intervals.length
    ? intervals.reduce((s, i) => s + i.activityPct, 0) / intervals.length
    : 0;

  const recentIntervals = intervals.slice(0, 6);
  const recentAvgActivity = recentIntervals.length
    ? Math.round(recentIntervals.reduce((s, i) => s + i.activityPct, 0) / recentIntervals.length)
    : 0;

  const latestInterval = intervals[0] || null;
  const intervalMin = 12;
  const isFresh = latestInterval &&
    Date.now() - new Date(latestInterval.endTime).getTime() < intervalMin * 60 * 1000;

  let currentStatus = 'working';
  if (isFresh && latestInterval.activityPct <= 10) {
    currentStatus = 'idle';
  } else if (!isFresh) {
    currentStatus = 'working';
  }

  const todayStart = centralStartOfDay();
  const todayEnd = new Date();
  const todaySummary = calcIntervalSummary(intervals, todayStart, todayEnd);
  const weekSummary = calcIntervalSummary(intervals, since, new Date());

  res.json({
    avgActivity: Math.round(avgActivity),
    recentAvgActivity,
    currentStatus,
    latestActivityPct: latestInterval?.activityPct ?? null,
    totalIdleMin: weekSummary.idleMin,
    todayIdleMin: todaySummary.idleMin,
    todayWorkingMin: todaySummary.workingMin,
    weekWorkingMin: weekSummary.workingMin,
    ...(isManagerOrAdmin(req.user.role) ? { intervals, apps, websites } : {}),
  });
}));

router.get('/notifications', async (req, res) => {
  const notifications = await prisma.notification.findMany({
    where: { userId: req.user.id },
    orderBy: { createdAt: 'desc' },
    take: 20,
  });
  res.json(notifications);
});

router.get('/screenshots', strictAdminMiddleware, async (req, res) => {
  const { userId, dateFrom, dateTo, page: pageRaw, pageSize: pageSizeRaw } = req.query;
  const where = {};
  if (userId) where.userId = userId;

  if (dateFrom || dateTo) {
    where.capturedAt = {};
    if (dateFrom) {
      const [y, m, d] = dateFrom.split('-').map(Number);
      where.capturedAt.gte = utcFromCentral(y, m, d, 0, 0, 0);
    }
    if (dateTo) {
      where.capturedAt.lt = centralEndOfDay(parseCentralDateInput(dateTo));
    }
  }

  const page = Math.max(1, parseInt(pageRaw, 10) || 1);
  const pageSize = Math.min(100, Math.max(1, parseInt(pageSizeRaw, 10) || 10));
  const skip = (page - 1) * pageSize;

  const [total, screenshots] = await Promise.all([
    prisma.screenshot.count({ where }),
    prisma.screenshot.findMany({
      where,
      include: { user: { select: { id: true, name: true } } },
      orderBy: { capturedAt: 'desc' },
      skip,
      take: pageSize,
    }),
  ]);

  res.json({
    items: screenshots.map((s) => ({
      id: s.id,
      userId: s.userId,
      userName: s.user.name,
      capturedAt: s.capturedAt,
      syncId: s.syncId,
    })),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  });
});

export default router;
