/** Monthly LCP performance report (Column 2 — billings, commissions, MoM narrative). */

function monthKey(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function parseMonthKey(key) {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1);
}

function previousMonthKey(key) {
  const d = parseMonthKey(key);
  d.setMonth(d.getMonth() - 1);
  return monthKey(d);
}

function monthLabel(key) {
  const d = parseMonthKey(key);
  return d.toLocaleString('en-US', { month: 'long', year: 'numeric' });
}

function isActiveInMonth(sub, month) {
  const [y, m] = month.split('-').map(Number);
  const start = new Date(y, m - 1, 1);
  const end = new Date(y, m, 0, 23, 59, 59);
  const subStart = new Date(sub.startedAt);
  if (subStart > end) return false;
  if (sub.cancelledAt && new Date(sub.cancelledAt) < start) return false;
  return true;
}

function monthStats(subscriptions, commissions, month) {
  const activeInMonth = subscriptions.filter((s) => isActiveInMonth(s, month));
  const grossMrr = activeInMonth.reduce((sum, s) => sum + s.monthlyRevenue, 0);
  const newSignups = subscriptions.filter((s) => monthKey(s.startedAt) === month).length;
  const churned = subscriptions.filter((s) => s.cancelledAt && monthKey(s.cancelledAt) === month).length;
  const setupFees = subscriptions
    .filter((s) => monthKey(s.startedAt) === month)
    .reduce((sum, s) => sum + (s.setupFee || 0), 0);

  const monthCommissions = commissions.filter((c) => c.periodMonth === month);
  const affiliateAccrued = monthCommissions.reduce((sum, c) => sum + c.amount, 0);
  const affiliatePaid = monthCommissions
    .filter((c) => c.status === 'paid')
    .reduce((sum, c) => sum + c.amount, 0);

  return {
    month,
    activeClients: activeInMonth.length,
    grossMrr,
    newSignups,
    churned,
    setupFees,
    affiliateAccrued,
    affiliatePaid,
    netMrr: Math.round((grossMrr - affiliateAccrued) * 100) / 100,
  };
}

function delta(cur, prev) {
  if (prev === 0) return cur === 0 ? 0 : 100;
  return Math.round(((cur - prev) / prev) * 1000) / 10;
}

function formatDelta(n, isMoney = false) {
  const prefix = n > 0 ? '+' : '';
  if (isMoney) return `${prefix}$${Math.abs(n).toFixed(0)}`;
  return `${prefix}${n}`;
}

function buildNarrative(cur, prev, deltas) {
  const parts = [];
  if (deltas.grossMrr > 0) parts.push(`MRR up ${deltas.grossMrr}% month-over-month`);
  else if (deltas.grossMrr < 0) parts.push(`MRR down ${Math.abs(deltas.grossMrr)}% month-over-month`);
  else parts.push('MRR flat month-over-month');

  parts.push(`${cur.newSignups} new signup${cur.newSignups === 1 ? '' : 's'}`);
  if (cur.churned > 0) parts.push(`${cur.churned} cancellation${cur.churned === 1 ? '' : 's'}`);

  if (deltas.activeClients > 0) parts.push(`active client base grew by ${deltas.activeClients}`);
  else if (deltas.activeClients < 0) parts.push(`active clients declined by ${Math.abs(deltas.activeClients)}`);

  if (cur.netMrr > prev.netMrr) parts.push('net revenue improved after affiliate accruals');
  else if (cur.netMrr < prev.netMrr) parts.push('net revenue decreased after affiliate accruals');

  return `${parts.join('; ')}.`;
}

export async function buildMonthlyPerformanceReport(prisma, monthInput) {
  const month = monthInput || monthKey(new Date());
  const prevKey = previousMonthKey(month);

  const [subscriptions, commissions] = await Promise.all([
    prisma.lcpSubscription.findMany(),
    prisma.lcpCommission.findMany(),
  ]);

  const current = monthStats(subscriptions, commissions, month);
  const previous = monthStats(subscriptions, commissions, prevKey);

  const deltas = {
    activeClients: current.activeClients - previous.activeClients,
    grossMrr: delta(current.grossMrr, previous.grossMrr),
    newSignups: current.newSignups - previous.newSignups,
    churned: current.churned - previous.churned,
    netMrr: delta(current.netMrr, previous.netMrr),
  };

  const trend = [];
  const base = parseMonthKey(month);
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(base.getFullYear(), base.getMonth() - i, 1);
    trend.push(monthStats(subscriptions, commissions, monthKey(d)));
  }

  return {
    month,
    monthLabel: monthLabel(month),
    previousMonth: prevKey,
    previousMonthLabel: monthLabel(prevKey),
    current,
    previous,
    deltas,
    deltaLabels: {
      activeClients: formatDelta(deltas.activeClients),
      grossMrr: `${deltas.grossMrr >= 0 ? '+' : ''}${deltas.grossMrr}%`,
      newSignups: formatDelta(deltas.newSignups),
      churned: formatDelta(deltas.churned),
      netMrr: `${deltas.netMrr >= 0 ? '+' : ''}${deltas.netMrr}%`,
    },
    narrative: buildNarrative(current, previous, deltas),
    trend,
    generatedAt: new Date().toISOString(),
  };
}

export { monthKey };
