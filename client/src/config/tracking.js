/** Top tabs inside the Tracking workspace (role-filtered). */
export const TRACKING_TABS = [
  { id: 'my-activity', path: '/tracking/my-activity', label: 'My Activity', roles: ['employee'] },
  { id: 'live-activity', path: '/tracking/live-activity', label: 'Live Activity', roles: ['manager', 'admin'] },
  { id: 'screenshots', path: '/tracking/screenshots', label: 'Screenshots', roles: ['admin'] },
  { id: 'app-usage', path: '/tracking/app-usage', label: 'App & Web Usage', roles: ['manager', 'admin'] },
  { id: 'monitoring', path: '/tracking/monitoring', label: 'Monitoring Settings', roles: ['admin'] },
];

export const TRACKING_BRAND = {
  name: 'Workforce Tracking',
  division: 'LUNS',
  goal: 'Screenshots, live activity, app usage, and monitoring — unified in one workspace',
};

export function getTrackingTabsForRole(role) {
  return TRACKING_TABS.filter((t) => t.roles.includes(role));
}

export function getDefaultTrackingPath(role) {
  return getTrackingTabsForRole(role)[0]?.path || '/';
}

export function isTrackingRoute(pathname) {
  return pathname === '/tracking' || pathname.startsWith('/tracking/');
}
