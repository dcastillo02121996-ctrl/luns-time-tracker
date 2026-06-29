# Project X — Stealth Time Tracker

A futuristic workforce monitoring platform with a stealth Electron agent, live activity dashboard, and configurable monitoring settings.

## Architecture

```
project-x/
├── server/          # Express API + Prisma + Socket.io
├── client/          # React admin & employee dashboard
└── electron-agent/  # Stealth system-tray monitoring agent
```

## Quick Start

```bash
npm install
npm run db:push
npm run db:seed
npm run dev
```

- **Dashboard:** http://localhost:5173
- **API:** http://localhost:3001
- **Demo login:** admin@projectx.io / admin123

## Deployment

**New to deploying?** Start here: **[VERCEL-DEPLOY.md](./VERCEL-DEPLOY.md)** — plain-English steps for Vercel + Render + Neon.

Full reference (OAuth, webhooks, env vars): **[DEPLOY.md](./DEPLOY.md)**.

## Electron Agent

```bash
npm run dev:agent
```

The agent runs only in the system tray (no visible window). It starts when an employee clocks in and stops on clock out. Screenshots are captured in memory and uploaded directly to the server — **never saved to the employee's disk**.

## Features

| Feature | Description |
|---------|-------------|
| Auto-start/stop | Tied to clock in/out |
| Screenshots | 1/hr (configurable), JPEG, in-memory only |
| Activity % | Every 10 min from mouse/keyboard idle |
| App tracking | App name + window title |
| Website tracking | Domain from browser window title |
| Idle detection | Configurable threshold (default 5 min) |
| Offline sync | Local queue, uploads when online |
| Dedup | syncId + file hash |

## Admin Pages

- `/activity` — Live 10-min activity bars + real-time feed
- `/monitoring` — Global or per-employee monitoring settings
