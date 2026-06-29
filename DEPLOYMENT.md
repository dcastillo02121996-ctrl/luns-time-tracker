# Deploy Project X Online (Free)

This guide puts your app on the internet using **free hosting**:

| Part | Host | What it runs |
|------|------|----------------|
| **Website** | [Vercel](https://vercel.com) | React dashboard |
| **API** | [Render](https://render.com) | Node.js + Express server |
| **Database** | [Neon](https://neon.tech) | PostgreSQL (free) |

The **Electron agent** stays on employee PCs — it connects to your Render API URL.

---

## Before you start

You need:
1. A **GitHub** account (free) — [github.com](https://github.com)
2. **Git** installed on your PC
3. Your Project X folder: `TIME TRACKER`

---

## Part 1 — Put your code on GitHub

### Step 1.1: Create a GitHub repository

1. Go to [github.com/new](https://github.com/new)
2. Name it: `project-x-time-tracker`
3. Keep it **Private** (recommended)
4. Click **Create repository**

### Step 1.2: Upload your project

Open terminal in your project folder:

```bash
cd "C:\Users\DELL\Desktop\TIME TRACKER"
git init
git add .
git commit -m "Initial commit - Project X"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/project-x-time-tracker.git
git push -u origin main
```

Replace `YOUR_USERNAME` with your GitHub username.

> **Note:** Never commit `agent.config.json` (has tokens) or `.env` files — they're already in `.gitignore`.

---

## Part 2 — Free database (Neon)

SQLite does not work on cloud servers. We use **Neon** (free PostgreSQL).

### Step 2.1: Create Neon account

1. Go to [neon.tech](https://neon.tech)
2. Sign up (free)
3. Click **Create a project**
4. Name: `project-x`
5. Region: pick one close to you

### Step 2.2: Copy connection string

1. On the Neon dashboard, find **Connection string**
2. Select **URI** format
3. Copy the string — it looks like:

```
postgresql://username:password@ep-xxxx.us-east-2.aws.neon.tech/neondb?sslmode=require
```

4. Save this somewhere safe — you'll use it as `DATABASE_URL`

---

## Part 3 — Free API hosting (Render)

**Why Render?** Vercel is great for websites but **not** for your Express API (needs a always-on server + database). Render free tier runs your API.

### Step 3.1: Create Render account

1. Go to [render.com](https://render.com)
2. Sign up with **GitHub**

### Step 3.2: Create Web Service

1. Click **New +** → **Web Service**
2. Connect your GitHub repo `project-x-time-tracker`
3. Fill in:

| Setting | Value |
|---------|--------|
| **Name** | `project-x-api` |
| **Region** | Oregon (or nearest) |
| **Root Directory** | `server` |
| **Runtime** | Node |
| **Build Command** | `npm install && npx prisma db push && npm run db:seed` |
| **Start Command** | `npm start` |
| **Instance Type** | Free |

### Step 3.3: Add environment variables

In Render → your service → **Environment**:

| Key | Value |
|-----|--------|
| `DATABASE_URL` | Your Neon connection string from Part 2 |
| `JWT_SECRET` | Any long random string (e.g. `my-super-secret-key-2026-projectx`) |
| `CLIENT_URL` | Leave blank for now — add Vercel URL after Part 4 |

Click **Create Web Service**.

Wait 5–10 minutes for the first deploy. When done you'll get a URL like:

```
https://project-x-api.onrender.com
```

### Step 3.4: Test the API

Open in browser:

```
https://project-x-api.onrender.com/api/health
```

You should see: `{"status":"ok","name":"Project X"}`

---

## Part 4 — Website on Vercel

### Step 4.1: Create Vercel account

1. Go to [vercel.com](https://vercel.com)
2. Sign up with **GitHub**

### Step 4.2: Import project

1. Click **Add New** → **Project**
2. Import `project-x-time-tracker` from GitHub
3. Configure:

| Setting | Value |
|---------|--------|
| **Framework Preset** | Vite |
| **Root Directory** | `client` (click Edit → set to `client`) |
| **Build Command** | `npm run build` |
| **Output Directory** | `dist` |

### Step 4.3: Add environment variable

Before deploying, add:

| Key | Value |
|-----|--------|
| `VITE_API_URL` | `https://project-x-api.onrender.com/api` |

Use **your** Render URL from Part 3.

Click **Deploy**.

When done you get a URL like:

```
https://project-x-time-tracker.vercel.app
```

### Step 4.4: Connect API to Vercel (CORS)

Go back to **Render** → your API → **Environment**:

Update `CLIENT_URL` to your Vercel URL:

```
https://project-x-time-tracker.vercel.app
```

Click **Save Changes** (Render will redeploy).

---

## Part 5 — Test everything

1. Open your **Vercel URL** in the browser
2. Log in: `admin@projectx.io` / `admin123`
3. Try clock in, dashboard, admin pages

If login fails:
- Check `VITE_API_URL` in Vercel is correct (must end with `/api`)
- Check Render logs: Render dashboard → your service → **Logs**
- First API request on Render free tier may take **30–60 seconds** (cold start)

---

## Part 6 — Electron agent (employee PCs)

Update `electron-agent/agent.config.json` on each employee PC:

```json
{
  "apiUrl": "https://project-x-api.onrender.com/api",
  "token": "EMPLOYEE_JWT_TOKEN"
}
```

Employees get the token by logging in on the **Vercel website** and copying `px_token` from browser storage (or you add auto-login later).

---

## Architecture diagram

```
Employee browser  ──►  Vercel (website)
                              │
                              ▼
Employee agent    ──►  Render (API)  ──►  Neon (database)
```

---

## Free tier limits (good to know)

| Service | Free limit |
|---------|------------|
| **Vercel** | Generous for personal/small projects |
| **Render** | API sleeps after 15 min idle — first request wakes it (slow) |
| **Neon** | 0.5 GB storage, enough for testing |

For production with many users, you may upgrade Render ($7/mo) so the API never sleeps.

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| Login fails on Vercel | Check `VITE_API_URL` and redeploy Vercel |
| CORS error | Set `CLIENT_URL` in Render to exact Vercel URL |
| API 500 error | Check Render logs; verify `DATABASE_URL` is correct |
| Database empty | Re-run build on Render or run `npm run db:seed` locally with Neon URL |
| Slow first load | Render free tier cold start — normal |

---

## Quick checklist

```
□ Code on GitHub
□ Neon database created → DATABASE_URL copied
□ Render API deployed → /api/health works
□ Vercel website deployed → VITE_API_URL set
□ CLIENT_URL set in Render to Vercel URL
□ Login works on live site
□ Agent config points to Render API URL
```

---

## Local development after changes

Create `server/.env`:

```
DATABASE_URL="your-neon-connection-string"
JWT_SECRET="local-dev-secret"
CLIENT_URL="http://localhost:5173"
PORT=3001
```

Then:

```bash
npm run dev
```

You can use the **same Neon database** for local dev and production (or create a second Neon project for dev).
