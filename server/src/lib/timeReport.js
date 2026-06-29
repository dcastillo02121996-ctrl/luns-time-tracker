import { calcEntryHours } from './timeCalc.js';
import { centralDateKey } from './datetime.js';

export const OT_DAILY_HOURS = 8;
export const OT_WEEKLY_HOURS = 40;

export function formatHoursMinutes(hours) {
  const totalMin = Math.round((hours || 0) * 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function overtimeForPeriod(totalHours, period = 'week') {
  const threshold = period === 'day' ? OT_DAILY_HOURS : period === 'month' ? 160 : OT_WEEKLY_HOURS;
  return Math.round(Math.max(0, totalHours - threshold) * 100) / 100;
}

/** Aggregate time entries into daily buckets and summary totals. */
export function aggregateTimeEntries(entries, { period = 'week' } = {}) {
  const dailyMap = {};
  let totalHours = 0;
  let breakHours = 0;
  let lunchHours = 0;
  let completedShifts = 0;

  for (const e of entries) {
    const hrs = calcEntryHours(e);
    totalHours += hrs;
    breakHours += (e.totalBreakSec || 0) / 3600;
    lunchHours += (e.totalLunchSec || 0) / 3600;
    if (e.clockOut) completedShifts += 1;

    const key = centralDateKey(e.clockIn);
    if (!dailyMap[key]) {
      dailyMap[key] = { date: key, hours: 0, breakMin: 0, lunchMin: 0, entries: [] };
    }
    dailyMap[key].hours += hrs;
    dailyMap[key].breakMin += (e.totalBreakSec || 0) / 60;
    dailyMap[key].lunchMin += (e.totalLunchSec || 0) / 60;
    dailyMap[key].entries.push(e);
  }

  const daily = Object.values(dailyMap)
    .map((d) => ({
      ...d,
      hours: Math.round(d.hours * 100) / 100,
      overtime: Math.round(Math.max(0, d.hours - OT_DAILY_HOURS) * 100) / 100,
      paidLabel: formatHoursMinutes(d.hours),
      otLabel: d.hours > OT_DAILY_HOURS ? formatHoursMinutes(d.hours - OT_DAILY_HOURS) : '-',
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const roundedTotal = Math.round(totalHours * 100) / 100;

  return {
    daily,
    totals: {
      totalHours: roundedTotal,
      paidLabel: formatHoursMinutes(roundedTotal),
      breakHours: Math.round(breakHours * 100) / 100,
      lunchHours: Math.round(lunchHours * 100) / 100,
      overtime: overtimeForPeriod(roundedTotal, period),
      dailyOvertime: Math.round(daily.reduce((s, d) => s + d.overtime, 0) * 100) / 100,
      daysWorked: daily.length,
      completedShifts,
      sessions: entries.length,
    },
  };
}
