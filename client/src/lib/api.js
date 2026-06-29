import { formatCentralDate, formatCentralTime } from './datetime';

const API = import.meta.env.VITE_API_URL || '/api';

export function getApiBase() {
  return API.replace(/\/api\/?$/, '');
}

function getToken() {
  return localStorage.getItem('px_token');
}

async function request(path, options = {}) {
  const token = getToken();
  const res = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const raw = data.error || data.message || 'Request failed';
    const msg = typeof raw === 'string' ? raw.split('\n').find((l) => l.trim() && !l.startsWith('{')) || raw.split('\n')[0] : 'Request failed';
    throw new Error(msg.trim());
  }
  return data;
}

export const api = {
  login: (email, password) =>
    request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  authConfig: () => request('/auth/config'),
  register: (body) => request('/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  forgotPassword: (email) => request('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }),
  resetPassword: (token, password) =>
    request('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, password }) }),
  changeMyPassword: (currentPassword, newPassword) =>
    request('/auth/me/password', { method: 'PUT', body: JSON.stringify({ currentPassword, newPassword }) }),
  createUser: (body) => request('/auth/users', { method: 'POST', body: JSON.stringify(body) }),
  adminResetPassword: (userId, newPassword) =>
    request(`/auth/users/${userId}/password`, { method: 'PUT', body: JSON.stringify({ newPassword }) }),
  me: () => request('/auth/me'),
  users: () => request('/auth/users'),

  clockIn: (body) => request('/time/clock-in', { method: 'POST', body: JSON.stringify(body || {}) }),
  clockOut: (note) => request('/time/clock-out', { method: 'POST', body: JSON.stringify({ note }) }),
  setStatus: (status) => request('/time/set-status', { method: 'POST', body: JSON.stringify({ status }) }),
  addNote: (note) => request('/time/note', { method: 'POST', body: JSON.stringify({ note }) }),
  pause: (note) => request('/time/pause', { method: 'POST', body: JSON.stringify({ note }) }),
  resume: () => request('/time/resume', { method: 'POST' }),
  break: (note) => request('/time/break', { method: 'POST', body: JSON.stringify({ note }) }),
  clockStatus: () => request('/time/status'),
  timeEntries: (userId) => request(`/time/entries${userId ? `?userId=${userId}` : ''}`),
  hoursSummary: (userId) => request(`/time/summary${userId ? `?userId=${userId}` : ''}`),

  dashboardStats: () => request('/dashboard/stats'),
  productivity: (userId) => request(`/dashboard/productivity${userId ? `?userId=${userId}` : ''}`),
  notifications: () => request('/dashboard/notifications'),
  screenshots: (userId, params = {}) => {
    const qs = new URLSearchParams();
    if (userId) qs.set('userId', userId);
    if (params.dateFrom) qs.set('dateFrom', params.dateFrom);
    if (params.dateTo) qs.set('dateTo', params.dateTo);
    if (params.page) qs.set('page', String(params.page));
    if (params.pageSize) qs.set('pageSize', String(params.pageSize));
    const q = qs.toString();
    return request(`/dashboard/screenshots${q ? `?${q}` : ''}`);
  },

  monitoringSettings: (userId) => request(`/monitoring/settings${userId ? `?userId=${userId}` : ''}`),
  allSettings: () => request('/monitoring/settings/all'),
  updateSettings: (data) => request('/monitoring/settings', { method: 'PUT', body: JSON.stringify(data) }),
  liveActivity: (userId, params = {}) => {
    const qs = new URLSearchParams();
    if (userId) qs.set('userId', userId);
    if (params.date) qs.set('date', params.date);
    const q = qs.toString();
    return request(`/monitoring/activity/live${q ? `?${q}` : ''}`);
  },
  usageReport: (userId, params = {}) => {
    const qs = new URLSearchParams();
    if (userId) qs.set('userId', userId);
    if (params.date) qs.set('date', params.date);
    if (params.appLimit) qs.set('appLimit', params.appLimit);
    const q = qs.toString();
    return request(`/monitoring/usage/report${q ? `?${q}` : ''}`);
  },
  screenshotUrl: (id) => `${API}/monitoring/screenshots/${id}?token=${getToken()}`,

  projects: (userId) => request(userId ? `/projects?userId=${encodeURIComponent(userId)}` : '/projects'),
  allProjects: () => request('/projects/all'),
  createProject: (body) => request('/projects', { method: 'POST', body: JSON.stringify(body) }),
  createTask: (projectId, body) => request(`/projects/${projectId}/tasks`, { method: 'POST', body: JSON.stringify(body) }),
  assignProject: (projectId, userId) => request(`/projects/${projectId}/assign`, { method: 'POST', body: JSON.stringify({ userId }) }),
  acceptTask: (taskId) => request(`/projects/tasks/${taskId}/accept`, { method: 'POST' }),
  createSubItem: (taskId, body) => request(`/projects/tasks/${taskId}/sub-items`, { method: 'POST', body: JSON.stringify(body) }),
  updateSubItemStage: (subItemId, stage) => request(`/projects/sub-items/${subItemId}/stage`, { method: 'PUT', body: JSON.stringify({ stage }) }),
  addSubItemNote: (subItemId, body) => request(`/projects/sub-items/${subItemId}/notes`, { method: 'POST', body: JSON.stringify({ body }) }),
  projectProgress: (userId) => request(`/projects/progress?userId=${userId}`),
  taskCompletions: () => request('/projects/completions/recent'),
  taskActivities: (taskId) => request(`/projects/tasks/${taskId}/activities`),
  deleteTask: (taskId) => request(`/projects/tasks/${taskId}`, { method: 'DELETE' }),
  employees: () => request('/team/employees'),
  departments: () => request('/team/departments'),
  updateEmployee: (id, body) => request(`/team/employees/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  payrollSummary: (userId) => request(`/payroll/summary${userId ? `?userId=${userId}` : ''}`),
  payrollPeriods: () => request('/payroll/periods'),

  timesheet: (userId, params = {}) => {
    const qs = new URLSearchParams();
    if (userId) qs.set('userId', userId);
    if (params.weekStart) qs.set('weekStart', params.weekStart);
    const q = qs.toString();
    return request(`/reports/timesheet${q ? `?${q}` : ''}`);
  },
  payrollWeekly: (userId, weekStart) => {
    const qs = new URLSearchParams();
    if (userId) qs.set('userId', userId);
    if (weekStart) qs.set('weekStart', weekStart);
    const q = qs.toString();
    return request(`/reports/payroll-weekly${q ? `?${q}` : ''}`);
  },
  attendanceReport: (userId, params = {}) => {
    const qs = new URLSearchParams();
    if (userId) qs.set('userId', userId);
    if (params.period) qs.set('period', params.period);
    if (params.date) qs.set('date', params.date);
    const q = qs.toString();
    return request(`/reports/attendance${q ? `?${q}` : ''}`);
  },
  attendanceSummary: (userId, params = {}) => {
    const qs = new URLSearchParams();
    if (userId) qs.set('userId', userId);
    if (params.period) qs.set('period', params.period);
    if (params.date) qs.set('date', params.date);
    if (params.weekStart) qs.set('weekStart', params.weekStart);
    const q = qs.toString();
    return request(`/reports/attendance-summary${q ? `?${q}` : ''}`);
  },

  adjustments: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
    return request(`/adjustments${qs ? `?${qs}` : ''}`);
  },
  requestAdjustment: (body) => request('/adjustments', { method: 'POST', body: JSON.stringify(body) }),
  adminAdjustment: (body) => request('/adjustments/admin', { method: 'POST', body: JSON.stringify(body) }),
  approveAdjustment: (id, reviewNote) => request(`/adjustments/${id}/approve`, { method: 'PUT', body: JSON.stringify({ reviewNote }) }),
  rejectAdjustment: (id, reviewNote) => request(`/adjustments/${id}/reject`, { method: 'PUT', body: JSON.stringify({ reviewNote }) }),

  lcpDashboard: () => request('/lcp/dashboard'),
  lcpClients: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.overdue) qs.set('overdue', 'true');
    if (params.search) qs.set('search', params.search);
    const q = qs.toString();
    return request(`/lcp/clients${q ? `?${q}` : ''}`);
  },
  lcpClient: (id) => request(`/lcp/clients/${id}`),
  createLcpClient: (body) => request('/lcp/clients', { method: 'POST', body: JSON.stringify(body) }),
  updateLcpClient: (id, body) => request(`/lcp/clients/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  updateLcpStep: (clientId, stepType, body) =>
    request(`/lcp/clients/${clientId}/steps/${stepType}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteLcpClient: (id) => request(`/lcp/clients/${id}`, { method: 'DELETE' }),

  lcpFinancialsDashboard: () => request('/lcp/financials/dashboard'),
  lcpSubscriptions: () => request('/lcp/financials/subscriptions'),
  createLcpSubscription: (body) => request('/lcp/financials/subscriptions', { method: 'POST', body: JSON.stringify(body) }),
  updateLcpSubscription: (id, body) => request(`/lcp/financials/subscriptions/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  lcpAffiliates: () => request('/lcp/financials/affiliates'),
  createLcpAffiliate: (body) => request('/lcp/financials/affiliates', { method: 'POST', body: JSON.stringify(body) }),
  updateLcpAffiliate: (id, body) => request(`/lcp/financials/affiliates/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  lcpCommissions: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
    return request(`/lcp/financials/commissions${qs ? `?${qs}` : ''}`);
  },
  createLcpCommission: (body) => request('/lcp/financials/commissions', { method: 'POST', body: JSON.stringify(body) }),
  generateLcpCommissions: (body) => request('/lcp/financials/commissions/generate', { method: 'POST', body: JSON.stringify(body || {}) }),
  updateLcpCommission: (id, body) => request(`/lcp/financials/commissions/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  lcpMonthlyReport: (month) => request(`/lcp/financials/report/monthly${month ? `?month=${month}` : ''}`),

  lcpSupportDashboard: () => request('/lcp/support/dashboard'),
  lcpTickets: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
    return request(`/lcp/support/tickets${qs ? `?${qs}` : ''}`);
  },
  createLcpTicket: (body) => request('/lcp/support/tickets', { method: 'POST', body: JSON.stringify(body) }),
  updateLcpTicket: (id, body) => request(`/lcp/support/tickets/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  lcpKbArticles: (category) => request(`/lcp/support/kb${category ? `?category=${category}` : ''}`),
  lcpKbStatus: () => request('/lcp/support/kb/status'),
  createLcpKbArticle: (body) => request('/lcp/support/kb', { method: 'POST', body: JSON.stringify(body) }),
  importLcpKbNotion: (body) => request('/lcp/support/kb/import-notion', { method: 'POST', body: JSON.stringify(body) }),
  syncLcpKbArticle: (id) => request(`/lcp/support/kb/${id}/sync-notion`, { method: 'POST' }),
  deleteLcpKbArticle: (id) => request(`/lcp/support/kb/${id}`, { method: 'DELETE' }),
  updateLcpKbArticle: (id, body) => request(`/lcp/support/kb/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  syncLcpKb: () => request('/lcp/support/kb/sync', { method: 'POST' }),
  lcpSupportAiConfig: () => request('/lcp/support/ai-config'),
  generateLcpTicketAiDraft: (id) => request(`/lcp/support/tickets/${id}/ai-draft`, { method: 'POST' }),
  approveLcpTicketAiDraft: (id, body) => request(`/lcp/support/tickets/${id}/ai-draft/approve`, { method: 'POST', body: JSON.stringify(body || {}) }),
  rejectLcpTicketAiDraft: (id) => request(`/lcp/support/tickets/${id}/ai-draft/reject`, { method: 'POST' }),
  sendLcpTicketAiReply: (id, body) => request(`/lcp/support/tickets/${id}/ai-reply/send`, { method: 'POST', body: JSON.stringify(body || {}) }),
  lcpIntegrationStatus: () => request('/lcp/integrations/status'),
  lcpIntegrationPlaybook: () => request('/lcp/integrations/playbook'),
  lcpIntegrationAudit: (provider) => request(`/lcp/integrations/audit${provider ? `?provider=${provider}` : ''}`),
  connectLcpStripe: () => request('/lcp/integrations/stripe/connect'),
  disconnectLcpStripe: () => request('/lcp/integrations/stripe/disconnect', { method: 'POST' }),
  syncLcpStripe: () => request('/lcp/integrations/stripe/sync', { method: 'POST' }),
  refreshLcpStripe: () => request('/lcp/integrations/stripe/refresh', { method: 'POST' }),
  connectLcpGhl: () => request('/lcp/integrations/ghl/connect'),
  disconnectLcpGhl: () => request('/lcp/integrations/ghl/disconnect', { method: 'POST' }),
  syncLcpGhl: () => request('/lcp/integrations/ghl/sync', { method: 'POST' }),
  refreshLcpGhl: () => request('/lcp/integrations/ghl/refresh', { method: 'POST' }),
  testLcpGhlWebhook: (body) => request('/lcp/integrations/test/ghl', { method: 'POST', body: JSON.stringify(body) }),
  lcpGhlIntegration: () => request('/lcp/integrations/status'),
};

export { getToken };

async function downloadPdf(path, filename) {
  const token = getToken();
  const res = await fetch(`${API}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Download failed');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadWeeklyPayslipPdf(userId, weekStart) {
  const qs = new URLSearchParams();
  if (userId) qs.set('userId', userId);
  if (weekStart) qs.set('weekStart', weekStart);
  const q = qs.toString();
  return downloadPdf(`/reports/payslip-pdf${q ? `?${q}` : ''}`, 'weekly-payslip.pdf');
}

export function downloadLcpMonthlyPdf(month) {
  const qs = month ? `?month=${month}` : '';
  return downloadPdf(`/lcp/financials/report/monthly.pdf${qs}`, `lcp-monthly-${month || 'current'}.pdf`);
}

function downloadCsv(filename, rows) {
  const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function downloadTimesheetCsv() {
  const data = await api.timesheet();
  const rows = [
    ['Date', 'Clock In', 'Clock Out', 'Project', 'Task', 'Status'],
    ...data.entries.map((e) => [
      formatCentralDate(e.clockIn),
      formatCentralTime(e.clockIn),
      e.clockOut ? formatCentralTime(e.clockOut) : 'Active',
      e.project?.name || '',
      e.task?.title || '',
      e.status,
    ]),
  ];
  downloadCsv(`timesheet-${data.user.name.replace(/\s/g, '-')}.csv`, rows);
}
