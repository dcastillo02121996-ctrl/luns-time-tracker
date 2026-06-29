function clampRange(startMs, endMs, boundStart, boundEnd) {
  const s = Math.max(startMs, boundStart);
  const e = Math.min(endMs, boundEnd);
  return e > s ? { s, e, sec: (e - s) / 1000 } : null;
}

/**
 * Working vs idle from activity intervals (10-min monitoring blocks).
 * Each interval's activityPct reflects that whole block — most accurate source.
 * Idle periods are NOT overlaid here (open-ended idle rows were zeroing out working time).
 */
export function calcIntervalSummary(intervals, startBound, endBound) {
  const boundStart = new Date(startBound).getTime();
  const boundEnd = new Date(endBound).getTime();
  let workingSec = 0;
  let idleSec = 0;

  for (const i of intervals) {
    const clamped = clampRange(
      new Date(i.startTime).getTime(),
      new Date(i.endTime).getTime(),
      boundStart,
      boundEnd,
    );
    if (!clamped) continue;

    if (i.activityPct <= 10) idleSec += clamped.sec;
    else workingSec += clamped.sec;
  }

  const workingMin = Math.round(workingSec / 60);
  const idleMin = Math.round(idleSec / 60);

  return {
    workingMin,
    idleMin,
    totalMin: workingMin + idleMin,
  };
}

/** @deprecated Use calcIntervalSummary — kept for compatibility */
export function calcMinuteSummary(idles, intervals, startBound, endBound) {
  return calcIntervalSummary(intervals, startBound, endBound);
}

export function calcIdleMinutes(idles, intervals, dayStart = null) {
  const startBound = dayStart || new Date(Date.now() - 7 * 86400000);
  const endBound = dayStart ? new Date(dayStart.getTime() + 86400000) : new Date();
  return calcIntervalSummary(intervals, startBound, endBound).idleMin;
}

export function calcWorkingMinutes(intervals, idles = [], dayStart = null) {
  const startBound = dayStart || new Date(Date.now() - 7 * 86400000);
  const endBound = dayStart ? new Date(dayStart.getTime() + 86400000) : new Date();
  return calcIntervalSummary(intervals, startBound, endBound).workingMin;
}
