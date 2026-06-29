/** Integration OAuth audit trail (admin). */

export async function logIntegrationAudit(prisma, { provider, userId, action, detail }) {
  try {
    await prisma.lcpIntegrationAuditLog.create({
      data: {
        provider: provider || null,
        userId: userId || null,
        action,
        detail: detail || null,
      },
    });
  } catch (e) {
    console.error('[Integration audit]', e.message);
  }
}

export async function listIntegrationAudit(prisma, { limit = 50, provider } = {}) {
  return prisma.lcpIntegrationAuditLog.findMany({
    where: provider ? { provider } : undefined,
    orderBy: { createdAt: 'desc' },
    take: limit,
    include: { user: { select: { id: true, name: true, email: true } } },
  });
}
