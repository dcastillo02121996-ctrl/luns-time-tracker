import { PrismaClient } from '@prisma/client';
import crypto from 'crypto';
import { Router } from 'express';
import multer from 'multer';
import { authMiddleware, adminMiddleware, strictAdminMiddleware } from '../middleware/auth.js';
import { calcIntervalSummary } from '../lib/activityCalc.js';
import { getSessionStatus } from '../lib/employeeStatus.js';
import { centralStartOfDay, centralEndOfDay, parseCentralDateInput, centralDateKey } from '../lib/datetime.js';

const prisma = new PrismaClient();
const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

router.use(authMiddleware);

async function getSettings(userId) {
  const userSettings = await prisma.monitoringSettings.findUnique({ where: { userId } });
  if (userSettings) return userSettings;
  return prisma.monitoringSettings.findFirst({ where: { isGlobal: true } });
}

router.get('/settings', async (req, res) => {
  const targetId = req.user.role === 'admin' && req.query.userId ? req.query.userId : req.user.id;
  const settings = await getSettings(targetId);
  res.json(settings);
});

router.get('/settings/all', adminMiddleware, async (req, res) => {
  const global = await prisma.monitoringSettings.findFirst({ where: { isGlobal: true } });
  const perUser = await prisma.monitoringSettings.findMany({
    where: { isGlobal: false, userId: { not: null } },
    include: { user: { select: { id: true, name: true, email: true } } },
  });
  res.json({ global, perUser });
});

router.put('/settings', strictAdminMiddleware, async (req, res) => {
  const { userId, ...data } = req.body;
  const isGlobal = !userId;

  if (isGlobal) {
    const existing = await prisma.monitoringSettings.findFirst({ where: { isGlobal: true } });
    const settings = existing
      ? await prisma.monitoringSettings.update({ where: { id: existing.id }, data })
      : await prisma.monitoringSettings.create({ data: { ...data, isGlobal: true } });
    return res.json(settings);
  }

  const settings = await prisma.monitoringSettings.upsert({
    where: { userId },
    update: data,
    create: { ...data, userId, isGlobal: false },
  });
  res.json(settings);
});

router.get('/agent/status', async (req, res) => {
  const active = await prisma.timeEntry.findFirst({
    where: { userId: req.user.id, clockOut: null },
  });
  const settings = await getSettings(req.user.id);
  // Tracking (screenshots + idle/activity) runs ONLY while actively working.
  // Any other status (meeting, break, lunch, away, paused) pauses the tracker.
  const isWorking = !!active && ['working', 'overtime'].includes(active.status);
  res.json({
    shouldRun: isWorking,
    settings,
    clockedIn: !!active,
    status: active?.status || 'offline',
  });
});

function hashBuffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

async function isDuplicateSyncId(syncId) {
  if (!syncId) return false;
  const existing = await prisma.syncQueue.findUnique({ where: { syncId } });
  return existing?.status === 'synced';
}

async function isDuplicate(syncId, fileHash) {
  if (syncId) {
    const existing = await prisma.syncQueue.findUnique({ where: { syncId } });
    if (existing?.status === 'synced') return true;
  }
  return false;
}

router.post('/sync/batch', async (req, res) => {
  const userId = req.user.id;
  const { items } = req.body;
  const results = [];
  const io = req.app.get('io');

  for (const item of items || []) {
    const { syncId, type, payload, fileHash } = item;

    if (await isDuplicate(syncId, fileHash)) {
      results.push({ syncId, status: 'duplicate' });
      continue;
    }

    try {
      switch (type) {
        case 'activity': {
          const data = typeof payload === 'string' ? JSON.parse(payload) : payload;
          const pct = data.isIdle ? 0 : (data.activityPct ?? 0);
          const record = {
            startTime: new Date(data.startTime),
            endTime: new Date(data.endTime),
            activityPct: pct,
            mouseEvents: data.mouseEvents ?? 0,
            keyEvents: data.keyEvents ?? 0,
            userId,
          };
          await prisma.activityInterval.upsert({
            where: { syncId },
            update: record,
            create: { ...record, syncId },
          });
          if (io) io.to('admin').emit('activity:interval', { userId, ...record, syncId });
          break;
        }
        case 'app': {
          const data = typeof payload === 'string' ? JSON.parse(payload) : payload;
          await prisma.appUsage.upsert({
            where: { syncId },
            update: { ...data, userId },
            create: { ...data, userId, syncId },
          });
          if (io) io.to('admin').emit('activity:app', { userId, ...data, syncId });
          break;
        }
        case 'website': {
          const data = typeof payload === 'string' ? JSON.parse(payload) : payload;
          await prisma.websiteUsage.upsert({
            where: { syncId },
            update: { ...data, userId },
            create: { ...data, userId, syncId },
          });
          if (io) io.to('admin').emit('activity:website', { userId, ...data, syncId });
          break;
        }
        case 'idle': {
          const data = typeof payload === 'string' ? JSON.parse(payload) : payload;
          const record = {
            startTime: new Date(data.startTime),
            endTime: data.endTime ? new Date(data.endTime) : null,
            userId,
          };
          await prisma.idlePeriod.upsert({
            where: { syncId },
            update: record,
            create: { ...record, syncId },
          });
          if (io) io.to('admin').emit('activity:idle', { userId, ...data, syncId });
          break;
        }
        case 'device': {
          const data = typeof payload === 'string' ? JSON.parse(payload) : payload;
          await prisma.deviceInfo.upsert({
            where: { userId_deviceId: { userId, deviceId: data.deviceId } },
            update: { ...data, lastSeen: new Date() },
            create: { ...data, userId },
          });
          break;
        }
        default:
          results.push({ syncId, status: 'unknown_type' });
          continue;
      }

      await prisma.syncQueue.upsert({
        where: { syncId },
        update: { status: 'synced', syncedAt: new Date() },
        create: { userId, syncId, type, payload: JSON.stringify(payload), fileHash, status: 'synced', syncedAt: new Date() },
      });
      results.push({ syncId, status: 'synced' });
    } catch (err) {
      results.push({ syncId, status: 'error', message: err.message });
    }
  }

  res.json({ results });
});

router.post('/sync/screenshot', upload.single('screenshot'), async (req, res) => {
  const userId = req.user.id;
  const { syncId, capturedAt } = req.body;
  const buffer = req.file?.buffer;

  if (!buffer || !syncId) {
    return res.status(400).json({ error: 'Missing screenshot or syncId' });
  }

  const fileHash = hashBuffer(`${syncId}:${capturedAt || ''}:${buffer.length}:${buffer[0]}`);

  if (await isDuplicateSyncId(syncId)) {
    return res.json({ status: 'duplicate', syncId });
  }

  const screenshot = await prisma.screenshot.create({
    data: {
      userId,
      syncId,
      fileHash,
      data: buffer,
      capturedAt: capturedAt ? new Date(capturedAt) : new Date(),
    },
  });

  await prisma.syncQueue.create({
    data: {
      userId,
      syncId,
      type: 'screenshot',
      payload: JSON.stringify({ screenshotId: screenshot.id }),
      fileHash,
      status: 'synced',
      syncedAt: new Date(),
    },
  });

  const io = req.app.get('io');
  if (io) {
    io.to('admin').emit('activity:screenshot', {
      userId,
      syncId,
      capturedAt: screenshot.capturedAt,
      screenshotId: screenshot.id,
    });
  }

  res.json({ status: 'synced', syncId, screenshotId: screenshot.id });
});

router.get('/activity/live', adminMiddleware, async (req, res) => {
  const userId = req.query.userId || null;
  if (!userId) {
    return res.status(400).json({ error: 'userId is required' });
  }
  const userFilter = { userId };

  let rangeStart;
  let rangeEnd;
  if (req.query.date) {
    rangeStart = centralStartOfDay(parseCentralDateInput(req.query.date));
    rangeEnd = centralEndOfDay(parseCentralDateInput(req.query.date));
  } else {
    rangeEnd = new Date();
    rangeStart = new Date(Date.now() - 24 * 60 * 60 * 1000);
  }

  const timeFilter = { gte: rangeStart, lt: rangeEnd };

  const [intervals, idles] = await Promise.all([
    prisma.activityInterval.findMany({
      where: { startTime: timeFilter, ...userFilter },
      orderBy: { startTime: 'asc' },
      take: 500,
    }),
    prisma.idlePeriod.findMany({
      where: { startTime: timeFilter, ...userFilter },
      orderBy: { startTime: 'desc' },
      take: 200,
    }),
  ]);

  const clockedIn = await prisma.timeEntry.findMany({
    where: { clockOut: null, userId },
    include: { user: { select: { id: true, name: true } } },
  });

  const sessionStatus = await getSessionStatus(prisma, userId);
  const summary = calcIntervalSummary(intervals, rangeStart, rangeEnd);

  res.json({
    intervals: intervals.slice().reverse(),
    idles,
    clockedIn,
    sessionStatus,
    reportDate: centralDateKey(rangeStart),
    daySummary: {
      workingMin: summary.workingMin,
      idleMin: summary.idleMin,
      totalMin: summary.totalMin,
    },
  });
});

function aggregateByApp(apps) {
  const map = new Map();
  for (const row of apps) {
    const key = row.appName || 'Unknown';
    const prev = map.get(key) || { appName: key, durationSec: 0, sessions: 0 };
    prev.durationSec += row.durationSec || 0;
    prev.sessions += 1;
    map.set(key, prev);
  }
  return Array.from(map.values()).sort((a, b) => b.durationSec - a.durationSec);
}

function aggregateByDomain(sites) {
  const map = new Map();
  for (const row of sites) {
    const key = row.domain || 'Unknown';
    const prev = map.get(key) || { domain: key, durationSec: 0, sessions: 0 };
    prev.durationSec += row.durationSec || 0;
    prev.sessions += 1;
    map.set(key, prev);
  }
  return Array.from(map.values()).sort((a, b) => b.durationSec - a.durationSec);
}

router.get('/usage/report', adminMiddleware, async (req, res) => {
  const userId = req.query.userId;
  if (!userId) return res.status(400).json({ error: 'userId is required' });

  const appLimit = Math.min(500, Math.max(10, parseInt(req.query.appLimit, 10) || 50));

  let rangeStart;
  let rangeEnd;
  if (req.query.date) {
    rangeStart = centralStartOfDay(parseCentralDateInput(req.query.date));
    rangeEnd = centralEndOfDay(parseCentralDateInput(req.query.date));
  } else {
    rangeEnd = new Date();
    rangeStart = centralStartOfDay();
  }

  const timeFilter = { gte: rangeStart, lt: rangeEnd };

  const [apps, websites, user] = await Promise.all([
    prisma.appUsage.findMany({
      where: { userId, startTime: timeFilter },
      orderBy: { startTime: 'desc' },
      take: appLimit,
    }),
    prisma.websiteUsage.findMany({
      where: { userId, startTime: timeFilter },
      orderBy: { startTime: 'desc' },
      take: 200,
    }),
    prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, jobTitle: true, department: { select: { name: true } } },
    }),
  ]);

  if (!user) return res.status(404).json({ error: 'Employee not found' });

  const appSummary = aggregateByApp(apps);
  const siteSummary = aggregateByDomain(websites);
  const totalAppSec = appSummary.reduce((s, a) => s + a.durationSec, 0);
  const totalWebSec = siteSummary.reduce((s, w) => s + w.durationSec, 0);

  res.json({
    user,
    reportDate: centralDateKey(rangeStart),
    totals: {
      appMinutes: Math.round(totalAppSec / 60),
      webMinutes: Math.round(totalWebSec / 60),
      uniqueApps: appSummary.length,
      uniqueSites: siteSummary.length,
      topApp: appSummary[0]?.appName || null,
    },
    appSummary,
    siteSummary,
    apps,
    websites,
  });
});

router.get('/screenshots/:id', adminMiddleware, async (req, res) => {
  const screenshot = await prisma.screenshot.findUnique({ where: { id: req.params.id } });
  if (!screenshot) return res.status(404).json({ error: 'Not found' });
  res.set('Content-Type', 'image/jpeg');
  res.send(Buffer.from(screenshot.data));
});

router.get('/activity/summary/:userId', adminMiddleware, async (req, res) => {
  const { userId } = req.params;
  const date = req.query.date
    ? centralStartOfDay(parseCentralDateInput(req.query.date))
    : centralStartOfDay();

  const summary = await prisma.dailyActivitySummary.findUnique({
    where: { userId_date: { userId, date } },
  });

  const intervals = await prisma.activityInterval.findMany({
    where: {
      userId,
      startTime: { gte: date, lt: new Date(date.getTime() + 86400000) },
    },
    orderBy: { startTime: 'asc' },
  });

  res.json({ summary, intervals });
});

export default router;
