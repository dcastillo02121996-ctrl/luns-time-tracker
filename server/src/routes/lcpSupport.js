import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/async.js';
import { generateTicketDraft, supportAiConfig, supportAiEnabled } from '../lib/supportAi.js';
import { deliverApprovedReply } from '../lib/supportGhlSend.js';
import { tryAutoReplyTicket } from '../lib/supportAutoReply.js';
import {
  fetchNotionPageByUrl,
  syncNotionDatabase,
  kbStatus as notionKbStatus,
  isNotionUrl,
  notionConfigured,
} from '../lib/notionKb.js';

const router = Router();
router.use(authMiddleware);

function requireOpsRole(req, res, next) {
  if (!['admin', 'manager'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  next();
}

const ticketInclude = {
  client: { select: { id: true, companyName: true } },
  assignedTo: { select: { id: true, name: true } },
};

const OPEN_STATUSES = ['open', 'in_progress', 'waiting'];

router.get('/dashboard', requireOpsRole, asyncHandler(async (_req, res) => {
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const [tickets, kbCount] = await Promise.all([
    prisma.lcpSupportTicket.findMany(),
    prisma.lcpKbArticle.count(),
  ]);

  const open = tickets.filter((t) => OPEN_STATUSES.includes(t.status));
  const urgent = open.filter((t) => t.priority === 'urgent' || t.priority === 'high');
  const aiHandledToday = tickets.filter(
    (t) => t.aiHandled && new Date(t.createdAt) >= todayStart
  ).length;
  const resolvedToday = tickets.filter(
    (t) => t.resolvedAt && new Date(t.resolvedAt) >= todayStart
  ).length;

  const byCategory = {};
  for (const t of open) {
    byCategory[t.category] = (byCategory[t.category] || 0) + 1;
  }

  const aiPendingDrafts = tickets.filter((t) => t.aiDraftStatus === 'pending').length;
  const aiEscalated = tickets.filter((t) => t.aiEscalated && t.aiDraftStatus === 'pending').length;
  const aiAutoRepliedToday = tickets.filter(
    (t) => t.aiAutoReplied && new Date(t.createdAt) >= todayStart
  ).length;

  res.json({
    openTickets: open.length,
    urgentTickets: urgent.length,
    aiHandledToday,
    aiPendingDrafts,
    aiEscalated,
    aiAutoRepliedToday,
    aiEnabled: supportAiEnabled(),
    autoReplyEnabled: supportAiConfig().autoReplyEnabled,
    resolvedToday,
    kbArticles: kbCount,
    byCategory,
    queue: open
      .sort((a, b) => {
        const prio = { urgent: 0, high: 1, normal: 2, low: 3 };
        return (prio[a.priority] ?? 9) - (prio[b.priority] ?? 9) || new Date(a.createdAt) - new Date(b.createdAt);
      })
      .slice(0, 10)
      .map((t) => ({
        id: t.id,
        title: t.title,
        priority: t.priority,
        status: t.status,
        category: t.category,
        aiHandled: t.aiHandled,
        aiDraftStatus: t.aiDraftStatus,
        aiAutoReplied: t.aiAutoReplied,
        aiEscalated: t.aiEscalated,
        createdAt: t.createdAt,
      })),
  });
}));

router.get('/tickets', requireOpsRole, asyncHandler(async (req, res) => {
  const { status, priority, category, today, clientId } = req.query;
  const where = {};
  if (status) where.status = status;
  if (priority) where.priority = priority;
  if (category) where.category = category;
  if (clientId) where.clientId = clientId;
  if (today === 'true') {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    where.createdAt = { gte: start };
  }

  const tickets = await prisma.lcpSupportTicket.findMany({
    where,
    include: ticketInclude,
    orderBy: [{ priority: 'asc' }, { createdAt: 'desc' }],
  });

  const prio = { urgent: 0, high: 1, normal: 2, low: 3 };
  tickets.sort((a, b) => (prio[a.priority] ?? 9) - (prio[b.priority] ?? 9) || new Date(b.createdAt) - new Date(a.createdAt));

  res.json(tickets);
}));

router.get('/ai-config', requireOpsRole, asyncHandler(async (_req, res) => {
  res.json(supportAiConfig());
}));

router.post('/tickets', requireOpsRole, asyncHandler(async (req, res) => {
  const {
    title, description, clientId, priority, status, category,
    assignedToId, aiHandled, source, skipAi,
  } = req.body || {};

  if (!title?.trim()) return res.status(400).json({ error: 'Title is required' });

  const ticket = await prisma.lcpSupportTicket.create({
    data: {
      title: title.trim(),
      description: description?.trim() || null,
      clientId: clientId || null,
      priority: priority || 'normal',
      status: status || 'open',
      category: category || 'technical',
      assignedToId: assignedToId || null,
      aiHandled: Boolean(aiHandled),
      source: source || 'manual',
    },
    include: ticketInclude,
  });

  if (supportAiEnabled() && !skipAi && !aiHandled) {
    try {
      const draftResult = await generateTicketDraft(prisma, ticket.id);
      const auto = await tryAutoReplyTicket(prisma, ticket.id, draftResult, req.user.id);
      if (auto.auto && auto.ticket) {
        return res.status(201).json({ ...auto.ticket, _ai: { autoReplied: true, delivery: auto.delivery } });
      }
      const refreshed = await prisma.lcpSupportTicket.findUnique({
        where: { id: ticket.id },
        include: ticketInclude,
      });
      return res.status(201).json({ ...refreshed, _ai: { autoReplied: false, escalated: auto.reason === 'human_review' || auto.reason === 'priority_escalated' } });
    } catch (e) {
      console.warn('[Support AI]', e.message);
    }
  }

  res.status(201).json(ticket);
}));

router.patch('/tickets/:id', requireOpsRole, asyncHandler(async (req, res) => {
  const existing = await prisma.lcpSupportTicket.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: 'Ticket not found' });

  const fields = ['title', 'description', 'clientId', 'priority', 'status', 'category', 'assignedToId', 'aiHandled', 'source', 'aiDraft'];
  const data = {};
  for (const f of fields) {
    if (req.body[f] !== undefined) {
      if (f === 'clientId' || f === 'assignedToId') data[f] = req.body[f] || null;
      else if (f === 'aiHandled') data[f] = Boolean(req.body[f]);
      else if (typeof req.body[f] === 'string') data[f] = req.body[f].trim();
      else data[f] = req.body[f];
    }
  }
  if (req.body.aiDraft !== undefined) {
    data.aiDraftStatus = req.body.aiDraft?.trim() ? 'pending' : 'none';
    data.aiDraftAt = req.body.aiDraft?.trim() ? new Date() : null;
  }

  if (req.body.status === 'resolved' || req.body.status === 'closed') {
    data.resolvedAt = new Date();
  } else if (req.body.status && OPEN_STATUSES.includes(req.body.status)) {
    data.resolvedAt = null;
  }

  const ticket = await prisma.lcpSupportTicket.update({
    where: { id: existing.id },
    data,
    include: ticketInclude,
  });
  res.json(ticket);
}));

router.post('/tickets/:id/ai-draft', requireOpsRole, asyncHandler(async (req, res) => {
  const result = await generateTicketDraft(prisma, req.params.id);
  res.json(result);
}));

router.post('/tickets/:id/ai-draft/approve', requireOpsRole, asyncHandler(async (req, res) => {
  const existing = await prisma.lcpSupportTicket.findUnique({
    where: { id: req.params.id },
    include: { client: true },
  });
  if (!existing) return res.status(404).json({ error: 'Ticket not found' });

  const reply = (req.body?.reply ?? existing.aiDraft)?.trim();
  if (!reply) return res.status(400).json({ error: 'No draft to approve' });

  const sendToGhl = req.body?.sendToGhl !== false;

  let ticket = await prisma.lcpSupportTicket.update({
    where: { id: existing.id },
    data: {
      aiReply: reply,
      aiDraft: reply,
      aiDraftStatus: 'approved',
      aiHandled: true,
      status: req.body?.status || existing.status,
    },
    include: ticketInclude,
  });

  let delivery = null;
  if (sendToGhl) {
    delivery = await deliverApprovedReply(prisma, ticket.id, reply, req.user.id);
    ticket = await prisma.lcpSupportTicket.findUnique({
      where: { id: ticket.id },
      include: ticketInclude,
    });
  }

  res.json({ ticket, delivery });
}));

router.post('/tickets/:id/ai-reply/send', requireOpsRole, asyncHandler(async (req, res) => {
  const existing = await prisma.lcpSupportTicket.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: 'Ticket not found' });

  const reply = (req.body?.reply ?? existing.aiReply ?? existing.aiDraft)?.trim();
  if (!reply) return res.status(400).json({ error: 'No approved reply to send' });

  const delivery = await deliverApprovedReply(prisma, existing.id, reply, req.user.id);
  const ticket = await prisma.lcpSupportTicket.findUnique({
    where: { id: existing.id },
    include: ticketInclude,
  });
  res.json({ ticket, delivery });
}));

router.post('/tickets/:id/ai-draft/reject', requireOpsRole, asyncHandler(async (req, res) => {
  const existing = await prisma.lcpSupportTicket.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: 'Ticket not found' });

  const ticket = await prisma.lcpSupportTicket.update({
    where: { id: existing.id },
    data: {
      aiDraftStatus: 'rejected',
      aiHandled: false,
    },
    include: ticketInclude,
  });
  res.json(ticket);
}));

router.get('/kb/status', requireOpsRole, asyncHandler(async (_req, res) => {
  const [count, notionLinked] = await Promise.all([
    prisma.lcpKbArticle.count(),
    prisma.lcpKbArticle.count({ where: { OR: [{ externalUrl: { not: null } }, { notionPageId: { not: null } }] } }),
  ]);
  res.json({
    ...notionKbStatus(),
    articleCount: count,
    notionLinkedCount: notionLinked,
    aiEnabled: supportAiEnabled(),
    ai: supportAiConfig(),
  });
}));

router.get('/kb', requireOpsRole, asyncHandler(async (req, res) => {
  const category = req.query.category;
  const where = category ? { category } : {};

  const articles = await prisma.lcpKbArticle.findMany({
    where,
    orderBy: { updatedAt: 'desc' },
  });
  res.json(articles);
}));

router.post('/kb', requireOpsRole, asyncHandler(async (req, res) => {
  const { title, category, content, externalUrl } = req.body || {};
  if (!title?.trim()) return res.status(400).json({ error: 'Title is required' });
  if (!content?.trim() && !externalUrl?.trim()) {
    return res.status(400).json({ error: 'Add content or a Notion link for AI to use' });
  }

  const article = await prisma.lcpKbArticle.create({
    data: {
      title: title.trim(),
      category: category || 'general',
      content: content?.trim() || null,
      externalUrl: externalUrl?.trim() || null,
      source: externalUrl?.trim() ? 'notion' : 'manual',
      syncedAt: externalUrl ? new Date() : null,
    },
  });
  res.status(201).json(article);
}));

router.post('/kb/import-notion', requireOpsRole, asyncHandler(async (req, res) => {
  const { url, category, title: titleOverride } = req.body || {};
  if (!url?.trim()) return res.status(400).json({ error: 'Notion URL is required' });
  if (!isNotionUrl(url)) return res.status(400).json({ error: 'URL must be a Notion page link (notion.so or notion.site)' });

  if (!notionConfigured()) {
    return res.status(400).json({
      error: 'NOTION_API_TOKEN is not set — add it to server/.env to import page content, or paste knowledge manually.',
    });
  }

  const fetched = await fetchNotionPageByUrl(url.trim());
  const title = titleOverride?.trim() || fetched.title;
  const data = {
    title,
    category: category || 'general',
    content: fetched.content,
    externalUrl: fetched.externalUrl,
    notionPageId: fetched.pageId,
    source: 'notion',
    syncedAt: new Date(),
  };

  const existing = await prisma.lcpKbArticle.findFirst({
    where: {
      OR: [
        { notionPageId: fetched.pageId },
        { externalUrl: fetched.externalUrl },
      ],
    },
  });

  const article = existing
    ? await prisma.lcpKbArticle.update({ where: { id: existing.id }, data })
    : await prisma.lcpKbArticle.create({ data });

  res.status(existing ? 200 : 201).json({ article, updated: Boolean(existing) });
}));

router.post('/kb/:id/sync-notion', requireOpsRole, asyncHandler(async (req, res) => {
  const existing = await prisma.lcpKbArticle.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: 'Article not found' });

  const url = existing.externalUrl;
  if (!url || !isNotionUrl(url)) {
    return res.status(400).json({ error: 'This article has no Notion URL to sync' });
  }
  if (!notionConfigured()) {
    return res.status(400).json({ error: 'NOTION_API_TOKEN is not configured' });
  }

  const fetched = await fetchNotionPageByUrl(url);
  const article = await prisma.lcpKbArticle.update({
    where: { id: existing.id },
    data: {
      title: existing.title || fetched.title,
      content: fetched.content,
      notionPageId: fetched.pageId,
      source: 'notion',
      syncedAt: new Date(),
    },
  });
  res.json(article);
}));

router.delete('/kb/:id', requireOpsRole, asyncHandler(async (req, res) => {
  const existing = await prisma.lcpKbArticle.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: 'Article not found' });
  await prisma.lcpKbArticle.delete({ where: { id: existing.id } });
  res.json({ ok: true });
}));

router.patch('/kb/:id', requireOpsRole, asyncHandler(async (req, res) => {
  const existing = await prisma.lcpKbArticle.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: 'Article not found' });

  const data = {};
  if (req.body.title !== undefined) data.title = req.body.title.trim();
  if (req.body.category !== undefined) data.category = req.body.category;
  if (req.body.content !== undefined) data.content = req.body.content?.trim() || null;
  if (req.body.externalUrl !== undefined) {
    data.externalUrl = req.body.externalUrl?.trim() || null;
    data.syncedAt = data.externalUrl ? new Date() : null;
  }

  const article = await prisma.lcpKbArticle.update({ where: { id: existing.id }, data });
  res.json(article);
}));

router.post('/kb/sync', requireOpsRole, asyncHandler(async (_req, res) => {
  const now = new Date();
  let synced = 0;
  let imported = 0;
  const errors = [];

  if (notionConfigured() && process.env.NOTION_KB_DATABASE_ID?.trim()) {
    try {
      const rows = await syncNotionDatabase();
      for (const row of rows) {
        try {
          const existing = await prisma.lcpKbArticle.findFirst({
            where: { OR: [{ notionPageId: row.pageId }, { externalUrl: row.externalUrl }] },
          });
          const data = {
            title: row.title,
            content: row.content,
            externalUrl: row.externalUrl,
            notionPageId: row.pageId,
            source: 'notion',
            syncedAt: now,
          };
          if (existing) {
            await prisma.lcpKbArticle.update({ where: { id: existing.id }, data });
          } else {
            await prisma.lcpKbArticle.create({ data: { ...data, category: 'general' } });
            imported += 1;
          }
          synced += 1;
        } catch (e) {
          errors.push({ title: row.title, error: e.message });
        }
      }
    } catch (e) {
      errors.push({ error: e.message });
    }
  }

  const linked = await prisma.lcpKbArticle.findMany({
    where: {
      OR: [{ externalUrl: { not: null } }, { notionPageId: { not: null } }],
    },
  });

  if (notionConfigured()) {
    for (const article of linked) {
      if (!article.externalUrl || !isNotionUrl(article.externalUrl)) continue;
      if (article.notionPageId && process.env.NOTION_KB_DATABASE_ID) continue;
      try {
        const fetched = await fetchNotionPageByUrl(article.externalUrl);
        await prisma.lcpKbArticle.update({
          where: { id: article.id },
          data: {
            content: fetched.content,
            notionPageId: fetched.pageId,
            syncedAt: now,
          },
        });
        synced += 1;
      } catch (e) {
        errors.push({ title: article.title, error: e.message });
      }
    }
  } else {
    await prisma.lcpKbArticle.updateMany({
      where: { externalUrl: { not: null } },
      data: { syncedAt: now },
    });
    synced = linked.length;
  }

  res.json({ synced, imported, syncedAt: now, errors: errors.slice(0, 10) });
}));

export default router;
