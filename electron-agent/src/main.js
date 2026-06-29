const { app, Tray, Menu, nativeImage, session, desktopCapturer } = require('electron');
const path = require('path');
const Monitor = require('./monitor');
const { loadConfig, saveConfig } = require('./config');

let tray = null;
let monitor = null;

app.commandLine.appendSwitch('disable-features', 'HardwareMediaKeyHandling');
app.commandLine.appendSwitch('enable-usermedia-screen-capture');

if (process.platform === 'win32') {
  app.setAppUserModelId('io.projectx.agent');
}

function setupScreenCapture() {
  session.defaultSession.setDisplayMediaRequestHandler((_request, callback) => {
    desktopCapturer.getSources({ types: ['screen'] }).then((sources) => {
      callback({ video: sources[0] || null });
    }).catch(() => callback({}));
  });
}

function createTrayIcon() {
  const size = 16;
  const canvas = Buffer.alloc(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const offset = i * 4;
    canvas[offset] = 0;
    canvas[offset + 1] = 240;
    canvas[offset + 2] = 255;
    canvas[offset + 3] = i % 2 === 0 ? 255 : 200;
  }
  return nativeImage.createFromBuffer(canvas, { width: size, height: size });
}

function buildMenu() {
  const running = monitor?.isRunning() ?? false;
  return Menu.buildFromTemplate([
    { label: 'Project X Agent', enabled: false },
    { type: 'separator' },
    {
      label: running ? '● Monitoring Active' : '○ Monitoring Stopped',
      enabled: false,
    },
    {
      label: 'Capture Screenshot Now',
      click: () => monitor?.captureScreenshot(true),
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => {
        monitor?.stop();
        app.quit();
      },
    },
  ]);
}

function updateTray(status) {
  if (!tray) return;
  tray.setToolTip(`Project X Agent — ${status === 'active' ? 'Monitoring' : 'Idle'}`);
  tray.setContextMenu(buildMenu());
}

app.whenReady().then(async () => {
  setupScreenCapture();

  tray = new Tray(createTrayIcon());
  tray.setToolTip('Project X Agent — Initializing');
  tray.setContextMenu(buildMenu());

  monitor = new Monitor({
    onStatusChange: updateTray,
    onError: (err) => console.error('[Agent]', err.message),
  });

  await monitor.init();
  monitor.startPolling();

  app.dock?.hide();
});

app.on('window-all-closed', (e) => e.preventDefault());

app.on('before-quit', () => {
  monitor?.stop();
});
