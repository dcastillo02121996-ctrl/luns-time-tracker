import { NavLink } from 'react-router-dom';

export default function SidebarNav({ groups, pathname }) {
  return (
    <nav className="flex-1 px-3 py-4 overflow-y-auto">
      {groups.map((group) => {
        const active = group.isActive(pathname);
        return (
          <div
            key={group.id}
            className={`nav-group nav-group-${group.accent} ${active ? 'has-active open' : ''}`}
          >
            <NavLink to={group.to} className={`nav-group-single ${active ? 'active' : ''}`}>
              <span className="nav-group-title">{group.label}</span>
              <span className="nav-group-arrow" aria-hidden="true">›</span>
            </NavLink>
          </div>
        );
      })}
    </nav>
  );
}
