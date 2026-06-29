import { Navigate } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { getDefaultTabPath } from '../../config/workspaces';

export default function WorkspaceIndex({ workspaceId }) {
  const { user } = useAuth();
  return <Navigate to={getDefaultTabPath(workspaceId, user?.role || 'employee')} replace />;
}
