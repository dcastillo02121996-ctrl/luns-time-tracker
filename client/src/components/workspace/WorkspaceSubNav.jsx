import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { getTabsForRole, getWorkspace, isTabActive } from '../../config/workspaces';

export default function WorkspaceSubNav({ workspaceId }) {
  const { user } = useAuth();
  const location = useLocation();
  const workspace = getWorkspace(workspaceId);
  const tabs = getTabsForRole(workspaceId, user?.role || 'employee');
  const pathname = location.pathname;

  return (
    <nav className="ghl-subnav" aria-label={`${workspace?.label || ''} navigation`}>
      <div className="ghl-subnav-inner ghl-subnav-inner-tabs-only">
        <div className="ghl-subnav-tabs" role="tablist">
          {tabs.map((tab) => {
            const active = isTabActive(tab, pathname);
            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                end={tab.end}
                className={`ghl-subnav-tab ${active ? 'ghl-subnav-tab-active' : ''}`}
                role="tab"
                aria-selected={active}
              >
                {tab.label}
                {tab.soon && <span className="ghl-subnav-soon">Soon</span>}
              </NavLink>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
