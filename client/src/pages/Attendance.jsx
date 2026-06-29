import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../lib/auth';
import { api, downloadWeeklyPayslipPdf } from '../lib/api';
import PageHeader from '../components/PageHeader';
import DataTable from '../components/DataTable';
import PaginatedTable from '../components/PaginatedTable';
import { usePageSize } from '../lib/usePageSize';
import { useClientPagination, useResetPage } from '../hooks/useClientPagination';
import StatusBadge from '../components/StatusBadge';
import StatCard from '../components/StatCard';
import { usePersistedEmployee } from '../lib/usePersistedEmployee';
import { PageShell, PageToolbar, PageStats, PageMeta, PageContent } from '../components/PageShell';
import {
  centralTodayKey,
  centralDateKey,
  parseCentralDateInput,
  utcFromCentral,
  getZonedParts,
  formatCentralDate,
  formatCentralTime,
  formatCentralPayPeriod,
  formatHoursMinutes,
  formatCentralDayShort,
  TIMEZONE_LABEL,
} from '../lib/datetime';

const STORAGE_KEY = 'px_time_records_employee';
const DATE_KEY = 'px_time_records_date';
const PERIOD_KEY = 'px_attendance_period';

function shiftRefDate(dateKey, period, direction) {
  const p = getZonedParts(parseCentralDateInput(dateKey));
  if (period === 'month') {
    const m = p.month + direction;
    const y = m < 1 ? p.year - 1 : m > 12 ? p.year + 1 : p.year;
    const month = ((m - 1 + 12) % 12) + 1;
    return centralDateKey(utcFromCentral(y, month, 15, 12, 0, 0));
  }
  const days = period === 'day' ? 1 : 7;
  const base = parseCentralDateInput(dateKey);
  return centralDateKey(new Date(base.getTime() + direction * days * 86_400_000));
}

function periodLabel(period, report) {
  if (!report?.periodStart) return '';
  if (period === 'day') return formatCentralDate(report.periodStart, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  if (period === 'week') return formatCentralPayPeriod(new Date(report.periodStart), new Date(report.periodEnd));
  const p = getZonedParts(new Date(report.periodStart));
  return formatCentralDate(report.periodStart, { month: 'long', year: 'numeric' });
}

function entryHours(entry) {
  if (entry.clockOut) {
    const sec = entry.totalWorkSec || 0;
    return sec / 3600;
  }
  const start = entry.statusStartedAt ? new Date(entry.statusStartedAt) : new Date(entry.clockIn);
  let sec = entry.totalWorkSec || 0;
  if (entry.status === 'working') {
    sec += Math.floor((Date.now() - start) / 1000);
  }
  return sec / 3600;
}

export default function Attendance() {
  const { user } = useAuth();
  const isAdmin = ['admin', 'manager'].includes(user?.role);
  const [employees, setEmployees] = useState([]);
  const [selectedUser, selectUser] = usePersistedEmployee(STORAGE_KEY);
  const [period, setPeriodState] = usePersistedEmployee(PERIOD_KEY);
  const periodValue = period || 'week';
  const setPeriod = (p) => setPeriodState(p);
  const [refDate, setRefDateState] = useState(() => {
    try { return localStorage.getItem(DATE_KEY) || centralTodayKey(); } catch { return centralTodayKey(); }
  });
  const [report, setReport] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = usePageSize();

  const userId = isAdmin && selectedUser ? selectedUser : undefined;

  const setRefDate = (d) => {
    setRefDateState(d);
    try { localStorage.setItem(DATE_KEY, d); } catch { /* ignore */ }
  };

  useEffect(() => {
    if (isAdmin) api.employees().then(setEmployees).catch(console.error);
  }, [isAdmin]);

  const load = useCallback(() => {
    setLoading(true);
    const params = { period: periodValue, date: refDate };
    if (periodValue === 'week') params.weekStart = refDate;
    return api.attendanceSummary(userId, params)
      .then(setReport)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [selectedUser, periodValue, refDate, userId]);

  useEffect(() => { load(); }, [load]);

  const downloadPdf = async () => {
    setDownloading(true);
    try {
      await downloadWeeklyPayslipPdf(userId, refDate);
    } catch (e) {
      alert(e.message);
    } finally {
      setDownloading(false);
    }
  };

  const entries = report?.entries || [];
  const filterKey = `${userId}|${refDate}|${periodValue}|${pageSize}`;
  useResetPage(setPage, filterKey);
  const { slice, total } = useClientPagination(entries, page, pageSize);

  const s = report?.summary;

  const columns = [
    { key: 'date', label: 'Date', render: (r) => formatCentralDayShort(r.clockIn) },
    { key: 'in', label: 'Clock In', render: (r) => formatCentralTime(r.clockIn) },
    { key: 'out', label: 'Clock Out', render: (r) => (r.clockOut ? formatCentralTime(r.clockOut) : '—') },
    { key: 'paid', label: 'Paid Hrs', render: (r) => formatHoursMinutes(entryHours(r)) },
    { key: 'break', label: 'Break', render: (r) => `${Math.round((r.totalBreakSec || 0) / 60)}m` },
    { key: 'lunch', label: 'Lunch', render: (r) => `${Math.round((r.totalLunchSec || 0) / 60)}m` },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.clockOut ? 'offline' : r.status} /> },
    { key: 'project', label: 'Project', render: (r) => r.project?.name || '—' },
    { key: 'note', label: 'Note', render: (r) => (r.note || '—').slice(0, 50) },
  ];

  const dailyColumns = [
    { key: 'day', label: 'Day', render: (r) => formatCentralDayShort(parseCentralDateInput(r.date)) },
    { key: 'hours', label: 'Paid Hours', render: (r) => r.paidLabel || formatHoursMinutes(r.hours) },
    { key: 'ot', label: 'Daily OT', render: (r) => r.otLabel || (r.overtime > 0 ? formatHoursMinutes(r.overtime) : '—') },
    { key: 'break', label: 'Break', render: (r) => `${Math.round(r.breakMin || 0)}m` },
    { key: 'lunch', label: 'Lunch', render: (r) => `${Math.round(r.lunchMin || 0)}m` },
  ];

  return (
    <PageShell>
      <PageHeader
        title="Time Records"
        subtitle={`Clock history, breaks, overtime, and weekly payroll export · ${TIMEZONE_LABEL}`}
        actions={periodValue === 'week' ? (
          <button onClick={downloadPdf} disabled={downloading} className="btn-primary text-sm">
            {downloading ? 'Generating…' : 'Download Weekly PDF'}
          </button>
        ) : null}
      />

      <PageToolbar>
        {isAdmin && (
          <div className="flex-1 min-w-[200px]">
            <label className="text-xs text-slate-500 block mb-1">Employee</label>
            <select
              value={selectedUser}
              onChange={(e) => selectUser(e.target.value)}
              className="w-full border rounded-lg px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600"
            >
              <option value="">My records</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>{e.name}{e.jobTitle ? ` — ${e.jobTitle}` : ''}</option>
              ))}
            </select>
          </div>
        )}
        <div>
          <label className="text-xs text-slate-500 block mb-1">View</label>
          <select
            value={periodValue}
            onChange={(e) => setPeriod(e.target.value)}
            className="border rounded-lg px-3 py-2 text-sm dark:bg-slate-800 dark:border-slate-600"
          >
            <option value="day">Day</option>
            <option value="week">Week</option>
            <option value="month">Month</option>
          </select>
        </div>
        <div>
          <label className="text-xs text-slate-500 block mb-1">
            {periodValue === 'day' ? 'Date' : periodValue === 'week' ? 'Week of' : 'Month'}
          </label>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setRefDate(shiftRefDate(refDate, periodValue, -1))}
              className="btn-secondary px-2.5 py-2 text-sm"
              aria-label="Previous"
            >
              ‹
            </button>
            <input
              type="date"
              value={refDate}
              onChange={(e) => setRefDate(e.target.value || centralTodayKey())}
              className="border rounded-lg px-2 py-2 text-sm dark:bg-slate-800 dark:border-slate-600"
            />
            <button
              type="button"
              onClick={() => setRefDate(shiftRefDate(refDate, periodValue, 1))}
              className="btn-secondary px-2.5 py-2 text-sm"
              aria-label="Next"
            >
              ›
            </button>
            <button
              type="button"
              onClick={() => setRefDate(centralTodayKey())}
              className="btn-secondary px-2.5 py-2 text-xs whitespace-nowrap"
            >
              Today
            </button>
          </div>
        </div>
      </PageToolbar>

      {s && (
        <PageStats cols={6}>
          <StatCard label="Paid Hours" value={s.paidLabel || `${s.totalHours}h`} accent="blue" />
          <StatCard label="Overtime" value={formatHoursMinutes(s.overtime)} accent="purple" />
          <StatCard label="Break" value={formatHoursMinutes(s.breakHours)} accent="amber" />
          <StatCard label="Lunch" value={formatHoursMinutes(s.lunchHours)} accent="amber" />
          <StatCard label="Days Worked" value={s.daysWorked} accent="green" />
          <StatCard label="Shifts" value={s.completedShifts ?? s.sessions} accent="blue" />
        </PageStats>
      )}

      {report?.user && (
        <PageMeta>
          <span className="font-medium text-slate-700 dark:text-slate-300">{report.user.name}</span>
          {report.user.jobTitle ? ` · ${report.user.jobTitle}` : ''}
          {' · '}{periodLabel(periodValue, report)}
          {loading && <span className="text-slate-400 ml-2">Updating…</span>}
        </PageMeta>
      )}

      <PageContent>
        {periodValue === 'week' && (report?.daily?.length > 0) && (
          <div className="mb-6">
            <h3 className="text-sm font-medium text-slate-700 dark:text-slate-200 mb-3">Daily totals</h3>
            <DataTable columns={dailyColumns} rows={report.daily} emptyMessage="" scrollable maxHeight={280} />
          </div>
        )}
        <h3 className="text-sm font-medium text-slate-700 dark:text-slate-200 mb-3">Shift detail</h3>
        <PaginatedTable
          columns={columns}
          rows={slice}
          total={total}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(n) => { setPageSize(n); setPage(1); }}
          emptyMessage="No time records for this period."
        />
      </PageContent>
    </PageShell>
  );
}
