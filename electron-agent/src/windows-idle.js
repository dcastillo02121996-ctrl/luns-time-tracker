const { execFileSync } = require('child_process');
const path = require('path');

let cachedIdle = 0;
let cachedAt = 0;

function getWindowsIdleSeconds() {
  if (process.platform !== 'win32') return null;

  const now = Date.now();
  if (now - cachedAt < 2000) return cachedIdle;

  try {
    const scriptPath = path.join(__dirname, 'windows-idle.ps1');
    const out = execFileSync(
      'powershell',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', scriptPath],
      { encoding: 'utf8', timeout: 8000, windowsHide: true },
    );

    cachedIdle = Math.max(0, parseInt(String(out).trim(), 10) || 0);
    cachedAt = now;
    return cachedIdle;
  } catch (err) {
    console.error('[Agent] Windows idle check failed:', err.message);
    return null;
  }
}

module.exports = { getWindowsIdleSeconds };
