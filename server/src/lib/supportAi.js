/** Support AI — KB-grounded drafts + Phase 3 auto-reply for known topics. */

const DEFAULT_MODEL = 'gpt-4o-mini';
const MIN_KB_SCORE = 3;

export function supportAiEnabled() {
  return Boolean(process.env.OPENAI_API_KEY?.trim());
}

export function supportAiAutoReplyEnabled() {
  if (!supportAiEnabled()) return false;
  return process.env.SUPPORT_AI_AUTO_REPLY !== 'false';
}

export function supportAiConfig() {
  return {
    enabled: supportAiEnabled(),
    autoReplyEnabled: supportAiAutoReplyEnabled(),
    model: process.env.OPENAI_MODEL || DEFAULT_MODEL,
    minKbScore: MIN_KB_SCORE,
  };
}

function tokenize(text) {
  return String(text || '').toLowerCase().split(/\W+/).filter((w) => w.length > 2);
}

export function scoreKbMatch(ticket, articles) {
  const ticketTokens = new Set([
    ...tokenize(ticket.title),
    ...tokenize(ticket.description),
  ]);
  let best = 0;
  for (const a of articles) {
    let score = 0;
    if (a.category === ticket.category) score += 2;
    const articleTokens = new Set(tokenize(`${a.title} ${a.content}`));
    for (const t of ticketTokens) {
      if (articleTokens.has(t)) score += 1;
    }
    best = Math.max(best, score);
  }
  return best;
}

function pickKbArticles(articles, ticketCategory, limit = 8) {
  const sameCategory = articles.filter((a) => a.category === ticketCategory);
  const rest = articles.filter((a) => a.category !== ticketCategory);
  return [...sameCategory, ...rest].slice(0, limit);
}

function buildKbContext(articles) {
  if (!articles.length) return 'No knowledge base articles available.';
  return articles.map((a, i) => {
    const body = a.content?.trim() || '(See linked doc)';
    const link = a.externalUrl ? `\nLink: ${a.externalUrl}` : '';
    return `[${i + 1}] ${a.title} (${a.category})\n${body}${link}`;
  }).join('\n\n');
}

export function parseDraftResponse(raw) {
  const match = raw.match(/\[AUTO_REPLY:(YES|NO)\]/i);
  const canAutoReply = match?.[1]?.toUpperCase() === 'YES';
  const draft = raw.replace(/\n?\[AUTO_REPLY:(YES|NO)\]/gi, '').trim();
  return { draft, canAutoReply };
}

export async function generateTicketDraft(prisma, ticketId) {
  if (!supportAiEnabled()) {
    throw new Error('OPENAI_API_KEY is not configured on the server');
  }

  const ticket = await prisma.lcpSupportTicket.findUnique({
    where: { id: ticketId },
    include: { client: { select: { companyName: true, packageName: true, contactName: true } } },
  });
  if (!ticket) throw new Error('Ticket not found');

  const articles = await prisma.lcpKbArticle.findMany({ orderBy: { updatedAt: 'desc' } });
  const kbSlice = pickKbArticles(articles, ticket.category);
  const kbContext = buildKbContext(kbSlice);
  const kbScore = scoreKbMatch(ticket, kbSlice);

  const autoHint = supportAiAutoReplyEnabled()
    ? `\nAfter your reply, on a new line write exactly [AUTO_REPLY:YES] if the KB fully answers this with no billing ambiguity or account-specific unknowns, otherwise [AUTO_REPLY:NO].`
    : '';

  const systemPrompt = `You are LUNS LCP support assistant. Draft a professional, helpful reply for an internal support agent to send to a client.
Use the knowledge base when relevant. If KB does not cover the issue, say what to check and suggest next steps.
Be concise (2–5 short paragraphs max). Do not invent billing amounts or account details not in the ticket.
Output the reply text first, then the auto-reply tag.${autoHint}`;

  const userPrompt = `Ticket title: ${ticket.title}
Category: ${ticket.category}
Priority: ${ticket.priority}
Client: ${ticket.client?.companyName || 'Unknown'}${ticket.client?.packageName ? ` (${ticket.client.packageName})` : ''}
Description: ${ticket.description || '(none)'}

Knowledge base:
${kbContext}

Draft the support reply:`;

  const model = process.env.OPENAI_MODEL || DEFAULT_MODEL;
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0.4,
      max_tokens: 850,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || 'OpenAI request failed');
  }

  const raw = data.choices?.[0]?.message?.content?.trim();
  if (!raw) throw new Error('Empty AI response');

  const { draft, canAutoReply } = supportAiAutoReplyEnabled()
    ? parseDraftResponse(raw)
    : { draft: raw, canAutoReply: false };

  const updated = await prisma.lcpSupportTicket.update({
    where: { id: ticketId },
    data: {
      aiDraft: draft,
      aiDraftStatus: 'pending',
      aiDraftAt: new Date(),
      aiEscalated: false,
      aiAutoReplied: false,
    },
    include: {
      client: { select: { id: true, companyName: true } },
      assignedTo: { select: { id: true, name: true } },
    },
  });

  return {
    draft,
    ticket: updated,
    kbArticlesUsed: kbSlice.length,
    kbScore,
    canAutoReply: canAutoReply && kbScore >= MIN_KB_SCORE,
  };
}
