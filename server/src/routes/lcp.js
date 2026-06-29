import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/async.js';
import { defaultOnboardingSteps, logAudit, stepCheckDays, LCP_STEP_TYPES } from '../lib/lcp.js';
import { ensureAutoSubscription } from '../lib/lcpGhl.js';
import financialsRouter from './lcpFinancials.js';
import supportRouter from './lcpSupport.js';
import integrationsRouter from './lcpIntegrations.js';

const router = Router();

router.use('/financials', financialsRouter);
router.use('/support', supportRouter);
router.use('/integrations', integrationsRouter);

router.use(authMiddleware);

function requireOpsRole(req, res, next) {
  if (!['admin', 'manager'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  next();
}

const clientInclude = {
  assignedTo: { select: { id: true, name: true, email: true } },
  onboardingSteps: { orderBy: { stepType: 'asc' } },
  auditLogs: { orderBy: { createdAt: 'desc' }, take: 20, include: { user: { select: { name: true } } } },
};

const clientDetailInclude = {
  ...clientInclude,
  subscription: {
    include: { affiliate: { select: { id: true, name: true, commissionPercent: true } } },
  },
  supportTickets: {
    orderBy: { createdAt: 'desc' },
    take: 15,
    include: { assignedTo: { select: { id: true, name: true } } },
  },
};

function daysActive(startedAt, cancelledAt) {
  if (!startedAt) return 0;
  const end = cancelledAt ? new Date(cancelledAt) : new Date();
  return Math.max(0, Math.floor((end - new Date(startedAt)) / 86_400_000));
}

function stepProgress(steps) {
  const complete = steps.filter((s) => s.status === 'complete').length;
  return { complete, total: LCP_STEP_TYPES.length, percent: Math.round((complete / LCP_STEP_TYPES.length) * 100) };
}

function isOverdue(step) {
  if (!step.checkDueAt || step.status === 'complete') return false;
  return new Date(step.checkDueAt) < new Date();
}

router.get('/dashboard', requireOpsRole, asyncHandler(async (_req, res) => {
  const [clients, subscriptions, openTickets] = await Promise.all([
    prisma.lcpClient.findMany({ include: { onboardingSteps: true, subscription: true } }),
    prisma.lcpSubscription.findMany({ where: { cancelledAt: null } }),
    prisma.lcpSupportTicket.findMany({
      where: { status: { in: ['open', 'in_progress', 'waiting'] } },
    }),
  ]);

  const now = new Date();
  let overdueChecks = 0;
  const byStatus = { lead: 0, onboarding: 0, active: 0, paused: 0, cancelled: 0 };

  for (const c of clients) {
    byStatus[c.status] = (byStatus[c.status] || 0) + 1;
    for (const s of c.onboardingSteps) {
      if (isOverdue(s)) overdueChecks += 1;
    }
  }

  const weekAgo = new Date(now.getTime() - 7 * 86_400_000);
  const recentlyCompleted = clients.filter((c) =>
    c.onboardingSteps.every((s) => s.status === 'complete')
    && c.updatedAt >= weekAgo
  ).length;

  const mrr = subscriptions.reduce((sum, s) => sum + s.monthlyRevenue, 0);
  const activeWithoutSubscription = clients.filter(
    (c) => c.status === 'active' && !c.subscription
  ).length;
  const urgentTickets = openTickets.filter((t) => t.priority === 'urgent' || t.priority === 'high').length;
  const pendingCommissions = await prisma.lcpCommission.aggregate({
    where: { status: 'pending' },
    _sum: { amount: true },
  });

  res.json({
    totalClients: clients.length,
    byStatus,
    overdueChecks,
    inOnboarding: byStatus.onboarding + byStatus.lead,
    activeClients: byStatus.active,
    recentlyCompleted,
    mrr,
    openTickets: openTickets.length,
    urgentTickets,
    activeWithoutSubscription,
    pendingCommissions: pendingCommissions._sum.amount || 0,
  });
}));

router.get('/clients', requireOpsRole, asyncHandler(async (req, res) => {
  const { status, overdue, search } = req.query;
  const where = status ? { status } : {};

  const clients = await prisma.lcpClient.findMany({
    where,
    include: {
      assignedTo: { select: { id: true, name: true } },
      onboardingSteps: true,
    },
    orderBy: { updatedAt: 'desc' },
  });

  let result = clients.map((c) => ({
    ...c,
    progress: stepProgress(c.onboardingSteps),
    overdueCount: c.onboardingSteps.filter(isOverdue).length,
  }));

  if (overdue === 'true') {
    result = result.filter((c) => c.overdueCount > 0);
  }

  if (search?.trim()) {
    const q = search.trim().toLowerCase();
    result = result.filter((c) =>
      c.companyName.toLowerCase().includes(q)
      || c.contactName?.toLowerCase().includes(q)
      || c.contactEmail?.toLowerCase().includes(q)
      || c.packageName?.toLowerCase().includes(q)
    );
  }

  result.sort((a, b) => {
    if (b.overdueCount !== a.overdueCount) return b.overdueCount - a.overdueCount;
    return new Date(b.updatedAt) - new Date(a.updatedAt);
  });

  res.json(result);
}));

router.get('/clients/:id', requireOpsRole, asyncHandler(async (req, res) => {
  const client = await prisma.lcpClient.findUnique({
    where: { id: req.params.id },
    include: clientDetailInclude,
  });
  if (!client) return res.status(404).json({ error: 'Client not found' });

  const openStatuses = ['open', 'in_progress', 'waiting'];
  const openTicketCount = client.supportTickets.filter((t) => openStatuses.includes(t.status)).length;

  const subscription = client.subscription
    ? {
      ...client.subscription,
      daysActive: daysActive(client.subscription.startedAt, client.subscription.cancelledAt),
      isActive: !client.subscription.cancelledAt,
    }
    : null;

  res.json({
    ...client,
    subscription,
    progress: stepProgress(client.onboardingSteps),
    openTicketCount,
    onboardingSteps: client.onboardingSteps.map((s) => ({
      ...s,
      overdue: isOverdue(s),
    })),
  });
}));

router.post('/clients', requireOpsRole, asyncHandler(async (req, res) => {
  const {
    companyName, contactName, contactEmail, contactPhone,
    packageName, signupDate, status, assignedToId, notes,
  } = req.body || {};

  if (!companyName?.trim()) {
    return res.status(400).json({ error: 'Company name is required' });
  }

  const client = await prisma.lcpClient.create({
    data: {
      companyName: companyName.trim(),
      contactName: contactName?.trim() || null,
      contactEmail: contactEmail?.trim() || null,
      contactPhone: contactPhone?.trim() || null,
      packageName: packageName?.trim() || null,
      signupDate: signupDate ? new Date(signupDate) : new Date(),
      status: status || 'onboarding',
      assignedToId: assignedToId || null,
      notes: notes?.trim() || null,
      onboardingSteps: { create: defaultOnboardingSteps() },
    },
    include: clientInclude,
  });

  await logAudit(prisma, client.id, req.user.id, 'client_created', companyName.trim());
  res.status(201).json(client);
}));

router.patch('/clients/:id', requireOpsRole, asyncHandler(async (req, res) => {
  const existing = await prisma.lcpClient.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: 'Client not found' });

  const fields = ['companyName', 'contactName', 'contactEmail', 'contactPhone', 'packageName', 'status', 'assignedToId', 'notes'];
  const data = {};
  for (const f of fields) {
    if (req.body[f] !== undefined) data[f] = req.body[f] === '' ? null : req.body[f];
  }
  if (req.body.signupDate !== undefined) {
    data.signupDate = req.body.signupDate ? new Date(req.body.signupDate) : null;
  }

  const client = await prisma.lcpClient.update({
    where: { id: req.params.id },
    data,
    include: clientInclude,
  });

  if (req.body.status && req.body.status !== existing.status) {
    await logAudit(prisma, client.id, req.user.id, 'status_changed', `${existing.status} → ${req.body.status}`);
  }

  res.json(client);
}));

router.patch('/clients/:id/steps/:stepType', requireOpsRole, asyncHandler(async (req, res) => {
  const { stepType } = req.params;
  if (!LCP_STEP_TYPES.includes(stepType)) {
    return res.status(400).json({ error: 'Invalid step type' });
  }

  const client = await prisma.lcpClient.findUnique({
    where: { id: req.params.id },
    include: { onboardingSteps: true },
  });
  if (!client) return res.status(404).json({ error: 'Client not found' });

  const step = client.onboardingSteps.find((s) => s.stepType === stepType);
  if (!step) return res.status(404).json({ error: 'Step not found' });

  const { status, platformRef, notes, submittedAt, checkDueAt, completedAt, action } = req.body || {};
  const data = {};

  if (status !== undefined) data.status = status;
  if (platformRef !== undefined) data.platformRef = platformRef || null;
  if (notes !== undefined) data.notes = notes || null;

  // Convenience actions
  if (action === 'submit') {
    data.status = 'submitted';
    data.submittedAt = new Date();
    const days = stepCheckDays(stepType);
    data.checkDueAt = new Date(Date.now() + days * 86_400_000);
  } else if (action === 'complete') {
    data.status = 'complete';
    data.completedAt = new Date();
    if (!step.submittedAt) data.submittedAt = new Date();
  } else if (action === 'in_progress') {
    data.status = 'in_progress';
  } else if (action === 'block') {
    data.status = 'blocked';
  } else if (action === 'reset') {
    data.status = 'pending';
    data.submittedAt = null;
    data.checkDueAt = null;
    data.completedAt = null;
  }

  if (submittedAt !== undefined) data.submittedAt = submittedAt ? new Date(submittedAt) : null;
  if (checkDueAt !== undefined) data.checkDueAt = checkDueAt ? new Date(checkDueAt) : null;
  if (completedAt !== undefined) data.completedAt = completedAt ? new Date(completedAt) : null;

  const updated = await prisma.lcpOnboardingStep.update({
    where: { id: step.id },
    data,
  });

  await prisma.lcpClient.update({ where: { id: client.id }, data: { updatedAt: new Date() } });

  const label = action || status || 'updated';
  await logAudit(prisma, client.id, req.user.id, `step_${stepType}`, label);

  // Auto-promote client to active when all steps complete + draft subscription
  const allSteps = await prisma.lcpOnboardingStep.findMany({ where: { clientId: client.id } });
  const allComplete = allSteps.every((s) => (s.id === updated.id ? updated.status : s.status) === 'complete');
  if (allComplete) {
    await prisma.lcpClient.update({
      where: { id: client.id },
      data: { status: 'active' },
    });
    await logAudit(prisma, client.id, req.user.id, 'auto_active', 'All onboarding steps complete');
    await ensureAutoSubscription(prisma, client.id, req.user.id);
  }

  res.json(updated);
}));

router.delete('/clients/:id', requireOpsRole, asyncHandler(async (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin only' });
  }
  await prisma.lcpClient.delete({ where: { id: req.params.id } });
  res.json({ ok: true });
}));

export default router;
