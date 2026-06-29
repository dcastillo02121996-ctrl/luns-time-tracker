/** Shared LCP constants (server). */
export const LCP_STEP_TYPES = ['sendblue', 'a2p', 'ai', 'dialer'];

export const LCP_STEPS = [
  { id: 'sendblue', label: 'Sendblue', checkDaysAfterSubmit: 2 },
  { id: 'a2p', label: 'A2P Registration', checkDaysAfterSubmit: 3 },
  { id: 'ai', label: 'AI Setup', checkDaysAfterSubmit: 1 },
  { id: 'dialer', label: 'Dialer Account', checkDaysAfterSubmit: 2 },
];

export function stepCheckDays(stepType) {
  return LCP_STEPS.find((s) => s.id === stepType)?.checkDaysAfterSubmit ?? 2;
}

export function defaultOnboardingSteps() {
  return LCP_STEP_TYPES.map((stepType) => ({ stepType, status: 'pending' }));
}

async function logAudit(prisma, clientId, userId, action, detail) {
  await prisma.lcpAuditLog.create({
    data: { clientId, userId: userId || null, action, detail: detail || null },
  });
}

export { logAudit };
