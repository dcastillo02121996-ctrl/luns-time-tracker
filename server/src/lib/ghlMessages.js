/** Send outbound messages via GHL Conversations API. */

const GHL_API = 'https://services.leadconnectorhq.com';

async function ghlPost(path, accessToken, locationId, body) {
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    Version: '2021-07-28',
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (locationId) headers.LocationId = locationId;

  const res = await fetch(`${GHL_API}${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || data.error || data.msg || 'GHL message send failed');
  }
  return data;
}

/** @param {'SMS'|'Email'} type */
export async function sendGhlConversationMessage({
  accessToken,
  locationId,
  contactId,
  type,
  message,
  subject,
  emailTo,
}) {
  if (!contactId?.trim()) throw new Error('GHL contact ID is required');
  if (!message?.trim()) throw new Error('Message is empty');

  const body = {
    type,
    contactId: contactId.trim(),
    message: message.trim(),
  };
  if (locationId) body.locationId = locationId;

  if (type === 'Email') {
    body.subject = subject || 'Support reply';
    body.html = `<div style="font-family:sans-serif;line-height:1.5">${message.trim().replace(/\n/g, '<br>')}</div>`;
    if (emailTo) body.emailTo = emailTo;
  }

  return ghlPost('/conversations/messages', accessToken, locationId, body);
}
