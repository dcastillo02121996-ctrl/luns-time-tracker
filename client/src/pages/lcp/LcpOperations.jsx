import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { LcpSection, LcpPipeline, LcpTableSkeleton } from '../../components/lcp/LcpUi';
import { LCP_CLIENT_STATUSES, LCP_STEPS } from '../../config/lcp';

const EMPTY_FORM = {
  companyName: '',
  contactName: '',
  contactEmail: '',
  contactPhone: '',
  packageName: '',
  signupDate: '',
  status: 'onboarding',
  assignedToId: '',
  notes: '',
};

function statusClass(status) {
  const map = {
    lead: 'lcp-status-lead',
    onboarding: 'lcp-status-onboarding',
    active: 'lcp-status-active',
    paused: 'lcp-status-paused',
    cancelled: 'lcp-status-cancelled',
  };
  return `lcp-status ${map[status] || 'lcp-status-lead'}`;
}

export default function LcpOperations() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [clients, setClients] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [filter, setFilter] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(searchParams.get('overdue') === '1');
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(searchParams.get('new') === '1');
  const [form, setForm] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    api.lcpClients({
      status: filter || undefined,
      overdue: overdueOnly || undefined,
      search: search.trim() || undefined,
    }).then(setClients).catch(console.error).finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    api.employees().then(setEmployees).catch(console.error);
  }, [filter, overdueOnly]);

  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    if (searchParams.get('new') === '1') setShowForm(true);
    if (searchParams.get('overdue') === '1') setOverdueOnly(true);
  }, [searchParams]);

  const toggleForm = (open) => {
    setShowForm(open);
    const next = new URLSearchParams(searchParams);
    if (open) next.set('new', '1');
    else next.delete('new');
    setSearchParams(next, { replace: true });
  };

  const toggleOverdue = (on) => {
    setOverdueOnly(on);
    const next = new URLSearchParams(searchParams);
    if (on) next.set('overdue', '1');
    else next.delete('overdue');
    setSearchParams(next, { replace: true });
  };

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.createLcpClient({
        ...form,
        signupDate: form.signupDate || undefined,
      });
      setForm(EMPTY_FORM);
      toggleForm(false);
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <>
      <LcpSection
        title="Client onboarding"
        description="Track Sendblue, A2P, AI, and dialer setup for every GHL client"
        actions={
          <button type="button" onClick={() => toggleForm(!showForm)} className="lcp-btn-primary">
            {showForm ? 'Cancel' : '+ New client'}
          </button>
        }
      />

      {showForm && (
        <form onSubmit={submit} className="lcp-panel mb-6">
          <div className="lcp-panel-head">New client intake</div>
          <div className="lcp-panel-body grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input required placeholder="Company name *" value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} className="border border-slate-200 dark:border-slate-600 rounded px-3 py-2 text-sm dark:bg-slate-800" />
            <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="border border-slate-200 dark:border-slate-600 rounded px-3 py-2 text-sm dark:bg-slate-800">
              {LCP_CLIENT_STATUSES.map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </select>
            <input placeholder="Contact name" value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })} className="border border-slate-200 dark:border-slate-600 rounded px-3 py-2 text-sm dark:bg-slate-800" />
            <input type="email" placeholder="Contact email" value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} className="border border-slate-200 dark:border-slate-600 rounded px-3 py-2 text-sm dark:bg-slate-800" />
            <input placeholder="Contact phone" value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} className="border border-slate-200 dark:border-slate-600 rounded px-3 py-2 text-sm dark:bg-slate-800" />
            <input placeholder="GHL package" value={form.packageName} onChange={(e) => setForm({ ...form, packageName: e.target.value })} className="border border-slate-200 dark:border-slate-600 rounded px-3 py-2 text-sm dark:bg-slate-800" />
            <input type="date" value={form.signupDate} onChange={(e) => setForm({ ...form, signupDate: e.target.value })} className="border border-slate-200 dark:border-slate-600 rounded px-3 py-2 text-sm dark:bg-slate-800" title="Signup date" />
            <select value={form.assignedToId} onChange={(e) => setForm({ ...form, assignedToId: e.target.value })} className="border border-slate-200 dark:border-slate-600 rounded px-3 py-2 text-sm dark:bg-slate-800">
              <option value="">Assign operations lead…</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>{emp.name}</option>
              ))}
            </select>
            <textarea placeholder="Intake notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={2} className="border border-slate-200 dark:border-slate-600 rounded px-3 py-2 text-sm dark:bg-slate-800 resize-none sm:col-span-2" />
            <button type="submit" className="lcp-btn-primary sm:col-span-2">Create & start onboarding</button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap gap-4 mb-6 items-end">
        <div>
          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">Search</label>
          <input
            type="search"
            placeholder="Company, contact, package…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="border border-slate-200 dark:border-slate-600 rounded px-3 py-2 text-sm dark:bg-slate-800 min-w-[200px]"
          />
        </div>
        <div>
          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">Status</label>
          <select value={filter} onChange={(e) => setFilter(e.target.value)} className="border border-slate-200 dark:border-slate-600 rounded px-3 py-2 text-sm dark:bg-slate-800 min-w-[160px]">
            <option value="">All statuses</option>
            {LCP_CLIENT_STATUSES.map((s) => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </select>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400 pb-2 cursor-pointer">
          <input
            type="checkbox"
            checked={overdueOnly}
            onChange={(e) => toggleOverdue(e.target.checked)}
            className="rounded border-slate-300"
          />
          Overdue checks only
        </label>
        <p className="text-xs text-slate-500 pb-2">{clients.length} client{clients.length !== 1 ? 's' : ''}</p>
      </div>

      {loading ? (
        <LcpTableSkeleton rows={6} />
      ) : clients.length === 0 ? (
        <div className="lcp-panel p-12 text-center text-slate-500">
          {overdueOnly ? 'No overdue checks — all caught up.' : 'No clients yet. Use New client to begin onboarding.'}
        </div>
      ) : (
        <div className="lcp-panel overflow-hidden">
          <table className="lcp-table">
            <thead>
              <tr>
                <th>Company</th>
                <th>Package</th>
                <th>Status</th>
                <th>Progress</th>
                <th>Pipeline</th>
                <th>Assigned</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {clients.map((c) => (
                <tr key={c.id} className={c.overdueCount > 0 ? 'bg-red-50/50 dark:bg-red-950/10' : ''}>
                  <td>
                    <p className="font-semibold text-slate-900 dark:text-white">{c.companyName}</p>
                    <p className="text-xs text-slate-500">{c.contactName || c.contactEmail || '—'}</p>
                  </td>
                  <td>{c.packageName || '—'}</td>
                  <td><span className={statusClass(c.status)}>{c.status}</span></td>
                  <td>
                    <span className="font-semibold tabular-nums">{c.progress?.percent ?? 0}%</span>
                    {c.overdueCount > 0 && (
                      <span className="block text-[10px] text-red-600 font-semibold">{c.overdueCount} overdue</span>
                    )}
                  </td>
                  <td className="min-w-[200px]">
                    <LcpPipeline steps={LCP_STEPS} stepStates={c.onboardingSteps} />
                  </td>
                  <td className="text-slate-500">{c.assignedTo?.name || '—'}</td>
                  <td>
                    <Link to={`/lcp/operations/${c.id}`} className="lcp-btn-secondary text-xs py-1.5 px-3 inline-block">
                      View
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
