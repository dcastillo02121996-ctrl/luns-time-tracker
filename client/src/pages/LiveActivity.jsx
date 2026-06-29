import { useState, useEffect, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';
import { api, getToken, getApiBase } from '../lib/api';
import StatusBadge from '../components/StatusBadge';
import PaginatedTable from '../components/PaginatedTable';
import DateEmployeeFilters from '../components/filters/DateEmployeeFilters';
import { PageEmpty } from '../components/PageShell';
import { useTracking } from '../components/tracking/TrackingContext';
import { useClientPagination, useResetPage } from '../hooks/useClientPagination';
import {
  formatCentralDateMedium,
  formatCentralTime,
  parseCentralDateInput,
  TIMEZONE_LABEL,
} from '../lib/datetime';

function fmtMin(min) {
  if (!min) return '0m';
  if (min < 60) return `${min}m`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

function activityLevel(pct) {
  if (pct <= 10) return { label: 'Idle', color: 'text-amber-600', bar: 'bg-amber-400', badge: 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300' };
  if (pct >= 70) return { label: 'Active', color: 'text-emerald-600', bar: 'bg-emerald-500', badge: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300' };
  if (pct >= 40) return { label: 'Moderate', color: 'text-blue-600', bar: 'bg-blue-500', badge: 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300' };
  return { label: 'Low', color: 'text-orange-600', bar: 'bg-orange-400', badge: 'bg-orange-50 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300' };
}

function SummaryPanel({ workingMin, idleMin }) {
  const total = workingMin + idleMin;
  const workPct = total > 0 ? Math.round((workingMin / total) * 100) : 0;
  const idlePct = total > 0 ? 100 - workPct : 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 p-4 text-center">
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 uppercase tracking-wide">Working</p>
          <p className="text-2xl font-bold text-emerald-800 dark:text-emerald-300 mt-1">{fmtMin(workingMin)}</p>
          <p className="text-xs text-emerald-600/80 mt-0.5">{workPct}% of tracked</p>
        </div>
        <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/30 p-4 text-center">
          <p className="text-xs font-medium text-amber-700 dark:text-amber-400 uppercase tracking-wide">Idle</p>
          <p className="text-2xl font-bold text-amber-800 dark:text-amber-300 mt-1">{fmtMin(idleMin)}</p>
          <p className="text-xs text-amber-600/80 mt-0.5">{idlePct}% of tracked</p>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-600 bg-slate-50/60 dark:bg-slate-800/40 p-4 text-center">
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">Total Tracked</p>
          <p className="text-2xl font-bold text-slate-800 dark:text-slate-200 mt-1">{fmtMin(total)}</p>
          <p className="text-xs text-slate-400 mt-0.5">Activity monitoring</p>
        </div>
      </div>
    </div>
  );
}

const FEED_LABELS = {
  interval: 'Activity update',
  app: 'App switched',
  website: 'Website visited',
  idle: 'Idle detected',
};

export default function LiveActivity() {
  const { selectedUser, reportDate, pageSize, setPageSize, employees, dateFrom, dateTo, setDateFrom, setDateTo, shiftRange, setToday, selectUser, showDateRange, showEmployeeFilter } = useTracking();
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [feed, setFeed] = useState([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => {
    if (!selectedUser) return Promise.resolve();
    return api.liveActivity(selectedUser, { date: reportDate || undefined }).then(setData).catch(console.error);
  }, [selectedUser, reportDate]);

  useEffect(() => {
    if (!selectedUser) {
      setData(null);
      setFeed([]);
      return undefined;
    }
    load();
    const interval = setInterval(load, 30000);
    const socket = io(getApiBase(), { auth: { token: getToken() } });

    const push = (type, payload) => {
      if (payload.userId !== selectedUser) return;
      setFeed((prev) => [{ id: Date.now() + Math.random(), type, time: new Date() }, ...prev].slice(0, 40));
      load();
    };

    socket.on('activity:interval', (p) => push('interval', p));
    socket.on('activity:app', (p) => push('app', p));
    socket.on('activity:website', (p) => push('website', p));
    socket.on('activity:idle', (p) => push('idle', p));

    return () => { clearInterval(interval); socket.disconnect(); };
  }, [selectedUser, load]);

  useResetPage(setPage, `${selectedUser}|${reportDate}|${pageSize}`);

  const intervals = data?.intervals || [];
  const { slice, total, safePage } = useClientPagination(intervals, page, pageSize);

  useEffect(() => {
    if (safePage !== page) setPage(safePage);
  }, [safePage, page]);

  const summary = data?.daySummary || { workingMin: 0, idleMin: 0, totalMin: 0 };
  const employee = employees.find((e) => e.id === selectedUser);
  const session = data?.sessionStatus;
  const isClockedIn = session?.clockedIn ?? (data?.clockedIn?.length ?? 0) > 0;
  const displayStatus = session?.displayStatus || (isClockedIn ? 'working' : 'offline');
  const entryStatus = session?.entryStatus || 'offline';
  const statusSince = session?.statusStartedAt ? formatCentralTime(session.statusStartedAt) : null;
  const periodLabel = reportDate
    ? formatCentralDateMedium(parseCentralDateInput(reportDate))
    : 'Last 24 hours';

  const refresh = async () => {
    setRefreshing(true);
    try { await load(); } finally { setRefreshing(false); }
  };

  const intervalColumns = [
    {
      key: 'time',
      label: 'Time block',
      render: (item) => {
        const start = new Date(item.startTime);
        const end = new Date(item.endTime);
        const durMin = Math.max(1, Math.round((end - start) / 60000));
        return (
          <div>
            <p className="font-medium tabular-nums">{formatCentralTime(start)} – {formatCentralTime(end)}</p>
            <p className="text-xs text-slate-400">{durMin} min</p>
          </div>
        );
      },
    },
    {
      key: 'activity',
      label: 'Activity',
      render: (item) => {
        const pct = Math.round(item.activityPct);
        const level = activityLevel(pct);
        return (
          <div className="flex items-center gap-2 min-w-[8rem]">
            <div className="flex-1 h-2 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
              <div className={`h-full rounded-full ${level.bar}`} style={{ width: `${Math.min(100, pct <= 10 ? 100 : pct)}%` }} />
            </div>
            <span className={`text-xs font-semibold ${level.color}`}>{pct <= 10 ? 'Idle' : `${pct}%`}</span>
          </div>
        );
      },
    },
    {
      key: 'level',
      label: 'Level',
      render: (item) => {
        const level = activityLevel(Math.round(item.activityPct));
        return <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${level.badge}`}>{level.label}</span>;
      },
    },
  ];

  if (!selectedUser) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2">
          <PageEmpty>Select an employee in the filters on the right to view live activity.</PageEmpty>
        </div>
        <div className="space-y-4">
          <DateEmployeeFilters
            align="right"
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFrom={setDateFrom}
            onDateTo={setDateTo}
            onShiftRange={shiftRange}
            onToday={setToday}
            selectedUser={selectedUser}
            onSelectUser={selectUser}
            employees={employees}
            showDateRange={showDateRange}
            showEmployee={showEmployeeFilter}
          />
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{employee?.name}</h2>
          <p className="text-sm text-slate-500">{periodLabel} · {TIMEZONE_LABEL}</p>
        </div>
        <div className="flex items-center gap-2">
          {isClockedIn ? <StatusBadge status={displayStatus} /> : <StatusBadge status="offline" />}
          <button type="button" onClick={refresh} disabled={refreshing} className="btn-secondary text-sm">
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </div>

      {entryStatus !== displayStatus && statusSince && (
        <p className="text-xs text-slate-400 mb-4">Set to {entryStatus} since {statusSince}</p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 w-full">
        <div className="lg:col-span-2 space-y-5">
          <div className="card p-5">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-white mb-4">Daily Summary</h3>
            <SummaryPanel workingMin={summary.workingMin} idleMin={summary.idleMin} />
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-800 dark:text-white mb-3">Activity Intervals</h3>
            <PaginatedTable
              columns={intervalColumns}
              rows={slice}
              total={total}
              page={page}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={(n) => { setPageSize(n); setPage(1); }}
              emptyMessage="No activity data for this period."
            />
          </div>
        </div>

        <div className="space-y-4 lg:sticky lg:top-4 lg:self-start">
          <DateEmployeeFilters
            align="right"
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFrom={setDateFrom}
            onDateTo={setDateTo}
            onShiftRange={shiftRange}
            onToday={setToday}
            selectedUser={selectedUser}
            onSelectUser={selectUser}
            employees={employees}
            showDateRange={showDateRange}
            showEmployee={showEmployeeFilter}
          />
          <div className="card p-5 flex flex-col max-h-[calc(100vh-14rem)]">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-white mb-1">Live Feed</h3>
            <p className="text-xs text-slate-400 mb-4">Real-time events</p>
            <div className="flex-1 overflow-y-auto space-y-2 min-h-[10rem]">
              {feed.length === 0 ? (
                <p className="text-slate-400 text-sm py-6 text-center">Waiting for events…</p>
              ) : (
                feed.map((f) => (
                  <div key={f.id} className="flex items-start gap-3 text-sm py-2 px-3 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                    <span className="text-[10px] text-slate-400 tabular-nums shrink-0 mt-0.5">{formatCentralTime(f.time)}</span>
                    <span className="text-slate-600 dark:text-slate-300">{FEED_LABELS[f.type] || f.type}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
