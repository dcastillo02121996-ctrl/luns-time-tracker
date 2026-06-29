# Deploy LUNS — simple guide (Vercel + Render + Neon)

You need **3 free services**. Think of it like a restaurant:

| Service | What it does | Analogy |
|---------|----------------|---------|
| **Vercel** | Shows the website (login, dashboards) | The dining room |
| **Render** | Runs the API (auth, time tracking, LCP) | The kitchen |
| **Neon** | Stores all data (PostgreSQL) | The pantry |

**Vercel alone is not enough** — it cannot run your Node.js API or database. Follow all 3 steps below.

```
You  →  Vercel (website)  →  Render (API)  →  Neon (database)
```

---

## What you need first

1. Code on **GitHub** ([push your repo](https://github.com/new))
2. Free accounts: [GitHub](https://github.com) · [Neon](https://neon.tech) · [Render](https://render.com) · [Vercel](https://vercel.com)

**Time:** about 30–45 minutes the first time.

---

## Step 1 — Database (Neon) — 5 min

1. Go to [neon.tech](https://neon.tech) → **New Project**.
2. Copy the **connection string** (starts with `postgresql://`).
3. On your PC, open `server/prisma/schema.prisma` and change line 2:

   ```prisma
   provider = "postgresql"    // change from sqlite
   ```

4. Create `server/.env` (copy from `server/.env.example`) and paste:

   ```env
   DATABASE_URL="postgresql://YOUR-NEON-URL?sslmode=require"
   JWT_SECRET="pick-a-long-random-string-here"
   ```

5. In terminal:

   ```bash
   cd server
   npx prisma db push
   npm run db:seed
   ```

   This creates tables + demo users (`admin@projectx.io` / `admin123`).

---

## Step 2 — API (Render) — 15 min

1. Go to [render.com](https://render.com) → **New +** → **Blueprint** (or **Web Service**).
2. Connect your **GitHub** repo.
3. Important settings:

   | Setting | Value |
   |---------|--------|
   | Root directory | `server` |
   | Build command | `npm install && npx prisma generate && npx prisma db push && npm run db:seed` |
   | Start command | `npm start` |
   | Health check path | `/api/health` |

4. Add these **Environment variables** (Render → your service → Environment):

   | Name | Value |
   |------|--------|
   | `DATABASE_URL` | Your Neon connection string |
   | `JWT_SECRET` | Same long random string as local |
   | `CLIENT_URL` | `https://YOUR-APP.vercel.app` *(fill after Step 3 — use placeholder, then update)* |
   | `API_PUBLIC_URL` | `https://YOUR-API.onrender.com` *(your Render URL, no `/api` at end)* |

   **Optional later:** `OPENAI_API_KEY`, `GHL_CLIENT_ID`, `STRIPE_SECRET_KEY`, etc. (see `server/.env.example`).

5. Click **Deploy**. When done, copy your URL, e.g. `https://luns-api.onrender.com`.

6. Test in browser: open `https://YOUR-API.onrender.com/api/health`  
   You should see: `{"status":"ok","name":"LUNS",...}`

---

## Step 3 — Website (Vercel) — 10 min

1. Go to [vercel.com](https://vercel.com) → **Add New…** → **Project**.
2. **Import** your GitHub repo.
3. Configure the project:

   | Setting | Value |
   |---------|--------|
   | Framework Preset | **Vite** (auto-detected) |
   | Root Directory | **`client`** ← click Edit, type `client` |
   | Build Command | `npm run build` (default) |
   | Output Directory | `dist` (default) |

4. **Environment Variables** → add one:

   | Name | Value |
   |------|--------|
   | `VITE_API_URL` | `https://YOUR-API.onrender.com/api` |

   Replace `YOUR-API` with your real Render hostname. **Must end with `/api`.**

5. Click **Deploy**. Wait ~1–2 minutes.
6. Copy your Vercel URL, e.g. `https://luns-time-tracker.vercel.app`.

---

## Step 4 — Connect Vercel ↔ Render — 2 min

1. **Render** → your API service → **Environment**.
2. Set `CLIENT_URL` to your **exact** Vercel URL (no trailing slash):

   ```
   https://luns-time-tracker.vercel.app
   ```

3. Click **Save** → **Manual Deploy** (or wait for auto-redeploy).

Without this, login will fail with CORS errors.

---

## Step 5 — Test it works

1. Open your **Vercel URL** in the browser.
2. Log in: `admin@projectx.io` / `admin123`
3. Change the admin password after first login.

| Check | Expected |
|-------|----------|
| Login | Works, dashboard loads |
| `/api/health` on Render | `status: ok` |
| Time tracking / LCP | Pages load (API awake) |

**Render free tier:** API sleeps after ~15 min idle. First request after sleep may take 30–60 seconds — that’s normal.

---

## Quick troubleshooting

| Problem | Fix |
|---------|-----|
| Login fails / “API unreachable” | `VITE_API_URL` = `https://xxx.onrender.com/api` on Vercel. Redeploy Vercel after changing env vars. |
| CORS error in browser console | `CLIENT_URL` on Render must match Vercel URL exactly (https, no `/` at end). Redeploy Render. |
| Database error on Render | `schema.prisma` uses `postgresql`, `DATABASE_URL` is Neon URL with `?sslmode=require`. |
| Blank page on Vercel | Root Directory must be **`client`**, not repo root. |
| OAuth (GHL/Stripe) fails | Set `API_PUBLIC_URL` on Render; register callback URLs in Stripe/GHL dashboards. |

---

## Optional: custom domain

- **Vercel:** Project → Settings → Domains → add `app.yourdomain.com`
- **Render:** Settings → Custom Domain → add `api.yourdomain.com`
- Update `VITE_API_URL`, `CLIENT_URL`, and `API_PUBLIC_URL` to match.

---

## What does NOT go on Vercel

| Item | Where |
|------|--------|
| `server/` API | Render |
| Database | Neon |
| Electron agent | Employees’ PCs (not cloud) |
| `.env` secrets | Render + Vercel dashboards only — never commit to GitHub |

---

## Full reference

More detail (OAuth, webhooks, AI, Notion): **[DEPLOY.md](./DEPLOY.md)**
