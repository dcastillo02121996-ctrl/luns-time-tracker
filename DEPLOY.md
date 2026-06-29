# Deploy LUNS online (Vercel + Render + Neon)

LUNS is **two apps**: the **website** (React) and the **API** (Node.js). Vercel hosts the website; Render hosts the API and webhooks.

```
Browser → Vercel (client) → Render (server) → Neon (PostgreSQL)
                ↑                    ↑
           GHL / Stripe OAuth & webhooks hit Render only
```

---

## Before you start

- [ ] GitHub account + repo with this project pushed
- [ ] [Neon](https://neon.tech) account (free PostgreSQL)
- [ ] [Render](https://render.com) account (free API hosting)
- [ ] [Vercel](https://vercel.com) account (free frontend hosting)
- [ ] Stripe + GHL OAuth apps (optional, for Integrations tab)

---

## Step 1 — PostgreSQL on Neon

1. Create a Neon project → copy the **connection string** (`postgresql://...?sslmode=require`).
2. Open `server/prisma/schema.prisma` and change the datasource:

   ```prisma
   datasource db {
     provider = "postgresql"   // was sqlite
     url      = env("DATABASE_URL")
   }
   ```

3. Locally (one time), with Neon URL in `server/.env`:

   ```bash
   cd server
   npx prisma db push
   npm run db:seed
   ```

> **Local tip:** Keep `sqlite` for offline dev, or use a Neon *branch* for local + production parity.

---

## Step 2 — Deploy API on Render

1. Render → **New → Blueprint** (or Web Service) → connect GitHub repo.
2. Use settings from `render.yaml` (root dir: **`server`**).
3. Set environment variables:

| Variable | Required | Example |
|----------|----------|---------|
| `DATABASE_URL` | Yes | Neon PostgreSQL URL |
| `JWT_SECRET` | Yes | long random string |
| `CLIENT_URL` | Yes | `https://your-app.vercel.app` |
| `API_PUBLIC_URL` | Yes | `https://your-api.onrender.com` |
| `INTEGRATION_ENCRYPTION_KEY` | Recommended | long random string |
| `GHL_CLIENT_ID` / `GHL_CLIENT_SECRET` | OAuth | From GHL Marketplace |
| `STRIPE_SECRET_KEY` / `STRIPE_CONNECT_CLIENT_ID` | OAuth | From Stripe |
| `GHL_WEBHOOK_SECRET` | Webhooks | random string |
| `STRIPE_WEBHOOK_SECRET` | Webhooks | from Stripe dashboard |
| `OPENAI_API_KEY` | Support AI | `sk-...` |
| `OPENAI_MODEL` | Optional | `gpt-4o-mini` |
| `SUPPORT_AI_AUTO_REPLY` | Phase 3 auto-reply | `true` (set `false` to disable) |
| `NOTION_API_TOKEN` | AI knowledge import | from notion.so/my-integrations |
| `NOTION_KB_DATABASE_ID` | Optional bulk KB sync | database ID from Notion |

4. Deploy → copy your API URL (e.g. `https://luns-api.onrender.com`).

**Register OAuth redirect URLs** (exact match):

- Stripe: `https://YOUR-API.onrender.com/api/lcp/integrations/stripe/callback`
- GHL: `https://YOUR-API.onrender.com/api/lcp/integrations/ghl/callback`

---

## Step 3 — Deploy website on Vercel

1. Vercel → **Add Project** → import same GitHub repo.
2. **Root Directory:** `client`
3. **Environment variable:**

   ```
   VITE_API_URL=https://YOUR-API.onrender.com/api
   ```

4. Deploy → copy URL (e.g. `https://luns.vercel.app`).

5. Go back to Render → set `CLIENT_URL=https://luns.vercel.app` → redeploy API.

---

## Step 4 — Smoke test

- [ ] Open Vercel URL → login works
- [ ] LCP → Integrations → Connect Stripe / GHL (if configured)
- [ ] Create a support ticket → AI draft appears (if `OPENAI_API_KEY` set)
- [ ] Approve draft → reply sends to client in GHL (SMS if phone on file, else email)
- [ ] If GHL was connected before Support AI: **disconnect and reconnect** GHL so OAuth includes `conversations.write`
- [ ] Clock in / dashboard loads

---

## Checklist before going live

| Area | Check |
|------|--------|
| Security | Strong secrets; never commit `.env` |
| CORS | `CLIENT_URL` matches Vercel URL exactly (no trailing slash) |
| Database | PostgreSQL on Neon, not SQLite |
| Render free tier | Sleeps after ~15 min idle — upgrade for production |
| Webhooks | GHL + Stripe URLs use `API_PUBLIC_URL` (HTTPS) |
| Admin password | Change seed passwords after first login |

---

## File reference

| File | Purpose |
|------|---------|
| `render.yaml` | Render API service template |
| `client/vercel.json` | Vercel SPA routing |
| `client/.env.example` | `VITE_API_URL` for builds |
| `server/.env.example` | All server env vars |

---

## Troubleshooting

**Login fails on Vercel**  
→ Check `VITE_API_URL` points to Render `/api` and Render `CLIENT_URL` matches Vercel.

**OAuth redirect error**  
→ Callback URLs in Stripe/GHL must match `API_PUBLIC_URL` exactly.

**Database errors after deploy**  
→ Confirm `schema.prisma` provider is `postgresql` and `DATABASE_URL` is Neon URL.

**AI drafts not generating**  
→ Set `OPENAI_API_KEY` on Render and redeploy.
