import { NavLink } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { getTrackingTabsForRole } from '../../config/tracking';

export default function TrackingTabs() {
  const { user } = useAuth();
  const tabs = getTrackingTabsForRole(user?.role || 'employee');

  return (
    <nav className="tracking-tabs border-b border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex gap-1 overflow-x-auto">
        {tabs.map((tab) => (
          <NavLink
            key={tab.id}
            to={tab.path}
            className={({ isActive }) => `tracking-tab ${isActive ? 'tracking-tab-active' : ''}`}
          >
            {tab.label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
