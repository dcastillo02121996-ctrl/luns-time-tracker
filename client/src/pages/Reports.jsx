import { useState, useEffect } from 'react';
import { useAuth } from '../lib/auth';
import { usePersistedEmployee } from '../lib/usePersistedEmployee';
import { api } from '../lib/api';
import PageHeader from '../components/PageHeader';
import DataTable from '../components/DataTable';
import PaginatedTable from '../components/PaginatedTable';
import { usePageSize } from '../lib/usePageSize';
import { useClientPagination, useResetPage } from '../hooks/useClientPagination';
import StatCard from '../components/StatCard';
import { featureCatalog } from '../config/navigation';
import { PageShell, PageStats, PageToolbar, PageContent } from '../components/PageShell';
import { formatCentralDate } from '../lib/datetime';
import AdminUserManagement from '../components/admin/AdminUserManagement';

export default function Reports() {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    api.dashboardStats().then(setStats).catch(console.error);
  }, []);

  return (
    <PageShell>
      <PageHeader title="Reports & Analytics" subtitle="Workforce productivity and utilization reports" />
      <PageStats>
        <StatCard label="Daily Hours" value={`${stats?.totalHoursToday ?? 0}h`} accent="blue" />
        <StatCard label="Active Staff" value={stats?.activeEmployees ?? 0} accent="green" />
        <StatCard label="Attendance" value={`${stats?.attendanceRate ?? 0}%`} accent="amber" />
        <StatCard label="Productivity" value={`${stats?.productivityScore ?? 0}%`} accent="purple" />
      </PageStats>
      <PageContent>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 w-full">
        <FeatureCard title="Available Reports" items={[
          'Daily productivity reports',
          'Weekly workforce reports',
          'Monthly performance summaries',
          'Attendance reports',
          'Activity reports',
          'Time utilization reports',
          'Payroll reports',
          'Team productivity comparisons',
        ]} />
        <FeatureCard title="Export Options" items={[
          'Export timesheets to CSV',
          'Export payroll reports',
          'Generate employee work summaries',
          'Generate attendance reports',
          'Print-ready payroll statements',
          'Weekly payroll summaries',
          'Monthly workforce reports',
        ]} />
      </div>
      </PageContent>
    </PageShell>
  );
}

function FeatureCard({ title, items }) {
  return (
    <div className="card p-6">
      <h3 className="font-medium mb-4">{title}</h3>
      <ul className="space-y-2">
        {items.map((item) => (
          <li key={item} className="text-sm text-slate-600 dark:text-slate-400 flex items-start gap-2">
            <span className="text-blue-500 mt-0.5">✓</span>{item}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TeamPage() {
  const { user } = useAuth();
  const canEdit = ['admin', 'manager'].includes(user?.role);
  const [employees, setEmployees] = useState([]);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ jobTitle: '', department: '' });
  const [downloading, setDownloading] = useState(null);
  const [saving, setSaving] = useState(false);
  const [resetUser, setResetUser] = useState(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = usePageSize();

  const load = () => {
    api.employees().then(setEmployees).catch(console.error);
  };
  useEffect(() => { if (canEdit) load(); }, [canEdit]);

  useResetPage(setPage, `${employees.length}|${pageSize}`);
  const { slice, total } = useClientPagination(employees, page, pageSize);

  const startEdit = (emp) => {
    setEditing(emp.id);
    setForm({
      jobTitle: emp.jobTitle || '',
      department: emp.department?.name || '',
    });
  };

  const saveEdit = async () => {
    setSaving(true);
    try {
      await api.updateEmployee(editing, {
        jobTitle: form.jobTitle,
        department: form.department,
      });
      setEditing(null);
      await load();
    } catch (e) {
      alert(e.message);
    } finally {
      setSaving(false);
    }
  };

  const downloadPayslip = async (empId) => {
    setDownloading(empId);
    try {
      const { downloadWeeklyPayslipPdf } = await import('../lib/api');
      await downloadWeeklyPayslipPdf(empId);
    } catch (e) {
      alert(e.message);
    } finally {
      setDownloading(null);
    }
  };

  const submitResetPassword = async (e) => {
    e.preventDefault();
    setResetBusy(true);
    try {
      const res = await api.adminResetPassword(resetUser.id, resetPassword);
      alert(res.message || 'Password updated');
      setResetUser(null);
      setResetPassword('');
    } catch (err) {
      alert(err.message);
    } finally {
      setResetBusy(false);
    }
  };

  const columns = [
    { key: 'name', label: 'Name', render: (r) => r.name },
    { key: 'jobTitle', label: 'Position', render: (r) => r.jobTitle || '—' },
    { key: 'email', label: 'Email', render: (r) => r.email },
    { key: 'dept', label: 'Department', render: (r) => r.department?.name || '—' },
    ...(canEdit ? [{
      key: 'actions',
      label: 'Actions',
      render: (r) => (
        <div className="flex gap-2">
          <button onClick={() => startEdit(r)} className="text-blue-600 text-sm hover:underline">Edit</button>
          {user?.role === 'admin' && (
            <>
              <button
                onClick={() => { setResetUser(r); setResetPassword(''); setEditing(null); }}
                className="text-amber-600 text-sm hover:underline"
              >
                Reset password
              </button>
              <button
                onClick={() => downloadPayslip(r.id)}
                disabled={downloading === r.id}
                className="text-emerald-600 text-sm hover:underline"
              >
                {downloading === r.id ? '…' : 'Payslip PDF'}
              </button>
            </>
          )}
        </div>
      ),
    }] : []),
  ];

  return (
    <PageShell>
      <PageHeader title="Team Management" subtitle="Edit employee position and department" />

      {resetUser && user?.role === 'admin' && (
        <form onSubmit={submitResetPassword} className="card p-6 mb-5 w-full max-w-lg space-y-3 border-l-4 border-l-amber-500">
          <h3 className="font-medium">Reset password — {resetUser.name}</h3>
          <div>
            <label className="text-xs text-slate-500">New password (8+ characters)</label>
            <input
              type="password"
              required
              minLength={8}
              value={resetPassword}
              onChange={(e) => setResetPassword(e.target.value)}
              className="w-full border rounded-lg px-3 py-2 text-sm mt-1 dark:bg-slate-800 dark:border-slate-600"
              autoComplete="new-password"
            />
          </div>
          <div className="flex gap-2">
            <button type="submit" disabled={resetBusy} className="btn-primary text-sm py-2 px-4">
              {resetBusy ? 'Updating…' : 'Update password'}
            </button>
            <button type="button" onClick={() => { setResetUser(null); setResetPassword(''); }} className="btn-secondary text-sm py-2 px-4">
              Cancel
            </button>
          </div>
        </form>
      )}

      {editing && canEdit && (
        <div className="card p-6 mb-5 w-full max-w-lg space-y-3">
          <h3 className="font-medium">Edit Employee</h3>
          <p className="text-sm text-slate-500">
            {employees.find((e) => e.id === editing)?.name}
          </p>
          <div>
            <label className="text-xs text-slate-500">Position (e.g. IT, VA, Developer)</label>
            <input value={form.jobTitle} onChange={(e) => setForm({ ...form, jobTitle: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600" />
          </div>
          <div>
            <label className="text-xs text-slate-500">Department</label>
            <input
              value={form.department}
              onChange={(e) => setForm({ ...form, department: e.target.value })}
              placeholder="e.g. Engineering, HR, Sales"
              className="w-full border rounded-lg px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600"
            />
          </div>
          <div className="flex gap-2">
            <button onClick={saveEdit} disabled={saving} className="btn-primary text-sm py-2 px-4">
              {saving ? 'Saving…' : 'Save'}
            </button>
            <button onClick={() => setEditing(null)} className="btn-secondary text-sm py-2 px-4">Cancel</button>
          </div>
        </div>
      )}

      <PageContent>
        <PaginatedTable
          columns={columns}
          rows={slice}
          total={total}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(n) => { setPageSize(n); setPage(1); }}
          emptyMessage="No employees found."
        />
      </PageContent>
    </PageShell>
  );
}

export function PayrollPage() {
  const [summary, setSummary] = useState(null);
  const [periods, setPeriods] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [selectedUser, setSelectedUser] = usePersistedEmployee('px_payroll_employee');
  const [downloading, setDownloading] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = usePageSize();

  useEffect(() => {
    Promise.all([api.payrollSummary(selectedUser || undefined), api.payrollPeriods(), api.employees()])
      .then(([s, p, e]) => { setSummary(s); setPeriods(p); setEmployees(e); })
      .catch(console.error);
  }, [selectedUser]);

  useResetPage(setPage, `${periods.length}|${pageSize}`);
  const { slice, total } = useClientPagination(periods, page, pageSize);

  const downloadPayslip = async () => {
    setDownloading(true);
    try {
      const { downloadWeeklyPayslipPdf } = await import('../lib/api');
      await downloadWeeklyPayslipPdf(selectedUser || undefined);
    } catch (e) {
      alert(e.message);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <PageShell>
      <PageHeader
        title="Payroll Management"
        subtitle="Payroll periods, calculations, and weekly payslip downloads"
        actions={
          <button onClick={downloadPayslip} disabled={downloading} className="btn-primary text-sm">
            {downloading ? 'Generating…' : 'Download Weekly Payslip PDF'}
          </button>
        }
      />
      <PageToolbar>
        <div className="w-full">
          <label className="text-xs font-medium text-slate-500 block mb-1.5">Employee</label>
          <select
            value={selectedUser}
            onChange={(e) => setSelectedUser(e.target.value)}
            className="w-full border rounded-lg px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600"
          >
            <option value="">All / My summary</option>
            {employees.map((e) => <option key={e.id} value={e.id}>{e.name}{e.jobTitle ? ` (${e.jobTitle})` : ''}</option>)}
          </select>
        </div>
      </PageToolbar>
      <PageStats cols={3}>
        <StatCard label="Regular Hours" value={`${summary?.regularHours ?? 0}h`} accent="blue" />
        <StatCard label="Overtime" value={`${summary?.overtime ?? 0}h`} accent="amber" />
        <StatCard label="Break Hours" value={`${summary?.breakHours ?? 0}h`} accent="green" />
      </PageStats>
      <PageContent>
      <PaginatedTable
        columns={[
          { key: 'name', label: 'Period', render: (r) => r.name },
          { key: 'start', label: 'Start', render: (r) => formatCentralDate(r.startDate) },
          { key: 'end', label: 'End', render: (r) => formatCentralDate(r.endDate) },
          { key: 'status', label: 'Status', render: (r) => <span className="capitalize">{r.status}</span> },
        ]}
        rows={slice}
        total={total}
        page={page}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(n) => { setPageSize(n); setPage(1); }}
        emptyMessage="No payroll periods found."
      />
      </PageContent>
    </PageShell>
  );
}

export function PayrollStatements() {
  const [summary, setSummary] = useState(null);
  const [downloading, setDownloading] = useState(false);
  useEffect(() => { api.payrollSummary().then(setSummary).catch(console.error); }, []);

  return (
    <PageShell>
      <PageHeader
        title="Payroll Statements"
        subtitle="Your personal payroll summary"
        actions={
          <button
            onClick={async () => {
              setDownloading(true);
              try {
                const { downloadWeeklyPayslipPdf } = await import('../lib/api');
                await downloadWeeklyPayslipPdf();
              } catch (e) { alert(e.message); }
              finally { setDownloading(false); }
            }}
            disabled={downloading}
            className="btn-primary text-sm"
          >
            {downloading ? 'Generating…' : 'Download Weekly PDF'}
          </button>
        }
      />
      <PageContent>
      <div className="card p-6 w-full max-w-2xl">
        <p className="text-sm text-slate-500">Period: {summary?.period}</p>
        <div className="mt-4 space-y-3">
          <Row label="Regular Hours" value={`${summary?.regularHours ?? 0}h`} />
          <Row label="Overtime" value={`${summary?.overtime ?? 0}h`} />
          <Row label="Break Hours" value={`${summary?.breakHours ?? 0}h`} />
        </div>
      </div>
      </PageContent>
    </PageShell>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex justify-between text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}


export function ProfilePage() {
  const { user } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  const changePassword = async (e) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    if (newPassword !== confirm) {
      setErr('New passwords do not match');
      return;
    }
    setSaving(true);
    try {
      const res = await api.changeMyPassword(currentPassword, newPassword);
      setMsg(res.message || 'Password updated');
      setCurrentPassword('');
      setNewPassword('');
      setConfirm('');
    } catch (error) {
      setErr(error.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageShell>
      <PageHeader title="Profile" subtitle="Manage your personal account" />
      <PageContent>
      <div className="card p-6 w-full max-w-2xl space-y-4 mb-6">
        <div>
          <p className="text-xs text-slate-500">Name</p>
          <p className="font-medium">{user?.name}</p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Email</p>
          <p className="font-medium">{user?.email}</p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Role</p>
          <p className="font-medium capitalize">{user?.role}</p>
        </div>
      </div>

      <form onSubmit={changePassword} className="card p-6 w-full max-w-2xl space-y-4">
        <h3 className="font-semibold text-slate-900 dark:text-white">Change password</h3>
        <div>
          <label className="text-xs text-slate-500">Current password</label>
          <input type="password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm mt-1 dark:bg-slate-800 dark:border-slate-600" autoComplete="current-password" />
        </div>
        <div>
          <label className="text-xs text-slate-500">New password</label>
          <input type="password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm mt-1 dark:bg-slate-800 dark:border-slate-600" autoComplete="new-password" />
        </div>
        <div>
          <label className="text-xs text-slate-500">Confirm new password</label>
          <input type="password" required minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm mt-1 dark:bg-slate-800 dark:border-slate-600" autoComplete="new-password" />
        </div>
        {err && <p className="text-red-600 text-sm">{err}</p>}
        {msg && <p className="text-emerald-600 text-sm">{msg}</p>}
        <button type="submit" disabled={saving} className="btn-primary text-sm py-2 px-4">
          {saving ? 'Saving…' : 'Update password'}
        </button>
      </form>
      </PageContent>
    </PageShell>
  );
}

export function AdminControls() {
  return (
    <PageShell>
      <PageHeader title="Administrative Controls" subtitle="User accounts and system settings" />
      <PageContent>
        <AdminUserManagement />
      </PageContent>
    </PageShell>
  );
}
