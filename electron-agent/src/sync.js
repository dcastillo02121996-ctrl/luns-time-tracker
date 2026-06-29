const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');

class SyncQueue {
  constructor(api) {
    this.api = api;
    this.queue = [];
    this.syncing = false;
    this.online = true;
    this.uploadingScreenshots = 0;
  }

  hashBuffer(buffer) {
    return crypto.createHash('sha256').update(buffer).digest('hex');
  }

  enqueue(item) {
    if (item.type === 'screenshot') {
      this.uploadScreenshotNow(item);
      return;
    }
    const existing = this.queue.find((q) => q.syncId === item.syncId);
    if (existing) return;
    this.queue.push({ ...item, retries: 0 });
    this.flush();
  }

  async uploadScreenshotNow(item) {
    if (!this.online) {
      this.queue.push({ ...item, retries: 0 });
      return;
    }
    this.uploadingScreenshots += 1;
    try {
      await this.api.uploadScreenshot({
        buffer: item.buffer,
        syncId: item.syncId,
        capturedAt: item.capturedAt,
      });
      console.log('[Agent] Screenshot uploaded', item.syncId.slice(0, 8));
    } catch (err) {
      console.error('[Agent] Screenshot upload failed:', err.message);
      const retries = (item.retries || 0) + 1;
      if (retries <= 50) {
        const delay = Math.min(30000, 3000 * retries);
        setTimeout(() => {
          this.uploadScreenshotNow({ ...item, retries });
        }, delay);
      }
    } finally {
      this.uploadingScreenshots -= 1;
    }
  }

  setOnline(status) {
    const wasOffline = !this.online;
    this.online = status;
    if (wasOffline && status) {
      this.flush();
      this.drainScreenshots();
    }
  }

  /** Re-send any screenshots that were queued while the agent was offline. */
  drainScreenshots() {
    const shots = this.queue.filter((i) => i.type === 'screenshot');
    if (shots.length === 0) return;
    this.queue = this.queue.filter((i) => i.type !== 'screenshot');
    shots.forEach((s) => this.uploadScreenshotNow(s));
  }

  async flush() {
    if (this.syncing || !this.online || this.queue.length === 0) return;
    this.syncing = true;

    const batch = this.queue.filter((i) => i.type !== 'screenshot').slice(0, 25);
    this.queue = this.queue.filter((i) => !batch.includes(i));

    try {
      if (batch.length > 0) {
        const payload = batch.map(({ syncId, type, payload, fileHash }) => ({
          syncId, type, payload, fileHash,
        }));
        const results = await this.api.syncBatch(payload);
        for (const r of results.results || []) {
          if (r.status === 'error') {
            const original = batch.find((b) => b.syncId === r.syncId);
            if (original && original.retries < 5) {
              this.queue.push({ ...original, retries: original.retries + 1 });
            }
          }
        }
      }
    } catch (err) {
      console.error('[Agent] Sync batch failed:', err.message);
      batch.forEach((item) => this.queue.unshift(item));
      this.online = false;
    } finally {
      this.syncing = false;
      if (this.queue.length > 0 && this.online) {
        setTimeout(() => this.flush(), 1500);
      }
    }
  }

  createSyncId() {
    return uuidv4();
  }
}

module.exports = SyncQueue;
