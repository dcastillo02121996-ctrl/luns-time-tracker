/** Phase 3 — auto-reply known topics; escalate unknown to human queue. */

import { deliverApprovedReply } from './supportGhlSend.js';
import { supportAiAutoReplyEnabled } from './supportAi.js';

const ESCALATE_PRIORITIES = new Set(['urgent', 'high']);
const MIN_KB_SCORE = 3;

export async function tryAutoReplyTicket(prisma, ticketId, { draft, canAutoReply, kbScore }, userId = null) {
  if (!supportAiAutoReplyEnabled()) {
    return { auto: false, reason: 'disabled' };
  }

  const ticket = await prisma.lcpSupportTicket.findUnique({
    where: { id: ticketId },
    include: { client: true },
  });
  if (!ticket) return { auto: false, reason: 'not_found' };

  if (ESCALATE_PRIORITIES.has(ticket.priority)) {
    await prisma.lcpSupportTicket.update({
      where: { id: ticketId },
      data: { aiEscalated: true, aiDraftStatus: 'pending' },
    });
    return { auto: false, reason: 'priority_escalated' };
  }

  if (!canAutoReply || kbScore < MIN_KB_SCORE) {
    await prisma.lcpSupportTicket.update({
      where: { id: ticketId },
      data: { aiEscalated: true, aiDraftStatus: 'pending' },
    });
    return { auto: false, reason: 'human_review', kbScore };
  }

  await prisma.lcpSupportTicket.update({
    where: { id: ticketId },
    data: {
      aiDraft: draft,
      aiReply: draft,
      aiDraftStatus: 'approved',
      aiHandled: true,
      aiAutoReplied: true,
      aiEscalated: false,
      status: 'resolved',
      resolvedAt: new Date(),
    },
  });

  const delivery = await deliverApprovedReply(prisma, ticketId, draft, userId);

  if (!delivery.sent) {
    await prisma.lcpSupportTicket.update({
      where: { id: ticketId },
      data: {
        aiAutoReplied: false,
        aiEscalated: true,
        aiDraftStatus: 'pending',
        status: ticket.status,
        resolvedAt: null,
      },
    });
    return { auto: false, reason: 'send_failed', delivery };
  }

  const updated = await prisma.lcpSupportTicket.findUnique({
    where: { id: ticketId },
    include: {
      client: { select: { id: true, companyName: true } },
      assignedTo: { select: { id: true, name: true } },
    },
  });

  return { auto: true, delivery, ticket: updated };
}
