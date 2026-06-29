import { useState, useEffect } from 'react';
import { api } from '../lib/api';
import {
  formatCentralDateTime,
  formatCentralTime,
  toCentralDatetimeInput,
  fromCentralDatetimeInput,
} from '../lib/datetime';

const STATUS_STYLES = {
  pending: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  approved: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
  rejected: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
};

function toLocalInput(d) {
  return toCentralDatetimeInput(d);
}

export default function TimeAdjustmentRequest() {
  const [open, setOpen] = useState(false);
  const [requests, setRequests] = useState([]);
  const [form, setForm] = useState({ requestedIn: '', requestedOut: '', reason: '' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const load = () => api.adjustments().then(setRequests).catch(() => {});
  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.requestedIn && !form.requestedOut) {
      setError('Enter at least a corrected clock-in or clock-out time.');
      return;
    }
    if (!form.reason.trim()) {
      setError('Please describe the reason for the adjustment.');
      return;
    }
    setSubmitting(true);
    try {
      await api.requestAdjustment({
        date: form.requestedIn || form.requestedOut,
        requestedIn: form.requestedIn ? fromCentralDatetimeInput(form.requestedIn)?.toISOString() : null,
        requestedOut: form.requestedOut ? fromCentralDatetimeInput(form.requestedOut)?.toISOString() : null,
        reason: form.reason,
      });
      setForm({ requestedIn: '', requestedOut: '', reason: '' });
      setOpen(false);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="card p-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="font-medium text-slate-900 dark:text-white">Time Adjustment Requests</h3>
          <p className="text-xs text-slate-500 mt-0.5">Request a correction for a missed punch or wrong time. An admin must approve it.</p>
        </div>
        <button onClick={() => setOpen((o) => !o)} className="btn-secondary text-sm py-1.5 px-3">
          {open ? 'Cancel' : 'Request adjustment'}
        </button>
      </div>

      {open && (
        <form onSubmit={submit} className="space-y-3 mb-5 p-4 rounded-lg bg-slate-50 dark:bg-slate-800/50">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-slate-500 block mb-1">Corrected clock-in</label>
              <input
                type="datetime-local"
                value={form.requestedIn}
                onChange={(e) => setForm({ ...form, requestedIn: e.target.value })}
                className="w-full border border-slate-200 dark:border-slate-600 rounded-lg px-3 py-2 text-sm dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="text-xs text-slate-500 block mb-1">Corrected clock-out</label>
              <input
                type="datetime-local"
                value={form.requestedOut}
                onChange={(e) => setForm({ ...form, requestedOut: e.target.value })}
                className="w-full border border-slate-200 dark:border-slate-600 rounded-lg px-3 py-2 text-sm dark:bg-slate-800"
              />
            </div>
          </div>
          <div>
            <label className="text-xs text-slate-500 block mb-1">Reason</label>
            <textarea
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="e.g. Forgot to clock in this morning"
              rows={2}
              className="w-full border border-slate-200 dark:border-slate-600 rounded-lg px-3 py-2 text-sm dark:bg-slate-800 resize-none"
            />
          </div>
          {error && <p className="text-xs text-red-600">{error}</p>}
          <button type="submit" disabled={submitting} className="btn-primary text-sm py-2 px-4">
            {submitting ? 'Submitting...' : 'Submit request'}
          </button>
        </form>
      )}

      {requests.length === 0 ? (
        <p className="text-sm text-slate-400">No adjustment requests yet.</p>
      ) : (
        <div className="space-y-2">
          {requests.map((r) => (
            <div key={r.id} className="flex items-center justify-between text-sm py-2 border-b border-slate-100 dark:border-slate-700/50 last:border-0">
              <div>
                <p className="text-slate-700 dark:text-slate-300">
                  {r.requestedIn ? formatCentralDateTime(r.requestedIn) : '—'}
                  {r.requestedOut ? ` → ${formatCentralTime(r.requestedOut)}` : ''}
                </p>
                {r.reason && <p className="text-xs text-slate-500 mt-0.5">{r.reason}</p>}
              </div>
              <span className={`px-2.5 py-1 rounded-full text-xs font-medium capitalize ${STATUS_STYLES[r.status] || ''}`}>
                {r.status}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export { toLocalInput };
