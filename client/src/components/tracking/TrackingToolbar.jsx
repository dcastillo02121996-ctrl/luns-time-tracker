import { centralTodayKey, formatCentralDate, parseCentralDateInput, TIMEZONE_LABEL } from '../../lib/datetime';
import { useTracking } from './TrackingContext';

export default function TrackingToolbar() {
  const {
    selectedUser,
    selectUser,
    dateFrom,
    dateTo,
    setDateFrom,
    setDateTo,
    shiftRange,
    employees,
    showEmployeeFilter,
    showDateRange,
  } = useTracking();

  const today = centralTodayKey();
  const rangeLabel = dateFrom === dateTo
    ? formatCentralDate(parseCentralDateInput(dateFrom), { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
    : `${formatCentralDate(parseCentralDateInput(dateFrom), { month: 'short', day: 'numeric' })} – ${formatCentralDate(parseCentralDateInput(dateTo), { month: 'short', day: 'numeric', year: 'numeric' })}`;

  return (
    <div className="tracking-toolbar border-b border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col lg:flex-row lg:items-end gap-4">
        {showDateRange && (
          <div className="flex-1 min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Date range · {TIMEZONE_LABEL}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => shiftRange(-1)} className="tracking-cal-btn" aria-label="Previous day">
                ‹
              </button>
              <input
                type="date"
                value={dateFrom}
                max={dateTo || today}
                onChange={(e) => setDateFrom(e.target.value)}
                className="tracking-date-input"
              />
              <span className="text-slate-400 text-sm px-1">to</span>
              <input
                type="date"
                value={dateTo}
                min={dateFrom}
                max={today}
                onChange={(e) => setDateTo(e.target.value)}
                className="tracking-date-input"
              />
              <button type="button" onClick={() => shiftRange(1)} className="tracking-cal-btn" aria-label="Next day">
                ›
              </button>
              <button
                type="button"
                onClick={() => { setDateFrom(today); setDateTo(today); }}
                className="tracking-today-btn"
              >
                Today
              </button>
            </div>
            <p className="text-xs text-slate-500 mt-1.5">{rangeLabel}</p>
          </div>
        )}

        {showEmployeeFilter && (
          <div className="w-full lg:w-72 shrink-0">
            <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 block mb-2">
              Employee
            </label>
            <select
              value={selectedUser}
              onChange={(e) => selectUser(e.target.value)}
              className="tracking-select w-full"
            >
              <option value="">Select employee…</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}{e.jobTitle ? ` · ${e.jobTitle}` : ''}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
    </div>
  );
}
