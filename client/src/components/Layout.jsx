import { Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { useTheme } from '../lib/theme';
import { getNavForRole } from '../config/navigation';
import SidebarNav from './SidebarNav';

export default function Layout() {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const location = useLocation();
  const navGroups = getNavForRole(user?.role || 'employee');

  return (
    <div className="min-h-screen flex overflow-x-hidden">
      <aside className="app-sidebar w-[17rem] shrink-0 flex flex-col">
        <div className="app-sidebar-brand">
          <div className="app-sidebar-logo">L</div>
          <div className="min-w-0">
            <h1 className="app-sidebar-title">LUNS</h1>
            <p className="app-sidebar-tagline">Workforce Platform</p>
          </div>
        </div>
        <div className="app-sidebar-accent" />

        <SidebarNav groups={navGroups} pathname={location.pathname} />

        <div className="app-sidebar-footer">
          <div className="flex items-center gap-3 mb-3">
            <div className="app-sidebar-avatar">{user?.name?.[0]}</div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate text-white">{user?.name}</p>
              <p className="text-[10px] text-slate-400 capitalize tracking-wide">{user?.role}</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={toggle} className="app-sidebar-btn flex-1">
              {theme === 'light' ? 'Dark' : 'Light'}
            </button>
            <button type="button" onClick={logout} className="app-sidebar-btn flex-1 text-red-300 hover:text-red-200">
              Sign out
            </button>
          </div>
        </div>
      </aside>

      <main className="flex-1 overflow-x-hidden overflow-y-auto p-6 lg:p-8 w-full min-w-0 max-w-full bg-slate-50 dark:bg-slate-950">
        <div className="w-full max-w-none">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
