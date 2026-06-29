const Store = require('electron-store');
const path = require('path');
const fs = require('fs');

const store = new Store({ name: 'project-x-agent' });

const defaults = {
  apiUrl: 'http://localhost:3001/api',
  token: '',
  deviceId: '',
};

function loadConfig() {
  const config = { ...defaults, ...store.store };
  if (!config.deviceId) {
    config.deviceId = require('crypto').randomUUID();
    store.set('deviceId', config.deviceId);
  }
  return config;
}

function saveConfig(updates) {
  Object.entries(updates).forEach(([k, v]) => store.set(k, v));
  return loadConfig();
}

function getAgentConfigPath() {
  return path.join(process.cwd(), 'agent.config.json');
}

function loadAgentConfigFile() {
  const filePath = getAgentConfigPath();
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

module.exports = { loadConfig, saveConfig, loadAgentConfigFile, getAgentConfigPath };
