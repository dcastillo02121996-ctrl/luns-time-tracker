import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { verifyToken } from './middleware/auth.js';
import authRoutes from './routes/auth.js';
import timeRoutes from './routes/time.js';
import monitoringRoutes from './routes/monitoring.js';
import dashboardRoutes from './routes/dashboard.js';
import projectsRoutes from './routes/projects.js';
import teamRoutes from './routes/team.js';
import payrollRoutes from './routes/payroll.js';
import reportsRoutes from './routes/reports.js';
import adjustmentsRoutes from './routes/adjustments.js';
import lcpRoutes from './routes/lcp.js';
import lcpWebhookRoutes, { stripeWebhookHandler } from './routes/lcpWebhooks.js';
import lcpIntegrationsRoutes from './routes/lcpIntegrations.js';
import { TIMEZONE, TIMEZONE_LABEL } from './lib/datetime.js';

process.on('uncaughtException', (err) => {
  console.error('[API] Uncaught exception (server still running):', err.message);
});

process.on('unhandledRejection', (err) => {
  console.error('[API] Unhandled rejection (server still running):', err?.message || err);
});

const app = express();
const httpServer = createServer(app);

const clientOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const io = new Server(httpServer, {
  cors: { origin: clientOrigins, credentials: true },
  pingTimeout: 60000,
  pingInterval: 25000,
});

app.set('io', io);

app.use(cors({ origin: clientOrigins, credentials: true }));

// Stripe webhooks require raw body (must be before express.json)
app.post('/api/lcp/webhooks/stripe', express.raw({ type: 'application/json' }), stripeWebhookHandler);

app.use(express.json({ limit: '10mb' }));

app.get('/api/health', (_, res) => res.json({ status: 'ok', name: 'LUNS', timezone: TIMEZONE, timezoneLabel: TIMEZONE_LABEL, time: new Date().toISOString() }));

app.use('/api/auth', authRoutes);
app.use('/api/time', timeRoutes);
app.use('/api/monitoring', monitoringRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/projects', projectsRoutes);
app.use('/api/team', teamRoutes);
app.use('/api/payroll', payrollRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/adjustments', adjustmentsRoutes);
app.use('/api/lcp/webhooks', lcpWebhookRoutes);
app.use('/api/lcp', lcpRoutes);

app.use((err, _req, res, _next) => {
  console.error('[API] Route error:', err.message);
  if (!res.headersSent) {
    const message = err.code?.startsWith('P')
      ? 'Database error — restart the server after schema updates (npm run db:push && npm run dev).'
      : (err.message || 'Internal server error');
    res.status(500).json({ error: message });
  }
});

io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  const user = token ? verifyToken(token) : null;
  if (!user) return next(new Error('Unauthorized'));
  socket.user = user;
  next();
});

io.on('connection', (socket) => {
  if (['admin', 'manager'].includes(socket.user.role)) socket.join('admin');
  socket.join(`user:${socket.user.id}`);
  socket.on('clock:update', (data) => {
    io.to('admin').emit('clock:update', { userId: socket.user.id, ...data });
  });
});

const PORT = process.env.PORT || 3001;
httpServer.listen(PORT, () => {
  console.log(`\n  LUNS API running on http://localhost:${PORT}\n`);
});

httpServer.on('error', (err) => {
  console.error('[API] Server error:', err.message);
});
