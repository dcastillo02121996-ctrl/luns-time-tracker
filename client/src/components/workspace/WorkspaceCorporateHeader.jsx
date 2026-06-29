import { useAuth } from '../../lib/auth';
import { getWorkspace } from '../../config/workspaces';

function resolveTitle(workspace, user) {
  if (workspace.id === 'main') {
    if (user?.role === 'admin') return 'Admin Dashboard';
    if (user?.role === 'manager') return 'Manager Dashboard';
    return 'Employee Dashboard';
  }
  return workspace.header.title;
}

function resolveGoal(workspace, user) {
  if (workspace.id === 'main') {
    if (user?.role === 'admin') return 'Workforce overview and monitoring status';
    if (user?.role === 'manager') return 'Team overview and productivity';
    return 'Your work timer, hours summary, and status';
  }
  return workspace.header.goal;
}

export default function WorkspaceCorporateHeader({ workspaceId }) {
  const { user } = useAuth();
  const workspace = getWorkspace(workspaceId);
  const header = workspace?.header;
  if (!header) return null;

  const title = resolveTitle(workspace, user);
  const goal = resolveGoal(workspace, user);

  return (
    <header className="corp-header text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="corp-logo-mark flex items-center justify-center shrink-0">
            <span className="font-bold text-sm tracking-tight">{header.mark}</span>
          </div>
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-[0.2em] text-teal-300/90 font-semibold">
              {header.division}
            </p>
            <h1 className="text-xl font-semibold tracking-tight text-white truncate">{title}</h1>
            <p className="text-xs text-slate-300 mt-0.5 max-w-lg leading-relaxed">{goal}</p>
          </div>
        </div>
        {(header.badge || header.badgeExtra) && (
          <div className="flex items-center gap-3 text-xs shrink-0">
            {header.badge && <span className="corp-phase-badge">{header.badge}</span>}
            {header.badgeExtra && (
              <>
                <span className="hidden sm:inline text-slate-400">|</span>
                <span className="text-slate-300 hidden sm:inline">{header.badgeExtra}</span>
              </>
            )}
          </div>
        )}
      </div>
      <div className={`corp-header-accent corp-accent-${workspace.accent} h-1`} />
    </header>
  );
}
