import { Outlet } from 'react-router-dom';
import { getWorkspace } from '../../config/workspaces';
import WorkspaceCorporateHeader from './WorkspaceCorporateHeader';
import WorkspaceSubNav from './WorkspaceSubNav';

export default function ModuleLayout({ workspaceId, toolbar }) {
  const workspace = getWorkspace(workspaceId);

  return (
    <div className={`workspace-module workspace-${workspace?.accent || 'slate'} min-h-full -m-4 sm:-m-6 lg:-m-8`}>
      <WorkspaceCorporateHeader workspaceId={workspaceId} />
      <WorkspaceSubNav workspaceId={workspaceId} />
      {toolbar}
      <div className="workspace-content px-4 sm:px-6 lg:px-8 py-6 max-w-7xl mx-auto">
        <Outlet />
      </div>
    </div>
  );
}
