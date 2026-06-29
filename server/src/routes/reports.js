import { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/async.js';
import { buildPayrollPdf } from '../lib/payrollPdf.js';
import { aggregateTimeEntries } from '../lib/timeReport.js';
import {
  centralWeekRange,
  centralPeriodRange,
  parseCentralDateInput,
} from '../lib/datetime.js';

const prisma = new PrismaClient();
const router = Router();

router.use(authMiddleware);

function isManagerOrAdmin(role) {
  return role === 'admin' || role === 'manager';
}

function resolveUserId(req) {
  return isManagerOrAdmin(req.user.role) && req.query.userId
    ? req.query.userId
    : req.user.id;
}

function getWeekRange(date = new Date()) {
  return centralWeekRange(date);
}

function getPeriodRange(period = 'week', refDate = new Date()) {
  const ref = typeof refDate === 'string' ? parseCentralDateInput(refDate) : refDate;
  return centralPeriodRange(period, ref);
}

function refFromQuery(value) {
  if (!value) return new Date();
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return parseCentralDateInput(value);
  return new Date(value);
}

async function loadUser(userId) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true, name: true, email: true, role: true, jobTitle: true,
      department: { select: { name: true } },
    },
  });
}

async function fetchTimeReport(userId, { start, end, period = 'week' }) {
  const [user, entries] = await Promise.all([
    loadUser(userId),
    prisma.timeEntry.findMany({
      where: { userId, clockIn: { gte: start, lt: end } },
      include: { project: true, task: true },
      orderBy: { clockIn: 'desc' },
    }),
  ]);

  const { daily, totals } = aggregateTimeEntries(entries, { period });

  return {
    user,
    period,
    periodStart: start,
    periodEnd: end,
    entries,
    daily,
    summary: totals,
  };
}

router.get('/timesheet', asyncHandler(async (req, res) => {
  const userId = resolveUserId(req);
  const { start, end } = req.query.from && req.query.to
    ? { start: new Date(req.query.from), end: new Date(req.query.to) }
    : getWeekRange(refFromQuery(req.query.weekStart));

  const report = await fetchTimeReport(userId, { start, end, period: 'week' });
  res.json({
    ...report,
    weekStart: start,
    weekEnd: end,
    generatedAt: new Date().toISOString(),
  });
}));

router.get('/payroll-weekly', asyncHandler(async (req, res) => {
  const userId = resolveUserId(req);
  const { start, end } = getWeekRange(refFromQuery(req.query.weekStart));
  const report = await fetchTimeReport(userId, { start, end, period: 'week' });
  res.json({
    ...report,
    weekStart: start,
    weekEnd: end,
    totals: report.summary,
  });
}));

router.get('/attendance', asyncHandler(async (req, res) => {
  const userId = resolveUserId(req);
  const period = req.query.period || 'week';
  const { start, end } = getPeriodRange(period, refFromQuery(req.query.date));
  const entries = await prisma.timeEntry.findMany({
    where: { userId, clockIn: { gte: start, lt: end } },
    orderBy: { clockIn: 'desc' },
  });
  res.json(entries);
}));

router.get('/attendance-summary', asyncHandler(async (req, res) => {
  const userId = resolveUserId(req);
  const period = req.query.period || 'week';
  const ref = refFromQuery(req.query.date || req.query.weekStart);
  const { start, end } = period === 'week' && req.query.weekStart
    ? getWeekRange(ref)
    : getPeriodRange(period, ref);

  const report = await fetchTimeReport(userId, { start, end, period });
  res.json(report);
}));

router.get('/payslip-pdf', asyncHandler(async (req, res) => {
  const userId = resolveUserId(req);
  const { start, end } = getWeekRange(refFromQuery(req.query.weekStart));
  const report = await fetchTimeReport(userId, { start, end, period: 'week' });

  const pdf = buildPayrollPdf({
    user: report.user,
    weekStart: start,
    weekEnd: end,
    entries: [...report.entries].sort((a, b) => new Date(a.clockIn) - new Date(b.clockIn)),
  });

  const safeName = (report.user?.name || 'employee').replace(/[^\w.-]/g, '_');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="weekly-payroll-${safeName}.pdf"`);
  res.send(pdf);
}));

export default router;
