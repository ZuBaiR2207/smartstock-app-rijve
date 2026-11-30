# Deploying SmartStock on Vercel

Two supported setups. The recommended one is a **single Vercel project** that
serves the React site and the API together from one origin.

## Recommended: one project, whole application

Import the repository with **Root Directory = repository root** (leave the
default). `vercel.json` at the root does everything:

- installs and builds `backend-node/` and `frontend/`;
- serves `frontend/dist` for every page (`/` deep links fall back to
  `index.html`, so `BrowserRouter` works);
- routes `/api/*`, `/actuator/*` and `/health` to the serverless function in
  `api/index.js`, which runs the whole Nest app;
- registers the two night jobs as Vercel Cron (16:10 and 16:30 UTC = 00:10 and
  00:30 Kuala Lumpur).

Because site and API share an origin, the frontend calls `/api/...` directly:
no `VITE_API_BASE_URL`, no CORS configuration.

### Environment variables (Vercel dashboard → Settings → Environment Variables)

| Variable | Value |
|---|---|
| `DATABASE_URL` | from Neon/Supabase, must include `?sslmode=require` |
| `JWT_SECRET` | the **same** value the Spring app used, so existing tokens keep working (min 32 bytes) |
| `CRON_SECRET` | any random string; Vercel Cron sends it as `Authorization: Bearer <secret>` |
| `SCHEDULE_ENABLED` | `false` — serverless instances have no long-lived timers |
| `DB_POOL_MAX` | `3` — each warm instance holds its own pool |
| `JWT_ISSUER` | leave unset (defaults to `smartstock-api`) |
| `BOOTSTRAP_OWNER_EMAIL` / `BOOTSTRAP_OWNER_PASSWORD` | optional; seeds the owner on a fresh database |

### Before first use

Apply the schema to the production database once, from a machine with access:

```bash
cd backend-node
DATABASE_URL=... npm run migrate
```

Safe to re-run; applied migrations are never replayed.

## Alternative: two separate projects

Deploy `backend-node/` and `frontend/` as two Vercel projects (details in
`backend-node/README.md` and `frontend/README.md`). Use this only if you want
the API on its own domain:

1. API project (root `backend-node/`): same environment variables as above.
2. Web project (root `frontend/`): set `VITE_API_BASE_URL` to the API URL.
3. Add the web URL to the API's `CORS_ALLOWED_ORIGINS` and redeploy the API.

## Notes

- The database itself is **not** on Vercel; use Neon, Supabase or another
  managed Postgres and point `DATABASE_URL` at it.
- `CRON_SECRET` guards `GET /api/cron/daily-usage` and
  `GET /api/cron/auto-draft`; with no secret configured the endpoints stay
  closed.
- Local development is unchanged: `docker compose up -d db`, then
  `npm run start:dev` in `backend-node/` and `npm run dev` in `frontend/`.
