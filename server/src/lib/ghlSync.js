/** Pull GHL contacts into LCP after OAuth connect. */

import { listGhlContacts, ghlContactToParsed } from './ghlOAuth.js';
import { upsertClientFromGhl } from './lcpGhl.js';
import { logIntegrationAudit } from './integrationAudit.js';

export async function syncGhlContacts(prisma, accessToken, locationId, userId) {
  const contacts = await listGhlContacts(accessToken, locationId);
  let created = 0;
  let updated = 0;
  let ignored = 0;

  for (const contact of contacts) {
    const parsed = ghlContactToParsed(contact, locationId);
    const result = await upsertClientFromGhl(prisma, parsed);
    if (result.action === 'created') created++;
    else if (result.action === 'updated') updated++;
    else ignored++;
  }

  await prisma.lcpIntegrationConnection.update({
    where: { provider: 'ghl' },
    data: { lastSyncAt: new Date(), lastError: null },
  });

  await logIntegrationAudit(prisma, {
    provider: 'ghl',
    userId,
    action: 'sync_complete',
    detail: `${contacts.length} contacts · ${created} created · ${updated} updated`,
  });

  return { total: contacts.length, created, updated, ignored };
}
