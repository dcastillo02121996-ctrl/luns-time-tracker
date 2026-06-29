import { useState, useEffect } from 'react';
import { useAuth } from '../lib/auth';
import { api } from '../lib/api';
import PaginatedTable from '../components/PaginatedTable';
import { usePageSize } from '../lib/usePageSize';
import { useClientPagination, useResetPage } from '../hooks/useClientPagination';
import { PageShell, PageContent } from '../components/PageShell';
import { formatCentralDateTime, formatCentralTime, toCentralDatetimeInput, fromCentralDatetimeInput } from '../lib/datetime';

const STATUS_STYLES = {
  pending: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  approved: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
  rejected: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
};

export default function TimeAdjustments() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [requests, setRequests] = useState([]);
  const [users, setUsers] = useState([]);
  const [busy, setBusy] = useState(null);
  const [form, setForm] = useState({ userId: '', requestedIn: '', requestedOut: '', reason: '' });
  const [formMsg, setFormMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [histPage, setHistPage] = useState(1);
  const [pageSize, setPageSize] = usePageSize();

  const load = () => api.adjustments().then(setRequests).catch(console.error);

  useEffect(() => {
    load();
    if (isAdmin) api.users().then((u) => setUsers(u.filter((x) => x.role === 'employee'))).catch(console.error);
  }, [isAdmin]);

  const review = async (id, action) => {
    setBusy(id);
    try {
      if (action === 'approve') await api.approveAdjustment(id);
      else await api.rejectAdjustment(id);
      await load();
    } catch (e) {
      alert(e.message);
    } finally {
      setBusy(null);
    }
  };

  const createAdjustment = async (e) => {
    e.preventDefault();
    setFormMsg('');
    if (!form.userId) { setFormMsg('Select an employee.'); return; }
    if (!form.requestedIn && !form.requestedOut) { setFormMsg('Enter a clock-in and/or clock-out time.'); return; }
    setSubmitting(true);
    try {
      await api.adminAdjustment({
        userId: form.userId,
        date: form.requestedIn || form.requestedOut,
        requestedIn: form.requestedIn ? fromCentralDatetimeInput(form.requestedIn)?.toISOString() : null,
        requestedOut: form.requestedOut ? fromCentralDatetimeInput(form.requestedOut)?.toISOString() : null,
        reason: form.reason,
      });
      setForm({ userId: '', requestedIn: '', requestedOut: '', reason: '' });
      setFormMsg('Adjustment applied.');
      await load();
    } catch (err) {
      setFormMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const pending = requests.filter((r) => r.status === 'pending');
  const reviewed = requests.filter((r) => r.status !== 'pending');

  useResetPage(setHistPage, `${reviewed.length}|${pageSize}`);
  const { slice: histSlice, total: histTotal } = useClientPagination(reviewed, histPage, pageSize);

  const historyColumns = [
    { key: 'name', label: 'Employee', render: (r) => r.user?.name || '—' },
    {
      key: 'times',
      label: 'Requested times',
      render: (r) => (
        <span>
          {r.requestedIn ? formatCentralDateTime(r.requestedIn) : '—'}
          {r.requestedOut ? ` → ${formatCentralTime(r.requestedOut)}` : ''}
        </span>
      ),
    },
    { key: 'reason', label: 'Reason', render: (r) => r.reason || '—' },
    {
      key: 'status',
      label: 'Status',
      render: (r) => (
        <span className={`px-2.5 py-1 rounded-full text-xs font-medium capitalize ${STATUS_STYLES[r.status] || ''}`}>
          {r.status}
        </span>
      ),
    },
  ];

  return (
    <PageShell>
      <PageContent>

      {isAdmin && (
        <div className="card p-6 mb-6">
          <h3 className="font-medium mb-4">Create adjustment (applied immediately)</h3>
          <form onSubmit={createAdjustment} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-3">
                <label className="text-xs text-slate-500 block mb-1">Employee</label>
                <select
                  value={form.userId}
                  onChange={(e) => setForm({ ...form, userId: e.target.value })}
                  className="w-full border border-slate-200 dark:border-slate-600 rounded-lg px-3 py-2 text-sm dark:bg-slate-800"
                >
                  <option value="">Select employee…</option>
                  {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-500 block mb-1">Clock-in</label>
                <input type="datetime-local" value={form.requestedIn} onChange={(e) => setForm({ ...form, requestedIn: e.target.value })} className="w-full border border-slate-200 dark:border-slate-600 rounded-lg px-3 py-2 text-sm dark:bg-slate-800" />
              </div>
              <div>
                <label className="text-xs text-slate-500 block mb-1">Clock-out</label>
                <input type="datetime-local" value={form.requestedOut} onChange={(e) => setForm({ ...form, requestedOut: e.target.value })} className="w-full border border-slate-200 dark:border-slate-600 rounded-lg px-3 py-2 text-sm dark:bg-slate-800" />
              </div>
              <div>
                <label className="text-xs text-slate-500 block mb-1">Reason</label>
                <input type="text" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="Miss punch" className="w-full border border-slate-200 dark:border-slate-600 rounded-lg px-3 py-2 text-sm dark:bg-slate-800" />
              </div>
            </div>
            {formMsg && <p className="text-xs text-slate-500">{formMsg}</p>}
            <button type="submit" disabled={submitting} className="btn-primary text-sm py-2 px-4">
              {submitting ? 'Applying...' : 'Apply adjustment'}
            </button>
          </form>
        </div>
      )}

      <div className="card p-6 mb-6">
        <h3 className="font-medium mb-4">Pending requests {pending.length > 0 && <span className="text-xs text-amber-600">({pending.length})</span>}</h3>
        {pending.length === 0 ? (
          <p className="text-sm text-slate-400">No pending requests.</p>
        ) : (
          <div className="space-y-3">
            {pending.map((r) => (
              <div key={r.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                <div className="text-sm">
                  <p className="font-medium text-slate-900 dark:text-white">{r.user?.name}</p>
                  <p className="text-slate-600 dark:text-slate-400">
                    {r.requestedIn ? formatCentralDateTime(r.requestedIn) : '—'}
                    {r.requestedOut ? ` → ${formatCentralTime(r.requestedOut)}` : ''}
                  </p>
                  {r.reason && <p className="text-xs text-slate-500 mt-0.5">{r.reason}</p>}
                </div>
                {isAdmin && (
                  <div className="flex gap-2 shrink-0">
                    <button onClick={() => review(r.id, 'approve')} disabled={busy === r.id} className="btn-primary text-xs py-1.5 px-3">Approve</button>
                    <button onClick={() => review(r.id, 'reject')} disabled={busy === r.id} className="btn-secondary text-xs py-1.5 px-3 text-red-600 border-red-200">Reject</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card p-6">
        <h3 className="font-medium mb-4">History</h3>
        <PaginatedTable
          columns={historyColumns}
          rows={histSlice}
          total={histTotal}
          page={histPage}
          pageSize={pageSize}
          onPageChange={setHistPage}
          onPageSizeChange={(n) => { setPageSize(n); setHistPage(1); }}
          emptyMessage="No reviewed requests yet."
        />
      </div>
      </PageContent>
    </PageShell>
  );
}
