import { useState, useEffect, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { LcpSection, LcpPanelSkeleton, LcpKpiSkeleton } from '../../components/lcp/LcpUi';
import Client360Panels from '../../components/lcp/Client360Panels';
import { LCP_STEPS, LCP_CLIENT_STATUSES, LCP_STEP_STATUSES } from '../../config/lcp';
import { formatCentralDate, formatCentralDateTime } from '../../lib/datetime';

function toLocalInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function StepCard({ step, meta, onAction, onSaveDetails, busy }) {
  const [platformRef, setPlatformRef] = useState(step.platformRef || '');
  const [notes, setNotes] = useState(step.notes || '');
  const [showDates, setShowDates] = useState(false);
  const [submittedAt, setSubmittedAt] = useState(toLocalInput(step.submittedAt));
  const [checkDueAt, setCheckDueAt] = useState(toLocalInput(step.checkDueAt));
  const [completedAt, setCompletedAt] = useState(toLocalInput(step.completedAt));
  const statusMeta = LCP_STEP_STATUSES.find((s) => s.id === step.status) || { label: step.status };

  useEffect(() => {
    setPlatformRef(step.platformRef || '');
    setNotes(step.notes || '');
    setSubmittedAt(toLocalInput(step.submittedAt));
    setCheckDueAt(toLocalInput(step.checkDueAt));
    setCompletedAt(toLocalInput(step.completedAt));
  }, [step.platformRef, step.notes, step.submittedAt, step.checkDueAt, step.completedAt]);

  const saveDates = () => {
    onSaveDetails({
      platformRef,
      notes,
      submittedAt: submittedAt ? new Date(submittedAt).toISOString() : null,
      checkDueAt: checkDueAt ? new Date(checkDueAt).toISOString() : null,
      completedAt: completedAt ? new Date(completedAt).toISOString() : null,
    });
  };

  return (
    <div className={`lcp-panel ${step.overdue ? 'ring-2 ring-red-400/60' : ''}`}>
      <div className="lcp-panel-head flex justify-between">
        <span>{meta.label}</span>
        <span className="text-[10px] opacity-90">{statusMeta.label}</span>
      </div>
      <div className="lcp-panel-body space-y-4">
        <p className="text-xs text-slate-500">{meta.description} · ETA: {meta.eta}</p>

        {step.overdue && (
          <p className="text-xs font-semibold text-red-600 bg-red-50 dark:bg-red-950/30 px-3 py-2 rounded">
            Check overdue — review external platform
          </p>
        )}

        <dl className="grid grid-cols-2 gap-2 text-xs">
          <div className="p-2 rounded bg-slate-50 dark:bg-slate-800/50">
            <dt className="text-slate-500 font-semibold uppercase tracking-wide text-[10px]">Submitted</dt>
            <dd className="mt-1 tabular-nums">{step.submittedAt ? formatCentralDateTime(step.submittedAt) : '—'}</dd>
          </div>
          <div className="p-2 rounded bg-slate-50 dark:bg-slate-800/50">
            <dt className="text-slate-500 font-semibold uppercase tracking-wide text-[10px]">Check due</dt>
            <dd className={`mt-1 tabular-nums ${step.overdue ? 'text-red-600 font-semibold' : ''}`}>
              {step.checkDueAt ? formatCentralDateTime(step.checkDueAt) : '—'}
            </dd>
          </div>
          <div className="p-2 rounded bg-slate-50 dark:bg-slate-800/50 col-span-2">
            <dt className="text-slate-500 font-semibold uppercase tracking-wide text-[10px]">Completed</dt>
            <dd className="mt-1 tabular-nums">{step.completedAt ? formatCentralDateTime(step.completedAt) : '—'}</dd>
          </div>
        </dl>

        <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-700">
          <input
            placeholder="Platform reference ID"
            value={platformRef}
            onChange={(e) => setPlatformRef(e.target.value)}
            className="w-full border border-slate-200 dark:border-slate-600 rounded px-3 py-2 text-xs dark:bg-slate-800"
          />
          <textarea
            placeholder="Ops notes (check dates, ticket #, etc.)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            className="w-full border border-slate-200 dark:border-slate-600 rounded px-3 py-2 text-xs dark:bg-slate-800 resize-none"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => onSaveDetails({ platformRef, notes })}
            className="lcp-btn-secondary text-xs w-full"
          >
            Save details
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowDates(!showDates)}
          className="text-[10px] font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400"
        >
          {showDates ? 'Hide' : 'Edit'} dates manually
        </button>
        {showDates && (
          <div className="space-y-2 p-3 rounded bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-700">
            <label className="block text-[10px] font-bold uppercase text-slate-500">Submitted</label>
            <input type="datetime-local" value={submittedAt} onChange={(e) => setSubmittedAt(e.target.value)} className="w-full border rounded px-2 py-1.5 text-xs dark:bg-slate-800 dark:border-slate-600" />
            <label className="block text-[10px] font-bold uppercase text-slate-500">Check due</label>
            <input type="datetime-local" value={checkDueAt} onChange={(e) => setCheckDueAt(e.target.value)} className="w-full border rounded px-2 py-1.5 text-xs dark:bg-slate-800 dark:border-slate-600" />
            <label className="block text-[10px] font-bold uppercase text-slate-500">Completed</label>
            <input type="datetime-local" value={completedAt} onChange={(e) => setCompletedAt(e.target.value)} className="w-full border rounded px-2 py-1.5 text-xs dark:bg-slate-800 dark:border-slate-600" />
            <button type="button" disabled={busy} onClick={saveDates} className="lcp-btn-secondary text-xs w-full mt-1">
              Save dates
            </button>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {step.status !== 'complete' && (
            <>
              {(step.status === 'pending' || step.status === 'blocked') && (
                <button type="button" disabled={busy} onClick={() => onAction('submit')} className="lcp-btn-primary text-xs py-1.5 px-3">
                  Mark submitted
                </button>
              )}
              {(step.status === 'submitted' || step.status === 'in_progress') && (
                <button type="button" disabled={busy} onClick={() => onAction('in_progress')} className="lcp-btn-secondary text-xs py-1.5 px-3">
                  In progress
                </button>
              )}
              <button type="button" disabled={busy} onClick={() => onAction('complete')} className="lcp-btn-secondary text-xs py-1.5 px-3">
                Complete
              </button>
              <button type="button" disabled={busy} onClick={() => onAction('block')} className="lcp-btn-secondary text-xs py-1.5 px-3 text-red-600">
                Blocked
              </button>
            </>
          )}
          {step.status === 'complete' && (
            <button type="button" disabled={busy} onClick={() => onAction('reset')} className="lcp-btn-secondary text-xs py-1.5 px-3">
              Reset step
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function LcpClientDetail() {
  const { clientId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [client, setClient] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [busy, setBusy] = useState(null);
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    api.lcpClient(clientId).then((data) => {
      setClient(data);
      setEditForm({
        companyName: data.companyName || '',
        contactName: data.contactName || '',
        contactEmail: data.contactEmail || '',
        contactPhone: data.contactPhone || '',
        packageName: data.packageName || '',
        status: data.status || 'onboarding',
        assignedToId: data.assignedToId || '',
        signupDate: data.signupDate ? data.signupDate.slice(0, 10) : '',
        notes: data.notes || '',
      });
    }).catch(console.error).finally(() => setLoading(false));
  }, [clientId]);

  useEffect(() => {
    load();
    api.employees().then(setEmployees).catch(console.error);
  }, [load]);

  const stepAction = async (stepType, action) => {
    setBusy(stepType);
    try {
      await api.updateLcpStep(clientId, stepType, { action });
      await load();
    } catch (e) {
      alert(e.message);
    } finally {
      setBusy(null);
    }
  };

  const saveStepDetails = async (stepType, payload) => {
    setBusy(stepType);
    try {
      await api.updateLcpStep(clientId, stepType, payload);
      await load();
    } catch (e) {
      alert(e.message);
    } finally {
      setBusy(null);
    }
  };

  const saveClient = async (e) => {
    e.preventDefault();
    setBusy('client');
    try {
      await api.updateLcpClient(clientId, editForm);
      setEditing(false);
      await load();
    } catch (err) {
      alert(err.message);
    } finally {
      setBusy(null);
    }
  };

  const deleteClient = async () => {
    if (!window.confirm(`Delete ${client.companyName}? This cannot be undone.`)) return;
    setBusy('delete');
    try {
      await api.deleteLcpClient(clientId);
      navigate('/lcp/operations');
    } catch (err) {
      alert(err.message);
    } finally {
      setBusy(null);
    }
  };

  if (loading && !client) {
    return (
      <div className="space-y-6">
        <div className="flex gap-4 items-start">
          <div className="flex-1 space-y-2">
            <div className="lcp-skeleton-line label" style={{ width: '6rem' }} />
            <div className="lcp-skeleton-line value" style={{ width: '14rem', height: '2rem' }} />
            <div className="lcp-skeleton-line sub" style={{ width: '20rem' }} />
          </div>
          <LcpKpiSkeleton />
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
          <LcpPanelSkeleton rows={4} />
          <LcpPanelSkeleton rows={4} />
        </div>
        <LcpPanelSkeleton rows={6} />
      </div>
    );
  }

  if (!client) {
    return <p className="text-slate-500 py-8">Client not found.</p>;
  }

  const statusLabel = LCP_CLIENT_STATUSES.find((s) => s.id === client.status)?.label || client.status;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-teal-600 dark:text-teal-400">Client record</p>
          <h2 className="text-2xl font-bold text-[#0c2340] dark:text-white">{client.companyName}</h2>
          <p className="text-sm text-slate-500 mt-1">
            {statusLabel} · {client.progress?.complete ?? 0} of {client.progress?.total ?? 4} steps complete
            {client.notes ? ` · ${client.notes}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setEditing(!editing)} className="lcp-btn-secondary">
            {editing ? 'Cancel edit' : 'Edit account'}
          </button>
          {isAdmin && (
            <button type="button" disabled={busy === 'delete'} onClick={deleteClient} className="lcp-btn-secondary text-red-600">
              Delete
            </button>
          )}
          <Link to="/lcp/operations" className="lcp-btn-secondary">← Back to clients</Link>
        </div>
      </div>

      {editing ? (
        <form onSubmit={saveClient} className="lcp-panel mb-8">
          <div className="lcp-panel-head">Edit account</div>
          <div className="lcp-panel-body grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input required value={editForm.companyName} onChange={(e) => setEditForm({ ...editForm, companyName: e.target.value })} placeholder="Company name" className="border border-slate-200 dark:border-slate-600 rounded px-3 py-2 text-sm dark:bg-slate-800" />
            <select value={editForm.status} onChange={(e) => setEditForm({ ...editForm, status: e.target.value })} className="border border-slate-200 dark:border-slate-600 rounded px-3 py-2 text-sm dark:bg-slate-800">
              {LCP_CLIENT_STATUSES.map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </select>
            <input value={editForm.contactName} onChange={(e) => setEditForm({ ...editForm, contactName: e.target.value })} placeholder="Contact name" className="border border-slate-200 dark:border-slate-600 rounded px-3 py-2 text-sm dark:bg-slate-800" />
            <input type="email" value={editForm.contactEmail} onChange={(e) => setEditForm({ ...editForm, contactEmail: e.target.value })} placeholder="Contact email" className="border border-slate-200 dark:border-slate-600 rounded px-3 py-2 text-sm dark:bg-slate-800" />
            <input value={editForm.contactPhone} onChange={(e) => setEditForm({ ...editForm, contactPhone: e.target.value })} placeholder="Contact phone" className="border border-slate-200 dark:border-slate-600 rounded px-3 py-2 text-sm dark:bg-slate-800" />
            <input value={editForm.packageName} onChange={(e) => setEditForm({ ...editForm, packageName: e.target.value })} placeholder="GHL package" className="border border-slate-200 dark:border-slate-600 rounded px-3 py-2 text-sm dark:bg-slate-800" />
            <input type="date" value={editForm.signupDate} onChange={(e) => setEditForm({ ...editForm, signupDate: e.target.value })} className="border border-slate-200 dark:border-slate-600 rounded px-3 py-2 text-sm dark:bg-slate-800" />
            <select value={editForm.assignedToId} onChange={(e) => setEditForm({ ...editForm, assignedToId: e.target.value })} className="border border-slate-200 dark:border-slate-600 rounded px-3 py-2 text-sm dark:bg-slate-800">
              <option value="">Unassigned</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>{emp.name}</option>
              ))}
            </select>
            <textarea value={editForm.notes} onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })} placeholder="Account notes" rows={2} className="border border-slate-200 dark:border-slate-600 rounded px-3 py-2 text-sm dark:bg-slate-800 resize-none sm:col-span-2" />
            <button type="submit" disabled={busy === 'client'} className="lcp-btn-primary sm:col-span-2">Save changes</button>
          </div>
        </form>
      ) : (
        <div className="lcp-panel mb-8">
          <div className="lcp-panel-head">Account summary</div>
          <div className="lcp-panel-body grid grid-cols-2 sm:grid-cols-4 gap-6 text-sm">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Contact</p>
              <p className="font-semibold mt-1">{client.contactName || '—'}</p>
              <p className="text-xs text-slate-500">{client.contactEmail || '—'}</p>
              {client.contactPhone && <p className="text-xs text-slate-500">{client.contactPhone}</p>}
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">GHL package</p>
              <p className="font-semibold mt-1">{client.packageName || '—'}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Operations lead</p>
              <p className="font-semibold mt-1">{client.assignedTo?.name || 'Unassigned'}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Signup date</p>
              <p className="font-semibold mt-1">{client.signupDate ? formatCentralDate(client.signupDate) : '—'}</p>
            </div>
          </div>
        </div>
      )}

      <Client360Panels client={client} onRefresh={load} busy={busy} setBusy={setBusy} />

      <LcpSection title="Onboarding checklist" description="Ops audit: submitted → check due → completed">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {LCP_STEPS.map((meta) => {
            const step = client.onboardingSteps?.find((s) => s.stepType === meta.id) || { stepType: meta.id, status: 'pending' };
            return (
              <StepCard
                key={meta.id}
                step={{ ...step, overdue: step.overdue }}
                meta={meta}
                busy={busy === meta.id}
                onAction={(action) => stepAction(meta.id, action)}
                onSaveDetails={(data) => saveStepDetails(meta.id, data)}
              />
            );
          })}
        </div>
      </LcpSection>

      <LcpSection title="Audit trail">
        <div className="lcp-panel">
          <div className="lcp-panel-body">
            {!client.auditLogs?.length ? (
              <p className="text-sm text-slate-400">No activity recorded.</p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-700">
                {client.auditLogs.map((log) => (
                  <li key={log.id} className="py-3 flex justify-between gap-4 text-sm first:pt-0 last:pb-0">
                    <span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{log.action.replace(/_/g, ' ')}</span>
                      {log.detail ? ` — ${log.detail}` : ''}
                      {log.user?.name ? <span className="text-slate-400"> · {log.user.name}</span> : ''}
                    </span>
                    <span className="text-xs text-slate-400 shrink-0 tabular-nums">{formatCentralDateTime(log.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </LcpSection>
    </>
  );
}
