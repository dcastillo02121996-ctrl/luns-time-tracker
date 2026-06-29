/** GoHighLevel webhook parsing and LCP automation helpers. */

import { defaultOnboardingSteps, logAudit } from './lcp.js';

export const PACKAGE_MRR_DEFAULTS = {
  'ghl pro': 297,
  'ghl starter': 97,
  'ghl agency': 497,
  'ghl unlimited': 397,
};

const DEFAULT_MRR = 197;

export function defaultMrrForPackage(packageName) {
  if (!packageName) return DEFAULT_MRR;
  const lower = packageName.toLowerCase();
  for (const [key, mrr] of Object.entries(PACKAGE_MRR_DEFAULTS)) {
    if (lower.includes(key)) return mrr;
  }
  return DEFAULT_MRR;
}

function pick(...values) {
  for (const v of values) {
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v).trim();
  }
  return null;
}

function pickContact(body) {
  return body?.contact
    || body?.data?.contact
    || body?.data
    || body?.payload?.contact
    || body?.payload
    || body;
}

/** Normalize common GHL workflow / inbound webhook shapes. */
export function parseGhlWebhook(body) {
  const contact = pickContact(body);
  const first = pick(contact.first_name, contact.firstName);
  const last = pick(contact.last_name, contact.lastName);
  const fullName = pick(contact.name, contact.full_name, contact.fullName, [first, last].filter(Boolean).join(' '));

  const tags = contact.tags || body?.tags || [];
  const tagList = Array.isArray(tags) ? tags : String(tags).split(',').map((t) => t.trim());
  const packageFromTags = tagList.find((t) => /ghl|pro|starter|agency|package/i.test(t)) || null;

  const custom = contact.customFields || contact.custom_fields || body?.customFields || {};
  const packageFromCustom = pick(
    custom.package,
    custom.package_name,
    custom.ghl_package,
    custom['GHL Package'],
  );

  const eventType = pick(
    body?.type,
    body?.event,
    body?.eventType,
    body?.trigger,
    'contact.created',
  ).toLowerCase();

  return {
    eventType,
    ghlContactId: pick(contact.id, contact.contact_id, contact.contactId, body?.contact_id),
    companyName: pick(
      contact.company_name,
      contact.companyName,
      contact.business_name,
      contact.businessName,
      contact.company,
      fullName,
      'GHL Client',
    ),
    contactName: fullName,
    contactEmail: pick(contact.email, contact.contact_email)?.toLowerCase() || null,
    contactPhone: pick(contact.phone, contact.phone_number, contact.phoneNumber),
    packageName: pick(
      body?.packageName,
      body?.package,
      packageFromCustom,
      packageFromTags,
    ),
    notes: pick(body?.notes, contact.notes),
    monthlyRevenue: Number(body?.monthlyRevenue || body?.amount || contact.monthly_revenue) || null,
    ghlLocationId: pick(body?.locationId, contact.location_id, contact.locationId),
  };
}

export async function ensureAutoSubscription(prisma, clientId, userId = null) {
  const existing = await prisma.lcpSubscription.findUnique({ where: { clientId } });
  if (existing) return existing;

  const client = await prisma.lcpClient.findUnique({ where: { id: clientId } });
  if (!client) return null;

  const monthlyRevenue = defaultMrrForPackage(client.packageName);
  const sub = await prisma.lcpSubscription.create({
    data: {
      clientId,
      monthlyRevenue,
      startedAt: client.signupDate || new Date(),
    },
  });

  await logAudit(
    prisma,
    clientId,
    userId,
    'auto_subscription',
    `MRR $${monthlyRevenue} (${client.packageName || 'default package'})`,
  );

  return sub;
}

export async function promoteClientIfOnboardingComplete(prisma, clientId, userId = null) {
  const steps = await prisma.lcpOnboardingStep.findMany({ where: { clientId } });
  if (!steps.length || !steps.every((s) => s.status === 'complete')) return false;

  await prisma.lcpClient.update({
    where: { id: clientId },
    data: { status: 'active' },
  });
  await logAudit(prisma, clientId, userId, 'auto_active', 'All onboarding steps complete');
  await ensureAutoSubscription(prisma, clientId, userId);
  return true;
}

export async function upsertClientFromGhl(prisma, parsed) {
  const { ghlContactId, contactEmail, companyName } = parsed;
  if (!companyName && !contactEmail && !ghlContactId) {
    throw new Error('Webhook missing company name, email, and contact id');
  }

  let existing = null;
  if (ghlContactId) {
    existing = await prisma.lcpClient.findUnique({ where: { ghlContactId } });
  }
  if (!existing && contactEmail) {
    existing = await prisma.lcpClient.findFirst({ where: { contactEmail } });
  }

  const event = parsed.eventType || '';
  const isCancel = /cancel|churn|unsub|delete/i.test(event);
  const isSale = /sale|payment|purchase|subscribed|won|invoice\.paid/i.test(event);

  if (existing) {
    const data = {};
    if (parsed.companyName) data.companyName = parsed.companyName;
    if (parsed.contactName) data.contactName = parsed.contactName;
    if (parsed.contactEmail) data.contactEmail = parsed.contactEmail;
    if (parsed.contactPhone) data.contactPhone = parsed.contactPhone;
    if (parsed.packageName) data.packageName = parsed.packageName;
    if (ghlContactId && !existing.ghlContactId) data.ghlContactId = ghlContactId;
    if (parsed.ghlLocationId) data.ghlLocationId = parsed.ghlLocationId;
    if (parsed.notes) data.notes = parsed.notes;

    if (isCancel) {
      data.status = 'cancelled';
      const sub = await prisma.lcpSubscription.findUnique({ where: { clientId: existing.id } });
      if (sub && !sub.cancelledAt) {
        await prisma.lcpSubscription.update({
          where: { id: sub.id },
          data: { cancelledAt: new Date(), cancelReason: 'GHL webhook cancellation' },
        });
      }
    }

    const updated = await prisma.lcpClient.update({ where: { id: existing.id }, data });
    await logAudit(prisma, existing.id, null, 'ghl_webhook_update', event || 'contact.updated');
    if (isSale && parsed.monthlyRevenue) {
      await syncGhlSubscription(prisma, existing.id, parsed.monthlyRevenue);
    }
    return { action: 'updated', client: updated };
  }

  if (isCancel) {
    return { action: 'ignored', reason: 'cancel event for unknown contact' };
  }

  const client = await prisma.lcpClient.create({
    data: {
      companyName: companyName || contactEmail || 'GHL Client',
      contactName: parsed.contactName,
      contactEmail: parsed.contactEmail,
      contactPhone: parsed.contactPhone,
      packageName: parsed.packageName,
      ghlContactId: ghlContactId || null,
      ghlLocationId: parsed.ghlLocationId || null,
      status: 'onboarding',
      signupDate: new Date(),
      notes: parsed.notes ? `GHL: ${parsed.notes}` : 'Created via GHL webhook',
      onboardingSteps: { create: defaultOnboardingSteps() },
    },
  });

  await logAudit(prisma, client.id, null, 'ghl_webhook_create', event || 'contact.created');
  if (isSale || parsed.packageName) {
    await ensureAutoSubscription(prisma, client.id, null);
    const sub = await prisma.lcpSubscription.findUnique({ where: { clientId: client.id } });
    if (sub) {
      await prisma.lcpSubscription.update({
        where: { id: sub.id },
        data: { billingSource: 'ghl' },
      });
    }
  }
  return { action: 'created', client };
}

async function syncGhlSubscription(prisma, clientId, monthlyRevenue) {
  const amount = monthlyRevenue || null;
  const existing = await prisma.lcpSubscription.findUnique({ where: { clientId } });
  if (existing) {
    return prisma.lcpSubscription.update({
      where: { id: existing.id },
      data: {
        monthlyRevenue: amount ?? existing.monthlyRevenue,
        billingSource: 'ghl',
      },
    });
  }
  const client = await prisma.lcpClient.findUnique({ where: { id: clientId } });
  const mrr = amount ?? defaultMrrForPackage(client?.packageName);
  return prisma.lcpSubscription.create({
    data: { clientId, monthlyRevenue: mrr, billingSource: 'ghl' },
  });
}
