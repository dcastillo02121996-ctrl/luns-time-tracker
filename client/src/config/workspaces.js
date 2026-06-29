/** All LUNS workspaces — sidebar shows main links only; sub-nav lives at the top (GHL style). */

const ALL_ROLES = ['employee', 'manager', 'admin'];
const MGR_ADMIN = ['manager', 'admin'];
const LUNS = 'LUNS';

export const WORKSPACES = [
  {
    id: 'main',
    label: 'Main',
    to: '/main',
    accent: 'slate',
    roles: ALL_ROLES,
    isActive: (p) => p === '/' || p === '/main' || p.startsWith('/main/'),
    header: {
      mark: 'L',
      division: LUNS,
      title: 'Workforce Hub',
      goal: 'Dashboard overview, work sessions, and your account',
      badge: 'Workforce Platform',
    },
    tabs: [
      { to: '/main', label: 'Dashboard', end: true, roles: ALL_ROLES },
      { to: '/main/profile', label: 'My Profile', roles: ALL_ROLES },
    ],
  },
  {
    id: 'tracking',
    label: 'Tracking',
    to: '/tracking',
    accent: 'blue',
    roles: ALL_ROLES,
    isActive: (p) => p === '/tracking' || p.startsWith('/tracking/'),
    header: {
      mark: 'TRK',
      division: LUNS,
      title: 'Workforce Tracking',
      goal: 'Screenshots, live activity, app usage, and monitoring settings',
      badge: 'Activity Monitoring',
    },
    tabs: [
      { to: '/tracking/my-activity', label: 'My Activity', roles: ['employee'] },
      { to: '/tracking/live-activity', label: 'Live Activity', roles: MGR_ADMIN },
      { to: '/tracking/screenshots', label: 'Screenshots', roles: ['admin'] },
      { to: '/tracking/app-usage', label: 'App & Web Usage', roles: MGR_ADMIN },
      { to: '/tracking/monitoring', label: 'Monitoring Settings', roles: ['admin'] },
    ],
  },
  {
    id: 'payroll',
    label: 'Payroll',
    to: '/payroll',
    accent: 'amber',
    roles: ALL_ROLES,
    isActive: (p) => p === '/payroll' || p.startsWith('/payroll/'),
    header: {
      mark: 'PAY',
      division: LUNS,
      title: 'Payroll & Time',
      goal: 'Time records, adjustments, and payroll processing',
      badge: 'US Central Time',
    },
    tabs: [
      { to: '/payroll/time-records', label: 'Time Records', roles: ALL_ROLES },
      { to: '/payroll/adjustments', label: 'Time Adjustments', roles: ALL_ROLES },
      { to: '/payroll/my-payroll', label: 'My Payroll', roles: ['employee'] },
      { to: '/payroll/processing', label: 'Payroll Processing', roles: MGR_ADMIN },
    ],
  },
  {
    id: 'projects',
    label: 'Projects',
    to: '/projects',
    accent: 'periwinkle',
    roles: ALL_ROLES,
    isActive: (p) => p === '/projects' || p.startsWith('/projects/'),
    header: {
      mark: 'PRJ',
      division: LUNS,
      title: 'Projects & Tasks',
      goal: 'Assignments, task boards, and team progress tracking',
      badge: 'Task Management',
    },
    tabs: [
      { to: '/projects', label: 'Projects & Tasks', end: true, roles: ALL_ROLES },
      { to: '/projects/progress', label: 'Team Progress', roles: MGR_ADMIN },
    ],
  },
  {
    id: 'lcp',
    label: 'LCP Operations',
    to: '/lcp',
    accent: 'teal',
    roles: MGR_ADMIN,
    isActive: (p) => p === '/lcp' || p.startsWith('/lcp/'),
    header: {
      mark: 'LCP',
      division: LUNS,
      title: 'LCP Business Operations',
      goal: 'Build LCP as a standalone company — operations, financials, and support unified',
      badge: 'GHL + Stripe Ready',
      badgeExtra: 'Automated Intake',
    },
    tabs: [
      { to: '/lcp', label: 'Command Center', end: true, roles: MGR_ADMIN },
      { to: '/lcp/operations', label: 'Operations', roles: MGR_ADMIN },
      { to: '/lcp/financials', label: 'Financials', roles: MGR_ADMIN },
      { to: '/lcp/support', label: 'Support', roles: MGR_ADMIN },
      { to: '/lcp/integrations', label: 'Integrations', roles: MGR_ADMIN },
    ],
  },
  {
    id: 'administration',
    label: 'Administration',
    to: '/administration',
    accent: 'slate',
    roles: MGR_ADMIN,
    isActive: (p) => p === '/administration' || p.startsWith('/administration/'),
    header: {
      mark: 'ADM',
      division: LUNS,
      title: 'Administration',
      goal: 'Team management, analytics reports, and system controls',
      badge: 'Management',
    },
    tabs: [
      { to: '/administration/team', label: 'Team', roles: MGR_ADMIN },
      { to: '/administration/reports', label: 'Reports & Analytics', roles: MGR_ADMIN },
      { to: '/administration/controls', label: 'Admin Controls', roles: ['admin'] },
    ],
  },
];

export function getWorkspace(id) {
  return WORKSPACES.find((w) => w.id === id);
}

export function getSidebarNav(role) {
  return WORKSPACES.filter((w) => w.roles.includes(role));
}

export function getTabsForRole(workspaceId, role) {
  const ws = getWorkspace(workspaceId);
  if (!ws) return [];
  return ws.tabs.filter((t) => t.roles.includes(role));
}

export function getDefaultTabPath(workspaceId, role) {
  const tabs = getTabsForRole(workspaceId, role);
  return tabs[0]?.to || getWorkspace(workspaceId)?.to || '/main';
}

export function isTabActive(tab, pathname) {
  if (tab.to === '/lcp') {
    return pathname === '/lcp' || pathname === '/lcp/';
  }
  if (tab.to === '/projects' || tab.to === '/main') {
    return tab.end ? pathname === tab.to || pathname === `${tab.to}/` : pathname === tab.to || pathname.startsWith(`${tab.to}/`);
  }
  if (tab.end) {
    return pathname === tab.to;
  }
  return pathname === tab.to || pathname.startsWith(`${tab.to}/`);
}

export const featureCatalog = {
  employee: [
    'Start, pause, resume, and stop work sessions',
    'Real-time work timer',
    'Daily, weekly, and monthly hours summary',
    'Current activity status (Working, Idle, Break, Offline)',
    'View time records and attendance history',
    'Personal productivity insights',
    'View assigned projects and tasks',
    'Download weekly payroll PDF',
  ],
  timeTracking: [
    'Automatic time tracking while working',
    'Manual time entry with manager approval',
    'Idle time detection and notifications',
    'Automatic session recovery after internet interruptions',
    'Accurate timezone support',
    'Shift scheduling and tracking',
    'Break tracking and management',
    'Daily and weekly hour calculations',
  ],
  activity: [
    'Mouse activity tracking',
    'Keyboard activity tracking',
    'Active versus idle time reporting',
    'Application usage tracking',
    'Website usage tracking',
    'Productivity score calculations',
    'Work pattern analytics',
    'Activity percentage indicators',
  ],
  screenshots: [
    'Automatic screenshots at configurable intervals',
    'Optional random screenshot capture',
    'Screenshot review dashboard',
    'Secure screenshot storage (server-only)',
    'Screenshot filtering and search',
    'Screenshot retention settings',
    'Employee privacy controls based on permissions',
  ],
};
