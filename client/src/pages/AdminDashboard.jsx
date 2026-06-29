import { useState, useEffect } from 'react';
import { api } from '../lib/api';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';
import { PageShell, PageStats, PageContent } from '../components/PageShell';
import { formatCentralTime } from '../lib/datetime';

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [settings, setSettings] = useState(null);

  useEffect(() => {
    Promise.all([api.dashboardStats(), api.allSettings()])
      .then(([s, sett]) => { setStats(s); setSettings(sett.global); })
      .catch(console.error);
  }, []);

  return (
    <PageShell>
      <PageStats>
        <StatCard label="Hours Today" value={`${stats?.totalHoursToday ?? 0}h`} accent="blue" />
        <StatCard label="Active Employees" value={stats?.activeEmployees ?? 0} sub={`of ${stats?.totalEmployees ?? 0} total`} accent="green" />
        <StatCard label="Attendance Rate" value={`${stats?.attendanceRate ?? 0}%`} accent="amber" />
        <StatCard label="Productivity Score" value={`${stats?.productivityScore ?? 0}%`} accent="purple" />
      </PageStats>

      <PageContent>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-5 w-full">
        <div className="card p-6">
          <h3 className="font-medium mb-4">Currently Online</h3>
          {!stats?.clockedIn?.length ? (
            <p className="text-slate-400 text-sm">No employees currently working</p>
          ) : (
            <div className="space-y-3">
              {stats.clockedIn.map((e) => (
                <div key={e.id} className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-700 last:border-0">
                  <div>
                    <span className="font-medium text-sm">{e.user?.name}</span>
                    <p className="text-xs text-slate-400">Since {formatCentralTime(e.clockIn)}</p>
                  </div>
                  <StatusBadge status={e.displayStatus || e.entryStatus || e.status || 'working'} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card p-6">
          <h3 className="font-medium mb-4">Agent Status</h3>
          <p className="text-xs text-slate-500 mb-4">Admin-only — employees do not see this panel</p>
          <div className="space-y-3 text-sm">
            <Row label="Monitoring" value={stats?.activeEmployees ? `${stats.activeEmployees} active sessions` : 'No active sessions'} />
            <Row label="Screenshots" value="Server-only (never saved on employee devices)" />
            <Row label="Screenshot Interval" value={`Every ${settings?.screenshotIntervalMin ?? 60} min`} />
            <Row label="Activity Tracking" value={`Every ${settings?.activityIntervalMin ?? 10} min`} />
            <Row label="Idle Detection" value={`${settings?.idleThresholdMin ?? 5} min threshold`} />
            <Row label="Screenshots Today" value={stats?.screenshotsToday ?? 0} />
          </div>
        </div>
      </div>

      <PageStats cols={3}>
        <StatCard label="Online Workforce" value={stats?.onlineWorkforce ?? 0} accent="green" />
        <StatCard label="Screenshots Today" value={stats?.screenshotsToday ?? 0} accent="blue" />
        <StatCard label="Payroll Period" value="June 2026" sub="Open" accent="purple" />
      </PageStats>
      </PageContent>
    </PageShell>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-700 last:border-0">
      <span className="text-slate-500">{label}</span>
      <span className="text-slate-900 dark:text-white font-medium">{value}</span>
    </div>
  );
}

export function ManagerDashboard() {
  const [stats, setStats] = useState(null);
  useEffect(() => { api.dashboardStats().then(setStats).catch(console.error); }, []);

  return (
    <PageShell>
      <PageStats>
        <StatCard label="Active Team Members" value={stats?.activeEmployees ?? 0} accent="green" />
        <StatCard label="Hours Today" value={`${stats?.totalHoursToday ?? 0}h`} accent="blue" />
        <StatCard label="Attendance Rate" value={`${stats?.attendanceRate ?? 0}%`} accent="amber" />
        <StatCard label="Productivity" value={`${stats?.productivityScore ?? 0}%`} accent="purple" />
      </PageStats>
      <PageContent>
      <div className="card p-6 w-full">
        <h3 className="font-medium mb-4">Team Currently Working</h3>
        {stats?.clockedIn?.length ? stats.clockedIn.map((e) => (
          <div key={e.id} className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-700 last:border-0">
            <span>{e.user?.name}</span>
            <StatusBadge status={e.displayStatus || e.entryStatus || e.status || 'working'} />
          </div>
        )) : <p className="text-slate-400 text-sm">No team members online</p>}
      </div>
      </PageContent>
    </PageShell>
  );
}
