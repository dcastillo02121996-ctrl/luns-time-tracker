import { useState, useEffect, useCallback } from 'react';
import { api } from '../lib/api';
import PaginatedTable from '../components/PaginatedTable';
import DateEmployeeFilters from '../components/filters/DateEmployeeFilters';
import { PageEmpty } from '../components/PageShell';
import { useTracking } from '../components/tracking/TrackingContext';
import { useClientPagination, useResetPage } from '../hooks/useClientPagination';
import {
  formatCentralDateLong,
  formatCentralDateTime,
  parseCentralDateInput,
  TIMEZONE_LABEL,
} from '../lib/datetime';

function fmtMin(sec) {
  const m = Math.round((sec || 0) / 60);
  return `${m} min`;
}

function UsageBar({ label, minutes, maxMinutes, color }) {
  const pct = maxMinutes > 0 ? Math.round((minutes / maxMinutes) * 100) : 0;
  return (
    <div className="flex items-center gap-3 py-2">
      <span className="text-sm w-40 truncate text-slate-700 dark:text-slate-200" title={label}>{label}</span>
      <div className="flex-1 h-6 bg-slate-100 dark:bg-slate-700 rounded overflow-hidden">
        <div className={`h-full ${color} rounded`} style={{ width: `${Math.max(pct, minutes > 0 ? 4 : 0)}%` }} />
      </div>
      <span className="text-xs text-slate-500 w-16 text-right tabular-nums">{minutes} min</span>
    </div>
  );
}

export default function ApplicationUsage() {
  const {
    selectedUser, selectUser, reportDate, dateFrom, dateTo,
    setDateFrom, setDateTo, shiftRange, setToday,
    pageSize, setPageSize, employees,
  } = useTracking();
  const [appPage, setAppPage] = useState(1);
  const [webPage, setWebPage] = useState(1);
  const [appLimit, setAppLimit] = useState(50);
  const [data, setData] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => {
    if (!selectedUser) {
      setData(null);
      return Promise.resolve();
    }
    return api.usageReport(selectedUser, { date: reportDate, appLimit }).then(setData).catch(console.error);
  }, [selectedUser, reportDate, appLimit]);

  useEffect(() => {
    load();
  }, [load]);

  const filterKey = `${selectedUser}|${reportDate}|${pageSize}`;
  useResetPage(setAppPage, filterKey);
  useResetPage(setWebPage, filterKey);

  const apps = data?.apps || [];
  const websites = data?.websites || [];
  const appPaginated = useClientPagination(apps, appPage, pageSize);
  const webPaginated = useClientPagination(websites, webPage, pageSize);

  const totals = data?.totals || {};
  const appSummary = data?.appSummary || [];
  const siteSummary = data?.siteSummary || [];
  const maxAppMin = appSummary[0] ? Math.round(appSummary[0].durationSec / 60) : 1;
  const maxSiteMin = siteSummary[0] ? Math.round(siteSummary[0].durationSec / 60) : 1;
  const employee = data?.user || employees.find((e) => e.id === selectedUser);
  const dateLabel = reportDate
    ? formatCentralDateLong(parseCentralDateInput(reportDate))
    : 'Today';

  const refresh = async () => {
    setRefreshing(true);
    try { await load(); } finally { setRefreshing(false); }
  };

  if (!selectedUser) {
    return (
      <>
        <div className="flex justify-end mb-4">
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
          />
        </div>
        <PageEmpty>Select an employee to view app and web usage.</PageEmpty>
      </>
    );
  }

  return (
    <>
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 mb-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">App & Web Usage</h2>
          <p className="text-sm text-slate-500">
            {employee?.name} · {dateLabel} · {TIMEZONE_LABEL}
          </p>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-start gap-3 shrink-0">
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
          />
          <button type="button" onClick={refresh} disabled={refreshing} className="btn-secondary text-sm py-2 px-4 self-end">
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-5 w-full">
        {[
          { label: 'App Time', value: `${totals.appMinutes ?? 0} min` },
          { label: 'Web Time', value: `${totals.webMinutes ?? 0} min` },
          { label: 'Applications', value: totals.uniqueApps ?? 0 },
          { label: 'Websites', value: totals.uniqueSites ?? 0 },
          { label: 'Top App', value: totals.topApp || '—' },
        ].map((s) => (
          <div key={s.label} className="card p-4 text-center">
            <p className="text-xs text-slate-500 uppercase tracking-wide">{s.label}</p>
            <p className="text-lg font-semibold mt-1 truncate" title={String(s.value)}>{s.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div className="card p-6">
          <h3 className="font-semibold text-slate-800 dark:text-white mb-4">Top Applications</h3>
          {appSummary.length === 0 ? (
            <p className="text-slate-400 text-sm">No application usage for this date.</p>
          ) : (
            appSummary.slice(0, 10).map((a) => (
              <UsageBar
                key={a.appName}
                label={a.appName}
                minutes={Math.round(a.durationSec / 60)}
                maxMinutes={maxAppMin}
                color="bg-blue-600"
              />
            ))
          )}
        </div>
        <div className="card p-6">
          <h3 className="font-semibold text-slate-800 dark:text-white mb-4">Top Websites</h3>
          {siteSummary.length === 0 ? (
            <p className="text-slate-400 text-sm">No website usage for this date.</p>
          ) : (
            siteSummary.slice(0, 10).map((w) => (
              <UsageBar
                key={w.domain}
                label={w.domain}
                minutes={Math.round(w.durationSec / 60)}
                maxMinutes={maxSiteMin}
                color="bg-violet-600"
              />
            ))
          )}
        </div>
      </div>

      <div className="mb-6">
        <h3 className="font-semibold mb-3 text-slate-800 dark:text-white">Application Sessions</h3>
        <PaginatedTable
          columns={[
            { key: 'app', label: 'Application', render: (r) => r.appName },
            { key: 'title', label: 'Window Title', render: (r) => (r.windowTitle || '—').slice(0, 80) },
            { key: 'dur', label: 'Duration', render: (r) => fmtMin(r.durationSec) },
            { key: 'start', label: 'Started', render: (r) => formatCentralDateTime(r.startTime) },
            { key: 'end', label: 'Ended', render: (r) => (r.endTime ? formatCentralDateTime(r.endTime) : '—') },
          ]}
          rows={appPaginated.slice}
          total={appPaginated.total}
          page={appPage}
          pageSize={pageSize}
          onPageChange={setAppPage}
          onPageSizeChange={(n) => { setPageSize(n); setAppPage(1); setWebPage(1); }}
          emptyMessage="No application sessions recorded."
        />
      </div>

      <div>
        <h3 className="font-semibold mb-3 text-slate-800 dark:text-white">Website Sessions</h3>
        <PaginatedTable
          columns={[
            { key: 'domain', label: 'Domain', render: (r) => r.domain },
            { key: 'page', label: 'Page', render: (r) => (r.pageTitle || '—').slice(0, 80) },
            { key: 'dur', label: 'Duration', render: (r) => fmtMin(r.durationSec) },
            { key: 'start', label: 'Started', render: (r) => formatCentralDateTime(r.startTime) },
          ]}
          rows={webPaginated.slice}
          total={webPaginated.total}
          page={webPage}
          pageSize={pageSize}
          onPageChange={setWebPage}
          onPageSizeChange={(n) => { setPageSize(n); setAppPage(1); setWebPage(1); }}
          emptyMessage="No website sessions recorded."
        />
      </div>
    </>
  );
}
