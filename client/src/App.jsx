import { Routes, Route, Navigate } from 'react-router-dom';

import { useAuth } from './lib/auth';

import Layout from './components/Layout';

import Login from './pages/Login';

import EmployeeDashboard from './pages/EmployeeDashboard';

import AdminDashboard, { ManagerDashboard } from './pages/AdminDashboard';

import LiveActivity from './pages/LiveActivity';

import ApplicationUsage from './pages/ApplicationUsage';

import MonitoringSettings from './pages/MonitoringSettings';

import TrackingLayout from './components/tracking/TrackingLayout';

import TrackingIndex from './pages/tracking/TrackingIndex';

import ModuleLayout from './components/workspace/ModuleLayout';

import WorkspaceIndex from './pages/workspace/WorkspaceIndex';

import Attendance from './pages/Attendance';

import LcpHub from './pages/lcp/LcpHub';

import LcpOperations from './pages/lcp/LcpOperations';

import LcpClientDetail from './pages/lcp/LcpClientDetail';

import LcpFinancials from './pages/lcp/LcpFinancials';

import LcpSupport from './pages/lcp/LcpSupport';

import LcpIntegrations from './pages/lcp/LcpIntegrations';

import Projects from './pages/Projects';

import ProjectProgress from './pages/ProjectProgress';

import MyActivity from './pages/MyActivity';

import Screenshots from './pages/Screenshots';

import TimeAdjustments from './pages/TimeAdjustments';

import Reports, { TeamPage, PayrollPage, PayrollStatements, ProfilePage, AdminControls } from './pages/Reports';

import ForgotPassword from './pages/ForgotPassword';

import ResetPassword from './pages/ResetPassword';

import Register from './pages/Register';



function ProtectedRoute({ children, roles }) {

  const { user, loading } = useAuth();

  if (loading) return <LoadingScreen />;

  if (!user) return <Navigate to="/login" />;

  if (roles && !roles.includes(user.role)) return <Navigate to="/main" />;

  return children;

}



function LoadingScreen() {

  return (

    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-900">

      <p className="text-slate-500">Loading...</p>

    </div>

  );

}



function RoleDashboard() {

  const { user } = useAuth();

  if (user?.role === 'admin') return <AdminDashboard />;

  if (user?.role === 'manager') return <ManagerDashboard />;

  return <EmployeeDashboard />;

}



export default function App() {

  const { user, loading } = useAuth();

  if (loading) return <LoadingScreen />;



  return (

    <Routes>

      <Route path="/login" element={user ? <Navigate to="/main" /> : <Login />} />

      <Route path="/forgot-password" element={user ? <Navigate to="/main" /> : <ForgotPassword />} />

      <Route path="/reset-password" element={user ? <Navigate to="/main" /> : <ResetPassword />} />

      <Route path="/register" element={user ? <Navigate to="/main" /> : <Register />} />

      <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>

        <Route index element={<Navigate to="/main" replace />} />



        {/* Main */}

        <Route path="main" element={<ModuleLayout workspaceId="main" />}>

          <Route index element={<RoleDashboard />} />

          <Route path="profile" element={<ProfilePage />} />

        </Route>



        {/* Tracking */}

        <Route path="tracking" element={<ProtectedRoute roles={['employee', 'manager', 'admin']}><TrackingLayout /></ProtectedRoute>}>

          <Route index element={<TrackingIndex />} />

          <Route path="my-activity" element={<ProtectedRoute roles={['employee']}><MyActivity /></ProtectedRoute>} />

          <Route path="live-activity" element={<ProtectedRoute roles={['manager', 'admin']}><LiveActivity /></ProtectedRoute>} />

          <Route path="screenshots" element={<ProtectedRoute roles={['admin']}><Screenshots /></ProtectedRoute>} />

          <Route path="app-usage" element={<ProtectedRoute roles={['manager', 'admin']}><ApplicationUsage /></ProtectedRoute>} />

          <Route path="monitoring" element={<ProtectedRoute roles={['admin']}><MonitoringSettings /></ProtectedRoute>} />

        </Route>



        {/* Payroll */}

        <Route path="payroll" element={<ModuleLayout workspaceId="payroll" />}>

          <Route index element={<WorkspaceIndex workspaceId="payroll" />} />

          <Route path="time-records" element={<Attendance />} />

          <Route path="adjustments" element={<TimeAdjustments />} />

          <Route path="my-payroll" element={<ProtectedRoute roles={['employee']}><PayrollStatements /></ProtectedRoute>} />

          <Route path="processing" element={<ProtectedRoute roles={['manager', 'admin']}><PayrollPage /></ProtectedRoute>} />

        </Route>



        {/* Projects */}

        <Route path="projects" element={<ModuleLayout workspaceId="projects" />}>

          <Route index element={<Projects />} />

          <Route path="progress" element={<ProtectedRoute roles={['manager', 'admin']}><ProjectProgress /></ProtectedRoute>} />

        </Route>



        {/* LCP */}

        <Route path="lcp" element={<ProtectedRoute roles={['manager', 'admin']}><ModuleLayout workspaceId="lcp" /></ProtectedRoute>}>

          <Route index element={<LcpHub />} />

          <Route path="operations" element={<LcpOperations />} />

          <Route path="operations/:clientId" element={<LcpClientDetail />} />

          <Route path="financials" element={<LcpFinancials />} />

          <Route path="support" element={<LcpSupport />} />

          <Route path="integrations" element={<LcpIntegrations />} />

        </Route>



        {/* Administration */}

        <Route path="administration" element={<ProtectedRoute roles={['manager', 'admin']}><ModuleLayout workspaceId="administration" /></ProtectedRoute>}>

          <Route index element={<WorkspaceIndex workspaceId="administration" />} />

          <Route path="team" element={<TeamPage />} />

          <Route path="reports" element={<Reports />} />

          <Route path="controls" element={<ProtectedRoute roles={['admin']}><AdminControls /></ProtectedRoute>} />

        </Route>



        {/* Legacy redirects */}

        <Route path="profile" element={<Navigate to="/main/profile" replace />} />

        <Route path="attendance" element={<Navigate to="/payroll/time-records" replace />} />

        <Route path="timesheets" element={<Navigate to="/payroll/time-records" replace />} />

        <Route path="adjustments" element={<Navigate to="/payroll/adjustments" replace />} />

        <Route path="payroll-statements" element={<Navigate to="/payroll/my-payroll" replace />} />

        <Route path="project-progress" element={<Navigate to="/projects/progress" replace />} />

        <Route path="my-activity" element={<Navigate to="/tracking/my-activity" replace />} />

        <Route path="activity" element={<Navigate to="/tracking/live-activity" replace />} />

        <Route path="app-usage" element={<Navigate to="/tracking/app-usage" replace />} />

        <Route path="screenshots" element={<Navigate to="/tracking/screenshots" replace />} />

        <Route path="monitoring" element={<Navigate to="/tracking/monitoring" replace />} />

        <Route path="team" element={<Navigate to="/administration/team" replace />} />

        <Route path="reports" element={<Navigate to="/administration/reports" replace />} />

        <Route path="admin" element={<Navigate to="/administration/controls" replace />} />

      </Route>

    </Routes>

  );

}

