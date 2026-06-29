import { useState, useEffect, useRef } from 'react';
import { useAuth } from '../lib/auth';
import { api } from '../lib/api';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';
import TimeAdjustmentRequest from '../components/TimeAdjustmentRequest';
import { PageShell, PageStats, PageContent } from '../components/PageShell';

const STATUS_TIMER_LABELS = {
  meeting: 'In Meeting',
  break: 'On Break',
  lunch: 'Lunch',
  away: 'Away',
  paused: 'Paused',
};

const QUICK_STATUS = [
  { value: 'working', label: 'Working', className: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:bg-emerald-900/20 dark:text-emerald-300' },
  { value: 'overtime', label: 'Overtime', className: 'border-purple-200 bg-purple-50 text-purple-800 dark:bg-purple-900/20 dark:text-purple-300' },
  { value: 'break', label: 'Break', className: 'border-blue-200 bg-blue-50 text-blue-800 dark:bg-blue-900/20 dark:text-blue-300' },
  { value: 'lunch', label: 'Lunch', className: 'border-orange-200 bg-orange-50 text-orange-800 dark:bg-orange-900/20 dark:text-orange-300' },
  { value: 'meeting', label: 'Meeting', className: 'border-violet-200 bg-violet-50 text-violet-800 dark:bg-violet-900/20 dark:text-violet-300' },
  { value: 'away', label: 'Away', className: 'border-slate-200 bg-slate-50 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
];

function formatDuration(sec) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function EmployeeDashboard() {
  const { user } = useAuth();
  const [status, setStatus] = useState(null);
  const [summary, setSummary] = useState(null);
  const [productivity, setProductivity] = useState(null);
  const [loading, setLoading] = useState(false);
  const [savedNote, setSavedNote] = useState('');
  const [newNote, setNewNote] = useState('');
  const [apiDown, setApiDown] = useState(false);
  const sessionRef = useRef(null);
  const newNoteRef = useRef('');

  const refresh = async () => {
    const [statusRes, summaryRes, prodRes] = await Promise.allSettled([
      api.clockStatus(),
      api.hoursSummary(),
      api.productivity(),
    ]);

    if (statusRes.status === 'fulfilled') {
      const value = statusRes.value;
      setStatus(value);
      // Only seed the form when a new session starts (or first load) so the
      // 1s polling loop never clobbers what the user is currently typing/selecting.
      const entryId = value.entry?.id || null;
      if (entryId !== sessionRef.current) {
        sessionRef.current = entryId;
        setSavedNote(value.note || '');
      } else if (value.clockedIn && !newNoteRef.current) {
        setSavedNote(value.note || '');
      }
      setApiDown(false);
    } else {
      setApiDown(true);
    }
    if (summaryRes.status === 'fulfilled') setSummary(summaryRes.value);
    if (prodRes.status === 'fulfilled') setProductivity(prodRes.value);
  };

  useEffect(() => { refresh().catch(console.error); }, []);

  useEffect(() => {
    if (!status?.clockedIn) return;
    const t = setInterval(() => refresh().catch(() => setApiDown(true)), 1000);
    return () => clearInterval(t);
  }, [status?.clockedIn]);

  const addNote = async () => {
    if (!newNote.trim()) return;
    setLoading(true);
    try {
      const result = await api.addNote(newNote.trim());
      setSavedNote(result.note || '');
      setNewNote('');
      newNoteRef.current = '';
      await refresh();
    } catch (e) {
      alert(e.message);
    } finally {
      setLoading(false);
    }
  };

  const action = async (fn) => {
    setLoading(true);
    try {
      await fn();
      await refresh();
    } catch (e) {
      alert(e.message);
    } finally {
      setLoading(false);
    }
  };

  const sessionStatus = status?.status || 'offline';
  const entryStatus = status?.entryStatus || status?.entry?.status || 'offline';
  const workDuration = status?.durationSec || 0;
  const statusDuration = status?.statusDurationSec || 0;
  const clockedIn = status?.clockedIn;
  const showStatusTimer = clockedIn && !['working', 'overtime', 'offline'].includes(entryStatus);
  const totals = status?.statusTotals;

  return (
    <PageShell>
      {apiDown && (
        <div className="mb-5 p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm w-full">
          Cannot reach the API server. Run <code className="bg-red-100 px-1 rounded">npm run dev</code> in the project folder and refresh.
        </div>
      )}

      <PageStats cols={4}>
        <StatCard label="Today" value={`${summary?.daily ?? 0}h`} accent="blue" />
        <StatCard label="This Week" value={`${summary?.weekly ?? 0}h`} accent="green" />
        <StatCard label="Week OT" value={summary?.weeklyOvertimeLabel || `${summary?.weeklyOvertime ?? 0}h`} accent="purple" />
        <StatCard label="Today OT" value={summary?.dailyOvertimeLabel || `${summary?.dailyOvertime ?? 0}h`} accent="purple" />
      </PageStats>

      <PageContent>
      <div className="card p-8 mb-6 w-full">
        <div className="flex flex-col items-center text-center">
          <StatusBadge status={sessionStatus} />
          <p className="text-5xl font-semibold mt-4 tabular-nums text-slate-900 dark:text-white">
            {formatDuration(workDuration)}
          </p>
          <p className="text-sm text-slate-500 mt-2">
            Working time {clockedIn && !['working', 'overtime'].includes(entryStatus) ? '(paused)' : ''}
          </p>

          {clockedIn && totals && (
            <div className="mt-4 flex flex-wrap justify-center gap-3 text-xs text-slate-500">
              {(totals.break > 0) && <span>Break: {formatDuration(totals.break)}</span>}
              {(totals.lunch > 0) && <span>Lunch: {formatDuration(totals.lunch)}</span>}
              {(totals.meeting > 0) && <span>Meeting: {formatDuration(totals.meeting)}</span>}
            </div>
          )}

          {showStatusTimer && (
            <div className="mt-5 pt-5 border-t border-slate-100 dark:border-slate-700 w-full max-w-xs">
              <StatusBadge status={entryStatus} />
              <p className="text-3xl font-semibold mt-2 tabular-nums text-slate-700 dark:text-slate-200">
                {formatDuration(statusDuration)}
              </p>
              <p className="text-xs text-slate-500 mt-1">{STATUS_TIMER_LABELS[entryStatus] || entryStatus} duration</p>
            </div>
          )}

          {!clockedIn ? (
            <div className="w-full max-w-md mt-8 space-y-4">
              <div>
                <label className="text-xs text-slate-500 block mb-1 text-left">Note (optional)</label>
                <input
                  type="text"
                  value={newNote}
                  onChange={(e) => { setNewNote(e.target.value); newNoteRef.current = e.target.value; }}
                  placeholder="e.g. Starting morning shift"
                  className="w-full border border-slate-200 dark:border-slate-600 rounded-lg px-3 py-2 text-sm dark:bg-slate-800"
                />
              </div>
              <button
                onClick={() => action(() => api.clockIn({ note: newNote }))}
                disabled={loading}
                className="btn-primary w-full py-3 text-base"
              >
                Clock In
              </button>
            </div>
          ) : (
            <div className="w-full max-w-lg mt-8 space-y-4">
              <div>
                <label className="text-xs text-slate-500 block mb-2 text-left">Quick status</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {QUICK_STATUS.map((btn) => (
                    <button
                      key={btn.value}
                      type="button"
                      onClick={() => action(() => api.setStatus(btn.value))}
                      disabled={loading || entryStatus === btn.value}
                      className={`py-2.5 text-sm font-medium rounded-lg border transition-opacity disabled:opacity-50 ${btn.className}`}
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-500 block mb-1 text-left">Add a note</label>
                <textarea
                  value={newNote}
                  onChange={(e) => { setNewNote(e.target.value); newNoteRef.current = e.target.value; }}
                  placeholder="e.g. Client call with marketing team"
                  rows={2}
                  className="w-full border border-slate-200 dark:border-slate-600 rounded-lg px-3 py-2 text-sm dark:bg-slate-800 resize-none"
                />
                <button
                  onClick={addNote}
                  disabled={loading || !newNote.trim()}
                  className="btn-secondary w-full py-2 mt-2 text-sm"
                >
                  Add
                </button>
              </div>

              <button
                onClick={() => action(() => api.clockOut())}
                disabled={loading}
                className="btn-secondary w-full py-2.5 text-red-600 border-red-200"
              >
                Clock Out
              </button>
            </div>
          )}
        </div>
      </div>

      {savedNote && clockedIn && (
        <div className="card p-4 mb-6 text-sm text-slate-600 dark:text-slate-400 whitespace-pre-line">
          <span className="font-medium text-slate-900 dark:text-white block mb-1">Notes</span>
          {savedNote}
        </div>
      )}

      {productivity && (
        <div className="card p-6">
          <h3 className="font-medium mb-4">Personal Productivity (7 days)</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-center">
            <div>
              <p className="text-2xl font-semibold text-blue-600">{productivity.recentAvgActivity ?? productivity.avgActivity}%</p>
              <p className="text-xs text-slate-500 mt-1">Recent Activity</p>
            </div>
            <div>
              <p className="text-2xl font-semibold">{productivity.totalIdleMin}m</p>
              <p className="text-xs text-slate-500 mt-1">Idle Time</p>
            </div>
            <div>
              <p className="text-2xl font-semibold capitalize">{productivity.currentStatus || '—'}</p>
              <p className="text-xs text-slate-500 mt-1">Current State</p>
            </div>
          </div>
        </div>
      )}

      <div className="mt-6 w-full">
        <TimeAdjustmentRequest />
      </div>
      </PageContent>
    </PageShell>
  );
}
