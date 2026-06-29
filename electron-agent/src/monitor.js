const { desktopCapturer, powerMonitor, screen } = require('electron');
const os = require('os');
const { loadConfig, saveConfig, loadAgentConfigFile } = require('./config');
const { getWindowsIdleSeconds } = require('./windows-idle');
const ApiClient = require('./api');
const SyncQueue = require('./sync');

const BROWSER_APPS = ['chrome', 'firefox', 'msedge', 'brave', 'opera', 'safari', 'vivaldi'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function extractDomain(title) {
  if (!title) return null;
  const urlMatch = title.match(/https?:\/\/([^/\s]+)/i);
  if (urlMatch) return urlMatch[1].replace(/^www\./, '');

  const dashParts = title.split(/\s[-–—|]\s/);
  if (dashParts.length >= 2) {
    const last = dashParts[dashParts.length - 1].trim().toLowerCase();
    if (last.includes('.') && !last.includes(' ')) {
      return last.replace(/^www\./, '');
    }
  }
  return null;
}

function isBrowser(appName = '') {
  return BROWSER_APPS.some((b) => appName.toLowerCase().includes(b));
}

class Monitor {
  constructor({ onStatusChange, onError }) {
    this.onStatusChange = onStatusChange;
    this.onError = onError;
    this.config = loadConfig();
    this.api = new ApiClient(() => this.config);
    this.sync = new SyncQueue(this.api);
    this.running = false;
    this.settings = null;
    this.pollTimer = null;
    this.monitoringTimers = [];
    this.screenshotTimer = null;
    this.activityTimer = null;
    this.capturingScreenshot = false;
    this.lastInputAt = Date.now();
    this.onUserActive = this.onUserActive.bind(this);
    this.activityWindow = { samples: [] };
    this.currentApp = null;
    this.currentWebsite = null;
    this.idlePeriod = null;
    this.intervalStart = null;
    this.wasIdle = false;
  }

  async init() {
    const fileConfig = loadAgentConfigFile();
    if (fileConfig?.token) {
      saveConfig({ token: fileConfig.token, apiUrl: fileConfig.apiUrl || this.config.apiUrl });
      this.config = loadConfig();
    }
  }

  isRunning() {
    return this.running;
  }

  onUserActive() {
    this.lastInputAt = Date.now();
  }

  setupInputTracking() {
    powerMonitor.on('user-did-become-active', this.onUserActive);
  }

  teardownInputTracking() {
    powerMonitor.removeListener('user-did-become-active', this.onUserActive);
  }

  getIdleThresholdSec() {
    return (this.settings?.idleThresholdMin || 5) * 60;
  }

  /** Seconds since last mouse/keyboard input — Windows API is most accurate */
  getIdleSeconds() {
    const winIdle = getWindowsIdleSeconds();
    if (winIdle !== null) {
      if (winIdle < 15) this.lastInputAt = Date.now();
      return winIdle;
    }
    try {
      const electronIdle = powerMonitor.getSystemIdleTime();
      if (typeof electronIdle === 'number' && electronIdle >= 0) {
        if (electronIdle < 15) this.lastInputAt = Date.now();
        return electronIdle;
      }
    } catch {
      // ignore
    }
    return Math.floor((Date.now() - this.lastInputAt) / 1000);
  }

  isCurrentlyIdle() {
    return this.getIdleSeconds() >= this.getIdleThresholdSec();
  }

  startPolling() {
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.pollTimer = setInterval(() => this.checkClockStatus(), 5000);
    this.checkClockStatus();
  }

  clearMonitoringTimers() {
    this.monitoringTimers.forEach(clearInterval);
    this.monitoringTimers = [];
    this.stopScreenshotTimer();
    this.stopActivityTimer();
  }

  stopActivityTimer() {
    if (this.activityTimer) {
      clearInterval(this.activityTimer);
      this.monitoringTimers = this.monitoringTimers.filter((t) => t !== this.activityTimer);
      this.activityTimer = null;
    }
  }

  stopScreenshotTimer() {
    if (this.screenshotTimer) {
      clearInterval(this.screenshotTimer);
      this.monitoringTimers = this.monitoringTimers.filter((t) => t !== this.screenshotTimer);
      this.screenshotTimer = null;
    }
  }

  getScreenshotIntervalMs() {
    const min = this.settings?.screenshotIntervalMin || 3;
    return Math.max(min, 1) * 60 * 1000;
  }

  getActivityIntervalMs() {
    const min = this.settings?.activityIntervalMin || 10;
    return Math.max(min, 1) * 60 * 1000;
  }

  async checkClockStatus() {
    try {
      const status = await this.api.getAgentStatus();
      this.sync.setOnline(true);
      const prevScreenshot = this.settings?.screenshotIntervalMin;
      const prevActivity = this.settings?.activityIntervalMin;
      const prevIdle = this.settings?.idleThresholdMin;
      this.settings = status.settings;

      if (status.shouldRun && !this.running) {
        this.start();
      } else if (!status.shouldRun && this.running) {
        this.stop();
      } else if (status.shouldRun && this.running) {
        if (prevScreenshot !== this.settings?.screenshotIntervalMin) {
          this.scheduleScreenshots();
        }
        if (prevActivity !== this.settings?.activityIntervalMin) {
          this.scheduleActivityInterval();
        }
        if (prevIdle !== this.settings?.idleThresholdMin) {
          console.log(`[Agent] Idle threshold updated: ${this.getIdleThresholdSec()}s`);
        }
      }
    } catch {
      this.sync.setOnline(false);
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastInputAt = Date.now();
    this.intervalStart = new Date();
    this.activityWindow = { samples: [] };
    this.wasIdle = false;
    this.onStatusChange?.('active');

    this.setupInputTracking();
    this.sendDeviceInfo();

    this.monitoringTimers.push(setInterval(() => this.tick(), 2000));
    this.scheduleActivityInterval();
    this.scheduleScreenshots();
    this.tick();
  }

  scheduleActivityInterval() {
    this.stopActivityTimer();
    if (!this.running || this.settings?.trackActivity === false) return;

    const intervalMs = this.getActivityIntervalMs();
    console.log(`[Agent] Activity interval: every ${intervalMs / 60000} min`);
    this.activityTimer = setInterval(() => this.flushActivityInterval(), intervalMs);
    this.monitoringTimers.push(this.activityTimer);
  }

  scheduleScreenshots() {
    this.stopScreenshotTimer();
    if (!this.running || this.settings?.trackScreenshots === false) return;

    const intervalMs = this.getScreenshotIntervalMs();
    console.log(`[Agent] Screenshot scheduler: every ${intervalMs / 60000} min`);

    // First capture shortly after monitoring starts.
    setTimeout(() => {
      if (this.running) {
        this.captureScreenshot().catch((err) => console.error('[Agent] Initial screenshot:', err.message));
      }
    }, 3000);

    this.screenshotTimer = setInterval(() => {
      if (!this.running) return;
      this.captureScreenshot().catch((err) => console.error('[Agent] Scheduled screenshot:', err.message));
    }, intervalMs);

    this.monitoringTimers.push(this.screenshotTimer);
  }

  stop() {
    if (!this.running) return;
    this.flushActivityInterval();
    this.closeCurrentApp();
    this.closeCurrentWebsite();
    this.closeIdlePeriod();
    this.teardownInputTracking();
    this.clearMonitoringTimers();
    this.running = false;
    this.onStatusChange?.('idle');
  }

  handleIdleTransition(isIdle) {
    if (isIdle && !this.wasIdle) {
      this.closeCurrentApp();
      this.closeCurrentWebsite();
      if (!this.idlePeriod) {
        const idleSec = this.getIdleSeconds();
        this.idlePeriod = {
          startTime: new Date(Date.now() - idleSec * 1000),
          syncId: this.sync.createSyncId(),
        };
        this.sync.enqueue({
          syncId: this.idlePeriod.syncId,
          type: 'idle',
          payload: {
            startTime: this.idlePeriod.startTime.toISOString(),
            endTime: null,
          },
        });
      }
    } else if (!isIdle && this.wasIdle) {
      this.closeIdlePeriod();
    }
    this.wasIdle = isIdle;
  }

  tick() {
    if (!this.running) return;

    // Self-heal: restart screenshot timer if it was lost while still running.
    if (this.settings?.trackScreenshots !== false && !this.screenshotTimer) {
      this.scheduleScreenshots();
    }
    if (this.settings?.trackActivity !== false && !this.activityTimer) {
      this.scheduleActivityInterval();
    }

    const idleSec = this.getIdleSeconds();
    const threshold = this.getIdleThresholdSec();
    const isIdle = idleSec >= threshold;

    this.activityWindow.samples.push({ idleSec, isIdle });
    if (this.activityWindow.samples.length > 400) {
      this.activityWindow.samples.shift();
    }

    this.handleIdleTransition(isIdle);

    if (!isIdle && this.settings?.trackApps !== false) {
      this.trackActiveWindow();
    }
  }

  calculateActivityPercent(samples) {
    if (!samples.length) {
      return this.isCurrentlyIdle() ? 0 : 100;
    }

    const threshold = this.getIdleThresholdSec();
    const nowIdle = this.isCurrentlyIdle();

    if (nowIdle) return 0;

    const activeSamples = samples.filter((s) => s.idleSec < threshold).length;
    return Math.round((activeSamples / samples.length) * 100);
  }

  async trackActiveWindow() {
    try {
      const activeWin = require('active-win');
      const win = await activeWin();
      if (!win) return;

      const appName = win.owner?.name || 'Unknown';
      const windowTitle = win.title || '';

      if (!this.currentApp || this.currentApp.appName !== appName || this.currentApp.windowTitle !== windowTitle) {
        this.closeCurrentApp();
        this.currentApp = { appName, windowTitle, startTime: new Date() };
      }

      if (this.settings?.trackWebsites !== false && isBrowser(appName)) {
        const domain = extractDomain(windowTitle);
        if (domain && (!this.currentWebsite || this.currentWebsite.domain !== domain)) {
          this.closeCurrentWebsite();
          this.currentWebsite = { domain, pageTitle: windowTitle, startTime: new Date() };
        }
      }
    } catch {
      // active-win optional
    }
  }

  closeCurrentApp() {
    if (!this.currentApp) return;
    const endTime = new Date();
    const durationSec = Math.floor((endTime - this.currentApp.startTime) / 1000);
    if (durationSec < 2) { this.currentApp = null; return; }

    this.sync.enqueue({
      syncId: this.sync.createSyncId(),
      type: 'app',
      payload: {
        appName: this.currentApp.appName,
        windowTitle: this.currentApp.windowTitle,
        startTime: this.currentApp.startTime.toISOString(),
        endTime: endTime.toISOString(),
        durationSec,
      },
    });
    this.currentApp = null;
  }

  closeCurrentWebsite() {
    if (!this.currentWebsite) return;
    const endTime = new Date();
    const durationSec = Math.floor((endTime - this.currentWebsite.startTime) / 1000);
    if (durationSec < 2) { this.currentWebsite = null; return; }

    this.sync.enqueue({
      syncId: this.sync.createSyncId(),
      type: 'website',
      payload: {
        domain: this.currentWebsite.domain,
        pageTitle: this.currentWebsite.pageTitle,
        startTime: this.currentWebsite.startTime.toISOString(),
        endTime: endTime.toISOString(),
        durationSec,
      },
    });
    this.currentWebsite = null;
  }

  closeIdlePeriod() {
    if (!this.idlePeriod) return;
    this.sync.enqueue({
      syncId: this.idlePeriod.syncId,
      type: 'idle',
      payload: {
        startTime: this.idlePeriod.startTime.toISOString(),
        endTime: new Date().toISOString(),
      },
    });
    this.idlePeriod = null;
  }

  flushActivityInterval() {
    if (!this.running || this.settings?.trackActivity === false) return;

    const samples = [...this.activityWindow.samples];
    const idleSec = this.getIdleSeconds();
    const isIdle = this.isCurrentlyIdle();
    const activityPct = isIdle ? 0 : this.calculateActivityPercent(samples);
    const endTime = new Date();
    const startTime = this.intervalStart || new Date(endTime.getTime() - this.getActivityIntervalMs());

    console.log(`[Agent] Activity ${activityPct}% | idle ${idleSec}s | threshold ${this.getIdleThresholdSec()}s | isIdle ${isIdle}`);

    this.sync.enqueue({
      syncId: this.sync.createSyncId(),
      type: 'activity',
      payload: {
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
        activityPct,
        mouseEvents: 0,
        keyEvents: 0,
        isIdle,
      },
    });

    this.activityWindow = { samples: [] };
    this.intervalStart = endTime;
  }

  async grabScreenJpeg(retries = 4) {
    const primary = screen.getPrimaryDisplay();
    const width = Math.min(primary.bounds?.width || 1920, 1920);
    const height = Math.min(primary.bounds?.height || 1080, 1080);

    let lastErr;
    for (let attempt = 1; attempt <= retries; attempt++) {
      try {
        const sources = await desktopCapturer.getSources({
          types: ['screen'],
          thumbnailSize: { width, height },
          fetchWindowIcons: false,
        });
        if (!sources?.length) throw new Error('No screen sources available');
        const source = sources.find((s) => s.display_id === String(primary.id)) || sources[0];
        if (!source?.thumbnail || source.thumbnail.isEmpty()) {
          throw new Error('Screen capture empty');
        }
        return source.thumbnail.toJPEG(60);
      } catch (err) {
        lastErr = err;
        if (attempt < retries) await sleep(1500 * attempt);
      }
    }
    throw lastErr;
  }

  async captureScreenshot(force = false) {
    if (!force && !this.running) return;
    if (!force && this.settings?.trackScreenshots === false) return;
    if (this.capturingScreenshot) return;

    this.capturingScreenshot = true;
    try {
      const jpegBuffer = await this.grabScreenJpeg();
      const capturedAt = new Date().toISOString();
      const syncId = this.sync.createSyncId();

      console.log('[Agent] Screenshot captured', new Date().toLocaleTimeString());

      this.sync.enqueue({
        syncId,
        type: 'screenshot',
        buffer: jpegBuffer,
        capturedAt,
        fileHash: this.sync.hashBuffer(Buffer.concat([Buffer.from(syncId), Buffer.from(capturedAt), jpegBuffer])),
      });
    } finally {
      this.capturingScreenshot = false;
    }
  }

  sendDeviceInfo() {
    this.sync.enqueue({
      syncId: this.sync.createSyncId(),
      type: 'device',
      payload: {
        deviceId: this.config.deviceId,
        osName: os.platform(),
        osVersion: os.release(),
        hostname: os.hostname(),
        agentVersion: '1.2.0',
      },
    });
  }
}

module.exports = Monitor;
