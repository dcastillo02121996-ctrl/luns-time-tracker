/** Deliver approved support replies to GHL (Phase 2: draft → approve → send). */

import { getValidAccessToken } from './integrationConnection.js';
import { logIntegrationAudit } from './integrationAudit.js';
import { sendGhlConversationMessage } from './ghlMessages.js';

function pickChannel(client) {
  if (client?.contactPhone?.trim()) return 'SMS';
  if (client?.contactEmail?.trim()) return 'Email';
  return null;
}

export async function deliverApprovedReply(prisma, ticketId, replyText, userId = null) {
  const ticket = await prisma.lcpSupportTicket.findUnique({
    where: { id: ticketId },
    include: { client: true },
  });
  if (!ticket) throw new Error('Ticket not found');

  const text = replyText?.trim();
  if (!text) throw new Error('Reply is empty');

  const client = ticket.client;
  if (!client?.ghlContactId) {
    const error = client
      ? 'Client has no GHL contact ID — sync from Integrations or link contact'
      : 'Ticket has no client linked';
    await prisma.lcpSupportTicket.update({
      where: { id: ticketId },
      data: { aiSentError: error },
    });
    return { sent: false, channel: null, error };
  }

  const channel = pickChannel(client);
  if (!channel) {
    const error = 'Client has no phone or email for GHL delivery';
    await prisma.lcpSupportTicket.update({
      where: { id: ticketId },
      data: { aiSentError: error },
    });
    return { sent: false, channel: null, error };
  }

  const { accessToken, conn, error: tokenError } = await getValidAccessToken(prisma, 'ghl');
  if (!accessToken || !conn?.externalAccountId) {
    const error = tokenError || 'GHL is not connected';
    await prisma.lcpSupportTicket.update({
      where: { id: ticketId },
      data: { aiSentError: error },
    });
    return { sent: false, channel: null, error };
  }

  const locationId = client.ghlLocationId || conn.externalAccountId;

  try {
    await sendGhlConversationMessage({
      accessToken,
      locationId,
      contactId: client.ghlContactId,
      type: channel,
      message: text,
      subject: `Re: ${ticket.title}`,
      emailTo: channel === 'Email' ? client.contactEmail : undefined,
    });

    await prisma.lcpSupportTicket.update({
      where: { id: ticketId },
      data: {
        aiSentAt: new Date(),
        aiSentChannel: channel.toLowerCase(),
        aiSentError: null,
      },
    });

    await logIntegrationAudit(prisma, {
      provider: 'ghl',
      userId,
      action: 'support_reply_sent',
      detail: `${channel} · ${client.companyName} · ticket ${ticketId.slice(0, 8)}`,
    });

    return {
      sent: true,
      channel: channel.toLowerCase(),
    };
  } catch (e) {
    await prisma.lcpSupportTicket.update({
      where: { id: ticketId },
      data: { aiSentError: e.message },
    });
    return { sent: false, channel: null, error: e.message };
  }
}
