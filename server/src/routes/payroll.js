import { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.js';
import { centralMonthStart, formatCentralDate } from '../lib/datetime.js';

const prisma = new PrismaClient();
const router = Router();

router.use(authMiddleware);

router.get('/periods', async (req, res) => {
  if (!['admin', 'manager'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const periods = await prisma.payrollPeriod.findMany({ orderBy: { startDate: 'desc' } });
  res.json(periods);
});

router.get('/summary', async (req, res) => {
  const userId = ['admin', 'manager'].includes(req.user.role) && req.query.userId
    ? req.query.userId
    : req.user.id;

  const monthStart = centralMonthStart();

  const entries = await prisma.timeEntry.findMany({
    where: { userId, clockIn: { gte: monthStart }, clockOut: { not: null } },
  });

  const regularHours = entries.reduce((sum, e) => {
    const hrs = (new Date(e.clockOut) - new Date(e.clockIn)) / 3600000;
    return sum + hrs - (e.totalBreakSec / 3600);
  }, 0);

  const overtime = Math.max(0, regularHours - 160);

  res.json({
    regularHours: Math.round(regularHours * 100) / 100,
    overtime: Math.round(overtime * 100) / 100,
    breakHours: Math.round(entries.reduce((s, e) => s + e.totalBreakSec, 0) / 3600 * 100) / 100,
    period: formatCentralDate(monthStart, { month: 'long', year: 'numeric' }),
  });
});

export default router;
