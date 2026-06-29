/** Notion API — fetch page content for Support AI knowledge base. */

const NOTION_API = 'https://api.notion.com/v1';
const NOTION_VERSION = '2022-06-28';
const MAX_CONTENT_CHARS = 14_000;

export function notionConfigured() {
  return Boolean(process.env.NOTION_API_TOKEN?.trim());
}

export function extractNotionPageId(url) {
  if (!url?.trim()) return null;
  const cleaned = url.trim();

  const uuidMatch = cleaned.match(
    /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i,
  );
  if (uuidMatch) return uuidMatch[1];

  const hex32 = cleaned.match(/([0-9a-f]{32})(?:\?|#|$)/i)?.[1]
    || cleaned.split('-').pop()?.match(/^([0-9a-f]{32})$/i)?.[1];
  if (hex32) {
    const raw = hex32.toLowerCase();
    return `${raw.slice(0, 8)}-${raw.slice(8, 12)}-${raw.slice(12, 16)}-${raw.slice(16, 20)}-${raw.slice(20)}`;
  }
  return null;
}

export function isNotionUrl(url) {
  return Boolean(url && /notion\.(so|site)/i.test(url));
}

function richTextToPlain(richText) {
  return (richText || []).map((r) => r.plain_text || '').join('');
}

function blockToText(block) {
  const type = block.type;
  const data = block[type];
  if (!data) return '';

  const textTypes = [
    'paragraph', 'heading_1', 'heading_2', 'heading_3',
    'bulleted_list_item', 'numbered_list_item', 'quote', 'callout', 'toggle',
  ];
  if (textTypes.includes(type)) {
    const prefix = type.startsWith('heading_') ? '\n## ' : type.includes('list') ? '• ' : '';
    return prefix + richTextToPlain(data.rich_text);
  }
  if (type === 'code') return richTextToPlain(data.rich_text);
  if (type === 'to_do') {
    return `${data.checked ? '[x]' : '[ ]'} ${richTextToPlain(data.rich_text)}`;
  }
  return '';
}

async function notionFetch(path, options = {}) {
  const token = process.env.NOTION_API_TOKEN?.trim();
  if (!token) throw new Error('NOTION_API_TOKEN is not configured on the server');

  const res = await fetch(`${NOTION_API}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Notion-Version': NOTION_VERSION,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || data.error || `Notion API error (${res.status})`);
  }
  return data;
}

async function fetchBlockChildren(pageId) {
  const lines = [];
  let cursor;

  for (let page = 0; page < 30; page++) {
    const qs = new URLSearchParams({ page_size: '100' });
    if (cursor) qs.set('start_cursor', cursor);
    const data = await notionFetch(`/blocks/${pageId}/children?${qs}`);
    for (const block of data.results || []) {
      const line = blockToText(block);
      if (line.trim()) lines.push(line.trim());
    }
    if (!data.has_more || !data.next_cursor) break;
    cursor = data.next_cursor;
  }

  return lines.join('\n').slice(0, MAX_CONTENT_CHARS);
}

function pageTitle(page) {
  const props = page.properties || {};
  for (const key of ['title', 'Title', 'Name', 'name']) {
    const field = props[key];
    if (field?.title) return richTextToPlain(field.title).trim();
  }
  return '';
}

export async function fetchNotionPageByUrl(url) {
  const pageId = extractNotionPageId(url);
  if (!pageId) throw new Error('Could not parse Notion page ID from URL');

  const page = await notionFetch(`/pages/${pageId}`);
  let title = pageTitle(page);
  const body = await fetchBlockChildren(pageId);
  if (!title && body) {
    const firstLine = body.split('\n')[0]?.replace(/^#+\s*/, '').trim();
    if (firstLine) title = firstLine.slice(0, 120);
  }
  if (!title) title = 'Notion article';

  return {
    pageId,
    title,
    content: body || '(No text content found — add a summary manually or check Notion page sharing.)',
    externalUrl: url.trim(),
  };
}

export async function syncNotionDatabase() {
  const dbId = process.env.NOTION_KB_DATABASE_ID?.trim();
  if (!dbId) throw new Error('NOTION_KB_DATABASE_ID is not configured');
  if (!notionConfigured()) throw new Error('NOTION_API_TOKEN is not configured');

  const pages = [];
  let cursor;
  for (let i = 0; i < 20; i++) {
    const body = { page_size: 50 };
    if (cursor) body.start_cursor = cursor;
    const data = await notionFetch(`/databases/${dbId}/query`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    pages.push(...(data.results || []));
    if (!data.has_more || !data.next_cursor) break;
    cursor = data.next_cursor;
  }

  const imported = [];
  for (const page of pages) {
    const title = pageTitle(page) || 'Notion article';
    const pageId = page.id;
    const externalUrl = page.url || `https://www.notion.so/${pageId.replace(/-/g, '')}`;
    const content = await fetchBlockChildren(pageId);
    imported.push({ pageId, title, content, externalUrl });
  }
  return imported;
}

export function kbStatus() {
  return {
    notionConfigured: notionConfigured(),
    notionDatabaseId: process.env.NOTION_KB_DATABASE_ID || null,
  };
}
