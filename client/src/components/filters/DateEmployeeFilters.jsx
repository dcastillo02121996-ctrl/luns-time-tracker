import { centralTodayKey, formatCentralDate, parseCentralDateInput, TIMEZONE_LABEL } from '../../lib/datetime';

/** GHL-style date range + employee filters (compact, right-aligned option). */
export default function DateEmployeeFilters({
  dateFrom,
  dateTo,
  onDateFrom,
  onDateTo,
  onShiftRange,
  onToday,
  selectedUser,
  onSelectUser,
  employees = [],
  showDateRange = true,
  showEmployee = true,
  align = 'left',
  employeeLabel = 'Employee',
  className = '',
}) {
  const today = centralTodayKey();
  const rangeLabel = dateFrom && dateTo
    ? (dateFrom === dateTo
      ? formatCentralDate(parseCentralDateInput(dateFrom), { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
      : `${formatCentralDate(parseCentralDateInput(dateFrom), { month: 'short', day: 'numeric' })} – ${formatCentralDate(parseCentralDateInput(dateTo), { month: 'short', day: 'numeric', year: 'numeric' })}`)
    : '';

  return (
    <div className={`ghl-filter-panel ${align === 'right' ? 'ghl-filter-panel-right' : ''} ${className}`}>
      {showDateRange && dateFrom != null && (
        <div className="ghl-filter-block">
          <p className="ghl-filter-label">Date range · {TIMEZONE_LABEL}</p>
          <div className="ghl-filter-row">
            <button type="button" onClick={() => onShiftRange?.(-1)} className="ghl-filter-btn" aria-label="Previous">‹</button>
            <input
              type="date"
              value={dateFrom}
              max={dateTo || today}
              onChange={(e) => onDateFrom(e.target.value)}
              className="ghl-filter-input"
            />
            <span className="ghl-filter-to">to</span>
            <input
              type="date"
              value={dateTo}
              min={dateFrom}
              max={today}
              onChange={(e) => onDateTo(e.target.value)}
              className="ghl-filter-input"
            />
            <button type="button" onClick={() => onShiftRange?.(1)} className="ghl-filter-btn" aria-label="Next">›</button>
            <button type="button" onClick={onToday} className="ghl-filter-btn ghl-filter-today">Today</button>
          </div>
          {rangeLabel && <p className="ghl-filter-hint">{rangeLabel}</p>}
        </div>
      )}

      {showEmployee && (
        <div className="ghl-filter-block ghl-filter-employee">
          <label className="ghl-filter-label">{employeeLabel}</label>
          <select
            value={selectedUser}
            onChange={(e) => onSelectUser(e.target.value)}
            className="ghl-filter-select"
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
  );
}
