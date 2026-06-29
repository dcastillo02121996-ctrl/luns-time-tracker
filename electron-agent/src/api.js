const fetch = (...args) => import('node-fetch').then(({ default: f }) => f(...args));
const FormData = require('form-data');

class ApiClient {
  constructor(getConfig) {
    this.getConfig = getConfig;
  }

  headers() {
    const { token } = this.getConfig();
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  }

  async request(path, options = {}) {
    const { apiUrl } = this.getConfig();
    const res = await fetch(`${apiUrl}${path}`, {
      ...options,
      headers: { ...this.headers(), ...options.headers },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  getAgentStatus() {
    return this.request('/monitoring/agent/status');
  }

  getSettings() {
    return this.request('/monitoring/settings');
  }

  syncBatch(items) {
    return this.request('/monitoring/sync/batch', {
      method: 'POST',
      body: JSON.stringify({ items }),
    });
  }

  async uploadScreenshot({ buffer, syncId, capturedAt }) {
    const { apiUrl, token } = this.getConfig();
    const form = new FormData();
    form.append('screenshot', buffer, { filename: 'capture.jpg', contentType: 'image/jpeg' });
    form.append('syncId', syncId);
    form.append('capturedAt', capturedAt);

    const res = await fetch(`${apiUrl}/monitoring/sync/screenshot`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, ...form.getHeaders() },
      body: form,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }
}

module.exports = ApiClient;
