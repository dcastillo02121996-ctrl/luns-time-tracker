import { Navigate } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { getDefaultTabPath } from '../../config/workspaces';

export default function TrackingIndex() {
  const { user } = useAuth();
  return <Navigate to={getDefaultTabPath('tracking', user?.role || 'employee')} replace />;
}
