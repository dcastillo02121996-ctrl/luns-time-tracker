import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/async.js';
import { buildMonthlyPerformanceReport, monthKey } from '../lib/lcpFinancialsReport.js';
import { buildLcpMonthlyPdf } from '../lib/lcpMonthlyPdf.js';

const router = Router();
router.use(authMiddleware);

function requireOpsRole(req, res, next) {
  if (!['admin', 'manager'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  next();
}

function daysActive(startedAt, cancelledAt) {
  if (!startedAt) return 0;
  const end = cancelledAt ? new Date(cancelledAt) : new Date();
  return Math.max(0, Math.floor((end - new Date(startedAt)) / 86_400_000));
}

function currentMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function isActiveInMonth(sub, month) {
  const [y, m] = month.split('-').map(Number);
  const start = new Date(y, m - 1, 1);
  const end = new Date(y, m, 0, 23, 59, 59);
  const subStart = new Date(sub.startedAt);
  if (subStart > end) return false;
  if (sub.cancelledAt && new Date(sub.cancelledAt) < start) return false;
  return true;
}

router.get('/dashboard', requireOpsRole, asyncHandler(async (_req, res) => {
  const [subscriptions, affiliates, commissions, clients] = await Promise.all([
    prisma.lcpSubscription.findMany({ include: { client: true, affiliate: true } }),
    prisma.lcpAffiliate.findMany(),
    prisma.lcpCommission.findMany(),
    prisma.lcpClient.findMany({ select: { id: true, status: true, signupDate: true, packageName: true } }),
  ]);

  const activeSubs = subscriptions.filter((s) => !s.cancelledAt);
  const mrr = activeSubs.reduce((sum, s) => sum + s.monthlyRevenue, 0);
  const setupRevenue = subscriptions.reduce((sum, s) => sum + s.setupFee, 0);

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const churnedThisMonth = subscriptions.filter(
    (s) => s.cancelledAt && new Date(s.cancelledAt) >= monthStart
  ).length;

  const pendingCommissions = commissions
    .filter((c) => c.status === 'pending')
    .reduce((sum, c) => sum + c.amount, 0);

  const avgDaysActive = activeSubs.length
    ? Math.round(activeSubs.reduce((sum, s) => sum + daysActive(s.startedAt, s.cancelledAt), 0) / activeSubs.length)
    : 0;

  const months = [];
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = monthKey(d);
    const activeInMonth = subscriptions.filter((s) => isActiveInMonth(s, key));
    months.push({
      month: key,
      mrr: activeInMonth.reduce((sum, s) => sum + s.monthlyRevenue, 0),
      activeClients: activeInMonth.length,
      newSignups: subscriptions.filter((s) => monthKey(s.startedAt) === key).length,
      churned: subscriptions.filter((s) => s.cancelledAt && monthKey(s.cancelledAt) === key).length,
    });
  }

  res.json({
    mrr,
    setupRevenue,
    activeSubscriptions: activeSubs.length,
    totalClients: clients.length,
    churnedThisMonth,
    pendingCommissions,
    affiliateCount: affiliates.filter((a) => a.status === 'active').length,
    avgDaysActive,
    monthlyTrend: months,
  });
}));

router.get('/subscriptions', requireOpsRole, asyncHandler(async (_req, res) => {
  const subs = await prisma.lcpSubscription.findMany({
    include: {
      client: { select: { id: true, companyName: true, packageName: true, status: true, signupDate: true } },
      affiliate: { select: { id: true, name: true, commissionPercent: true } },
    },
    orderBy: { updatedAt: 'desc' },
  });

  res.json(subs.map((s) => ({
    ...s,
    daysActive: daysActive(s.startedAt, s.cancelledAt),
    isActive: !s.cancelledAt,
  })));
}));

router.post('/subscriptions', requireOpsRole, asyncHandler(async (req, res) => {
  const { clientId, monthlyRevenue, setupFee, affiliateId, startedAt, notes } = req.body || {};
  if (!clientId) return res.status(400).json({ error: 'clientId is required' });

  const existing = await prisma.lcpSubscription.findUnique({ where: { clientId } });
  if (existing) return res.status(409).json({ error: 'Subscription already exists for this client' });

  const sub = await prisma.lcpSubscription.create({
    data: {
      clientId,
      monthlyRevenue: Number(monthlyRevenue) || 0,
      setupFee: Number(setupFee) || 0,
      affiliateId: affiliateId || null,
      startedAt: startedAt ? new Date(startedAt) : new Date(),
      notes: notes?.trim() || null,
    },
    include: {
      client: { select: { id: true, companyName: true, packageName: true, status: true } },
      affiliate: true,
    },
  });

  res.status(201).json({ ...sub, daysActive: daysActive(sub.startedAt, sub.cancelledAt), isActive: true });
}));

router.patch('/subscriptions/:id', requireOpsRole, asyncHandler(async (req, res) => {
  const sub = await prisma.lcpSubscription.findUnique({ where: { id: req.params.id } });
  if (!sub) return res.status(404).json({ error: 'Subscription not found' });

  const data = {};
  if (req.body.monthlyRevenue !== undefined) data.monthlyRevenue = Number(req.body.monthlyRevenue) || 0;
  if (req.body.setupFee !== undefined) data.setupFee = Number(req.body.setupFee) || 0;
  if (req.body.affiliateId !== undefined) data.affiliateId = req.body.affiliateId || null;
  if (req.body.notes !== undefined) data.notes = req.body.notes?.trim() || null;
  if (req.body.startedAt !== undefined) data.startedAt = req.body.startedAt ? new Date(req.body.startedAt) : sub.startedAt;
  if (req.body.cancelledAt !== undefined) {
    data.cancelledAt = req.body.cancelledAt ? new Date(req.body.cancelledAt) : null;
    if (data.cancelledAt) {
      const client = await prisma.lcpClient.findUnique({ where: { id: sub.clientId } });
      if (client && client.status !== 'cancelled') {
        await prisma.lcpClient.update({ where: { id: sub.clientId }, data: { status: 'cancelled' } });
      }
    }
  }
  if (req.body.cancelReason !== undefined) data.cancelReason = req.body.cancelReason?.trim() || null;
  if (req.body.reactivate === true) {
    data.cancelledAt = null;
    data.cancelReason = null;
  }

  const updated = await prisma.lcpSubscription.update({
    where: { id: sub.id },
    data,
    include: {
      client: { select: { id: true, companyName: true, packageName: true, status: true } },
      affiliate: true,
    },
  });

  res.json({
    ...updated,
    daysActive: daysActive(updated.startedAt, updated.cancelledAt),
    isActive: !updated.cancelledAt,
  });
}));

router.get('/affiliates', requireOpsRole, asyncHandler(async (_req, res) => {
  const affiliates = await prisma.lcpAffiliate.findMany({
    include: {
      _count: { select: { subscriptions: true, commissions: true } },
    },
    orderBy: { name: 'asc' },
  });
  res.json(affiliates);
}));

router.post('/affiliates', requireOpsRole, asyncHandler(async (req, res) => {
  const { name, email, commissionPercent, notes } = req.body || {};
  if (!name?.trim()) return res.status(400).json({ error: 'Name is required' });

  const affiliate = await prisma.lcpAffiliate.create({
    data: {
      name: name.trim(),
      email: email?.trim() || null,
      commissionPercent: Number(commissionPercent) || 10,
      notes: notes?.trim() || null,
    },
  });
  res.status(201).json(affiliate);
}));

router.patch('/affiliates/:id', requireOpsRole, asyncHandler(async (req, res) => {
  const existing = await prisma.lcpAffiliate.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: 'Affiliate not found' });

  const data = {};
  if (req.body.name !== undefined) data.name = req.body.name.trim();
  if (req.body.email !== undefined) data.email = req.body.email?.trim() || null;
  if (req.body.commissionPercent !== undefined) data.commissionPercent = Number(req.body.commissionPercent) || 0;
  if (req.body.status !== undefined) data.status = req.body.status;
  if (req.body.notes !== undefined) data.notes = req.body.notes?.trim() || null;

  const affiliate = await prisma.lcpAffiliate.update({ where: { id: existing.id }, data });
  res.json(affiliate);
}));

router.get('/commissions', requireOpsRole, asyncHandler(async (req, res) => {
  const { status, month } = req.query;
  const where = {};
  if (status) where.status = status;
  if (month) where.periodMonth = month;

  const commissions = await prisma.lcpCommission.findMany({
    where,
    include: {
      affiliate: { select: { id: true, name: true } },
      client: { select: { id: true, companyName: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  res.json(commissions);
}));

router.post('/commissions', requireOpsRole, asyncHandler(async (req, res) => {
  const { affiliateId, clientId, amount, periodMonth, notes } = req.body || {};
  if (!affiliateId || !clientId) return res.status(400).json({ error: 'affiliateId and clientId are required' });

  const commission = await prisma.lcpCommission.create({
    data: {
      affiliateId,
      clientId,
      amount: Number(amount) || 0,
      periodMonth: periodMonth || currentMonth(),
      notes: notes?.trim() || null,
    },
    include: {
      affiliate: { select: { id: true, name: true } },
      client: { select: { id: true, companyName: true } },
    },
  });
  res.status(201).json(commission);
}));

router.post('/commissions/generate', requireOpsRole, asyncHandler(async (req, res) => {
  const periodMonth = req.body?.periodMonth || currentMonth();
  const subs = await prisma.lcpSubscription.findMany({
    where: { affiliateId: { not: null }, cancelledAt: null },
    include: { affiliate: true, client: true },
  });

  const created = [];
  for (const sub of subs) {
    if (!sub.affiliate) continue;
    const amount = Math.round((sub.monthlyRevenue * sub.affiliate.commissionPercent) / 100 * 100) / 100;
    if (amount <= 0) continue;

    try {
      const row = await prisma.lcpCommission.create({
        data: { affiliateId: sub.affiliateId, clientId: sub.clientId, amount, periodMonth },
        include: {
          affiliate: { select: { id: true, name: true } },
          client: { select: { id: true, companyName: true } },
        },
      });
      created.push(row);
    } catch {
      // skip duplicate month entries
    }
  }

  res.json({ created: created.length, commissions: created });
}));

router.patch('/commissions/:id', requireOpsRole, asyncHandler(async (req, res) => {
  const existing = await prisma.lcpCommission.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: 'Commission not found' });

  const data = {};
  if (req.body.status === 'paid') {
    data.status = 'paid';
    data.paidAt = new Date();
  } else if (req.body.status === 'pending') {
    data.status = 'pending';
    data.paidAt = null;
  }
  if (req.body.amount !== undefined) data.amount = Number(req.body.amount) || 0;
  if (req.body.notes !== undefined) data.notes = req.body.notes?.trim() || null;

  const commission = await prisma.lcpCommission.update({
    where: { id: existing.id },
    data,
    include: {
      affiliate: { select: { id: true, name: true } },
      client: { select: { id: true, companyName: true } },
    },
  });
  res.json(commission);
}));

router.get('/report/monthly', requireOpsRole, asyncHandler(async (req, res) => {
  const month = req.query.month || monthKey(new Date());
  const report = await buildMonthlyPerformanceReport(prisma, month);
  res.json(report);
}));

router.get('/report/monthly.pdf', requireOpsRole, asyncHandler(async (req, res) => {
  const month = req.query.month || monthKey(new Date());
  const report = await buildMonthlyPerformanceReport(prisma, month);
  const pdf = buildLcpMonthlyPdf(report);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="lcp-monthly-${month}.pdf"`);
  res.send(pdf);
}));

export default router;
