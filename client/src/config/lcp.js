/** LCP onboarding step definitions (Operations & Setup pillar). */

export const LCP_BRAND = {
  name: 'LCP Business Operations',
  division: 'LUNS',
  goal: 'Build LCP as a standalone company — operations, financials, and support unified',
};

export const LCP_STEP_TYPES = ['sendblue', 'a2p', 'ai', 'dialer'];
export const LCP_STEPS = [
  {
    id: 'sendblue',
    label: 'Sendblue',
    description: 'SMS / messaging account setup',
    eta: '24–48 hrs',
    checkDaysAfterSubmit: 2,
    order: 1,
  },
  {
    id: 'a2p',
    label: 'A2P Registration',
    description: '10DLC brand & campaign compliance',
    eta: '5–7 days',
    checkDaysAfterSubmit: 3,
    order: 2,
  },
  {
    id: 'ai',
    label: 'AI Setup',
    description: 'Realtime AI responder configuration',
    eta: 'Same day',
    checkDaysAfterSubmit: 1,
    order: 3,
  },
  {
    id: 'dialer',
    label: 'Dialer Account',
    description: 'Outbound dialer account provisioning',
    eta: '1–2 days',
    checkDaysAfterSubmit: 2,
    order: 4,
  },
];

export const LCP_CLIENT_STATUSES = [
  { id: 'lead', label: 'Lead', color: 'slate' },
  { id: 'onboarding', label: 'Onboarding', color: 'blue' },
  { id: 'active', label: 'Active', color: 'emerald' },
  { id: 'paused', label: 'Paused', color: 'amber' },
  { id: 'cancelled', label: 'Cancelled', color: 'red' },
];

export const LCP_STEP_STATUSES = [
  { id: 'pending', label: 'Pending' },
  { id: 'submitted', label: 'Submitted' },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'complete', label: 'Complete' },
  { id: 'blocked', label: 'Blocked' },
];

export const LCP_PILLARS = [
  {
    id: 'operations',
    label: 'Operations & Setup',
    shortLabel: 'Operations',
    path: '/lcp/operations',
    phase: 1,
    active: true,
    description: 'Onboarding, Sendblue, A2P, AI, dialer tracking',
  },
  {
    id: 'financials',
    label: 'Financials & Metrics',
    shortLabel: 'Financials',
    path: '/lcp/financials',
    phase: 2,
    active: true,
    description: 'MRR, subscriptions, affiliates, and monthly performance',
  },
  {
    id: 'support',
    label: 'Support & Resources',
    shortLabel: 'Support',
    path: '/lcp/support',
    phase: 2,
    active: true,
    description: 'Ticket queue, knowledge base, and AI-first support',
  },
];

export const LCP_TICKET_PRIORITIES = [
  { id: 'urgent', label: 'Urgent' },
  { id: 'high', label: 'High' },
  { id: 'normal', label: 'Normal' },
  { id: 'low', label: 'Low' },
];

export const LCP_TICKET_STATUSES = [
  { id: 'open', label: 'Open' },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'waiting', label: 'Waiting' },
  { id: 'resolved', label: 'Resolved' },
  { id: 'closed', label: 'Closed' },
];

export const LCP_TICKET_CATEGORIES = [
  { id: 'billing', label: 'Billing' },
  { id: 'onboarding', label: 'Onboarding' },
  { id: 'technical', label: 'Technical' },
  { id: 'ai_responder', label: 'AI Responder' },
  { id: 'other', label: 'Other' },
];

export const LCP_KB_CATEGORIES = [
  { id: 'general', label: 'General' },
  { id: 'onboarding', label: 'Onboarding' },
  { id: 'billing', label: 'Billing' },
  { id: 'technical', label: 'Technical' },
  { id: 'ai', label: 'AI & Automation' },
];

export function stepMeta(stepType) {
  return LCP_STEPS.find((s) => s.id === stepType) || { id: stepType, label: stepType, eta: '', checkDaysAfterSubmit: 2 };
}

/** Ops playbook — aligned with PROJECT X LCP guideline (3 columns). */
export const LCP_OPS_GUIDELINES = [
  {
    id: 'workflow',
    title: 'Standard onboarding workflow',
    points: [
      'Create client record when GHL sub-account is sold or assigned.',
      'Work steps in order: Sendblue → A2P → AI → Dialer.',
      'Mark submitted when filed with the external platform; check-due date auto-calculates.',
      'Mark complete only after verifying the platform shows active/approved.',
      'Client auto-promotes to Active when all four steps are complete.',
    ],
  },
  {
    id: 'checks',
    title: 'Check-due follow-up',
    points: [
      'Sendblue: check after 2 days · A2P: 3 days · AI: 1 day · Dialer: 2 days.',
      'Overdue checks appear in red — review the platform and update status or notes.',
      'Use Blocked when waiting on client docs or carrier approval.',
      'Use In Progress when actively working a ticket with the vendor.',
    ],
  },
  {
    id: 'audit',
    title: 'Audit & accountability',
    points: [
      'Every status change is logged with user and timestamp.',
      'Save platform reference IDs (Sendblue account, campaign ID, etc.) on each step.',
      'Assign an operations lead on intake for clear ownership.',
      'Edit client status manually for paused/cancelled accounts outside onboarding.',
    ],
  },
  {
    id: 'support-ai',
    title: 'Support AI (Column 3)',
    points: [
      'Phase 1: KB articles in-app (Notion links + internal SOPs).',
      'Phase 2: AI drafts reply from KB → admin approves → GHL SMS/email to client.',
      'Phase 3: Auto-reply when KB fully matches; urgent/unknown tickets escalate to human.',
      'Link each ticket to a client with GHL contact ID for delivery.',
    ],
  },
];
