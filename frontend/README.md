# SmartStock Web (React)

Vite + React + TypeScript + MUI. Talks to the NestJS API in `../backend-node/`.

## Develop

```bash
npm install
npm run dev        # http://localhost:5173; /api is proxied to localhost:8080
```

## Deploy on Vercel

The app is deployed as **two Vercel projects**: the API (serverless Node) and
this web app (static). Deploy the API first, then point the web app at it.

1. **API project** — import the repository with root directory `backend-node/`.
   Environment variables: see the table in `backend-node/README.md`
   (`DATABASE_URL`, `JWT_SECRET`, `CORS_ALLOWED_ORIGINS`, `CRON_SECRET`,
   `SCHEDULE_ENABLED=false`, `DB_POOL_MAX=3`).
2. **Web project** — import the repository again with root directory `frontend/`.
   Environment variable:

   | Variable | Value |
   |---|---|
   | `VITE_API_BASE_URL` | the API project's URL, e.g. `https://smartstock-api.vercel.app` (no trailing slash) |

`vercel.json` here rewrites every path to `index.html` so deep links and page
refreshes work with `BrowserRouter`, and marks hashed `/assets/*` immutable.

3. **CORS** — add the web project's URL to the API's `CORS_ALLOWED_ORIGINS`
   (comma-separated if there is more than one) and redeploy the API.

## Checks

```bash
npm run typecheck
npm test
npm run build
```
