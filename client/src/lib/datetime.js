export const TIMEZONE = 'America/Chicago';
export const TIMEZONE_LABEL = 'US Central Time';

const WEEKDAYS = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export function getZonedParts(date, timeZone = TIMEZONE) {
  const d = date instanceof Date ? date : new Date(date);
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = Object.fromEntries(
    formatter.formatToParts(d).filter((p) => p.type !== 'literal').map((p) => [p.type, p.value])
  );
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    weekday: parts.weekday,
    hour: Number(parts.hour === '24' ? '0' : parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

export function utcFromCentral(year, month, day, hour = 0, minute = 0, second = 0) {
  let utc = Date.UTC(year, month - 1, day, hour + 6, minute, second);
  for (let i = 0; i < 24; i++) {
    const p = getZonedParts(new Date(utc));
    if (
      p.year === year && p.month === month && p.day === day
      && p.hour === hour && p.minute === minute && p.second === second
    ) {
      return new Date(utc);
    }
    if (p.year !== year || p.month !== month || p.day !== day) {
      utc += Date.UTC(year, month - 1, day) - Date.UTC(p.year, p.month - 1, p.day);
      continue;
    }
    utc += (hour - p.hour) * 3_600_000 + (minute - p.minute) * 60_000 + (second - p.second) * 1_000;
  }
  return new Date(utc);
}

export function centralDateKey(date = new Date()) {
  const p = getZonedParts(date);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

export function centralStartOfDay(date = new Date()) {
  const p = getZonedParts(date);
  return utcFromCentral(p.year, p.month, p.day, 0, 0, 0);
}

export function centralEndOfDay(date = new Date()) {
  return new Date(centralStartOfDay(date).getTime() + 86_400_000);
}

export function centralWeekRange(ref = new Date()) {
  const p = getZonedParts(ref);
  const dayNum = WEEKDAYS[p.weekday] ?? 0;
  const mondayOffset = (dayNum + 6) % 7;
  const start = new Date(centralStartOfDay(ref).getTime() - mondayOffset * 86_400_000);
  const end = new Date(start.getTime() + 7 * 86_400_000);
  return { start, end };
}

export function centralMonthStart(ref = new Date()) {
  const p = getZonedParts(ref);
  return utcFromCentral(p.year, p.month, 1, 0, 0, 0);
}

export function centralPeriodRange(period = 'week', ref = new Date()) {
  if (period === 'day') {
    const start = centralStartOfDay(ref);
    return { start, end: new Date(start.getTime() + 86_400_000) };
  }
  if (period === 'month') {
    const p = getZonedParts(ref);
    const start = utcFromCentral(p.year, p.month, 1, 0, 0, 0);
    const nextMonth = p.month === 12 ? 1 : p.month + 1;
    const nextYear = p.month === 12 ? p.year + 1 : p.year;
    const end = utcFromCentral(nextYear, nextMonth, 1, 0, 0, 0);
    return { start, end };
  }
  return centralWeekRange(ref);
}

export function centralTodayKey() {
  return centralDateKey(new Date());
}

const fmtDefaults = { timeZone: TIMEZONE };

export function formatCentralDateTime(date, options = {}) {
  if (!date) return '—';
  return new Date(date).toLocaleString('en-US', { ...fmtDefaults, ...options });
}

export function formatCentralDate(date, options = {}) {
  if (!date) return '—';
  return new Date(date).toLocaleDateString('en-US', { ...fmtDefaults, ...options });
}

export function formatCentralTime(date, options = {}) {
  if (!date) return '—';
  return new Date(date).toLocaleTimeString('en-US', {
    ...fmtDefaults,
    hour: '2-digit',
    minute: '2-digit',
    ...options,
  });
}

export function formatCentralDateLong(date) {
  return formatCentralDate(date, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}

export function formatCentralDateShort(date) {
  return formatCentralDate(date, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatCentralDateMedium(date) {
  return formatCentralDate(date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatCentralMonthDayTime(date) {
  return formatCentralDateTime(date, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function formatCentralDayShort(date) {
  return formatCentralDate(date, { weekday: 'short', day: 'numeric', month: 'short' });
}

export function formatCentralTimeWithSeconds(date) {
  return formatCentralTime(date, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function formatHoursMinutes(hours) {
  const totalMin = Math.round((hours || 0) * 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatCentralPayPeriod(start, endExclusive) {
  const end = new Date(endExclusive.getTime() - 86_400_000);
  const fmt = (d) => formatCentralDate(d, { month: '2-digit', day: '2-digit', year: 'numeric' });
  return `${fmt(start)} to ${fmt(end)} (Mon-Sun)`;
}

export function parseCentralDateInput(dateStr) {
  if (!dateStr) return new Date();
  const [y, m, d] = dateStr.split('-').map(Number);
  return utcFromCentral(y, m, d, 12, 0, 0);
}

/** Value for `<input type="datetime-local">` in US Central. */
export function toCentralDatetimeInput(date) {
  if (!date) return '';
  const p = getZonedParts(date);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}T${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
}

/** Parse `<input type="datetime-local">` as US Central → UTC Date. */
export function fromCentralDatetimeInput(value) {
  if (!value) return null;
  const [datePart, timePart] = value.split('T');
  const [y, m, d] = datePart.split('-').map(Number);
  const [h, min] = (timePart || '00:00').split(':').map(Number);
  return utcFromCentral(y, m, d, h, min, 0);
}
