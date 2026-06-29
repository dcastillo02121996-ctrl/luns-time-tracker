/** Shared time-entry duration helpers. */

function statusStarted(entry) {
  return entry?.statusStartedAt ? new Date(entry.statusStartedAt) : new Date(entry?.clockIn || Date.now());
}

function elapsedSince(entry) {
  if (!entry) return 0;
  return Math.floor((Date.now() - statusStarted(entry)) / 1000);
}

/** Work timer — only counts time while status is "working". */
export function workDurationSec(entry) {
  if (!entry) return 0;
  if (entry.clockOut) return entry.totalWorkSec || 0;

  let sec = entry.totalWorkSec || 0;
  if (entry.status === 'working' || entry.status === 'overtime') {
    sec += elapsedSince(entry);
  }
  return Math.max(0, sec);
}

/** Current non-working status timer (meeting, break, lunch, etc.). */
export function statusDurationSec(entry) {
  if (!entry || entry.clockOut || entry.status === 'working' || entry.status === 'overtime') return 0;
  return elapsedSince(entry);
}

export function calcEntryHours(entry) {
  return workDurationSec(entry) / 3600;
}

/** Accrue elapsed time for the current status into its total field. */
export function accrueStatusTime(active) {
  if (!active) return {};
  const elapsed = elapsedSince(active);
  if (elapsed <= 0) return {};

  const updates = {};
  switch (active.status) {
    case 'working':
    case 'overtime':
      updates.totalWorkSec = (active.totalWorkSec || 0) + elapsed;
      break;
    case 'break':
      updates.totalBreakSec = (active.totalBreakSec || 0) + elapsed;
      break;
    case 'paused':
      updates.totalPauseSec = (active.totalPauseSec || 0) + elapsed;
      break;
    case 'meeting':
      updates.totalMeetingSec = (active.totalMeetingSec || 0) + elapsed;
      break;
    case 'lunch':
      updates.totalLunchSec = (active.totalLunchSec || 0) + elapsed;
      break;
    case 'away':
      updates.totalAwaySec = (active.totalAwaySec || 0) + elapsed;
      break;
    default:
      break;
  }
  return updates;
}

export function applyStatusChange(active, newStatus) {
  return {
    ...accrueStatusTime(active),
    status: newStatus,
    statusStartedAt: new Date(),
    pauseStartedAt: null,
    breakStartedAt: null,
  };
}
