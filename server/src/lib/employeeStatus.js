function deriveEntryStatus(entry) {
  if (!entry || entry.clockOut) return 'offline';
  return entry.status || 'working';
}

export function resolveSessionStatus(entry, latestActivity, freshMs) {
  if (!entry || entry.clockOut) {
    return { clockedIn: false, entryStatus: 'offline', displayStatus: 'offline' };
  }

  const entryStatus = deriveEntryStatus(entry);
  let displayStatus = entryStatus;

  if (entryStatus === 'working' && latestActivity) {
    const isFresh = Date.now() - new Date(latestActivity.endTime).getTime() < freshMs;
    if (isFresh && latestActivity.activityPct <= 10) {
      displayStatus = 'idle';
    }
  }

  return {
    clockedIn: true,
    entryStatus,
    displayStatus,
    clockIn: entry.clockIn,
    statusStartedAt: entry.statusStartedAt,
  };
}

export async function getSessionStatus(prisma, userId) {
  const active = await prisma.timeEntry.findFirst({
    where: { userId, clockOut: null },
  });

  if (!active) {
    return { clockedIn: false, entryStatus: 'offline', displayStatus: 'offline' };
  }

  const settings = await prisma.monitoringSettings.findFirst({ where: { isGlobal: true } });
  const freshMs = ((settings?.activityIntervalMin || 10) + 2) * 60 * 1000;

  let latestActivity = null;
  if (['working', 'overtime'].includes(active.status)) {
    latestActivity = await prisma.activityInterval.findFirst({
      where: { userId },
      orderBy: { endTime: 'desc' },
    });
  }

  return resolveSessionStatus(active, latestActivity, freshMs);
}

export async function enrichClockedInEntries(prisma, entries) {
  return Promise.all(entries.map(async (entry) => {
    const session = await getSessionStatus(prisma, entry.userId);
    return { ...entry, sessionStatus: session, ...session };
  }));
}
