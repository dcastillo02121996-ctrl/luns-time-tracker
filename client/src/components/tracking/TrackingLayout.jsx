import ModuleLayout from '../workspace/ModuleLayout';
import { TrackingProvider } from './TrackingContext';
import { useAuth } from '../../lib/auth';

export default function TrackingLayout() {
  const { user } = useAuth();

  return (
    <TrackingProvider user={user}>
      <ModuleLayout workspaceId="tracking" />
    </TrackingProvider>
  );
}
