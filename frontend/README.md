# SmartStock Web (React)

Vite + React + TypeScript + MUI. Talks to the NestJS API in `../backend-node/`.

## Develop

```bash
npm install
npm run dev        # http://localhost:5173; /api is proxied to localhost:8080
```

## Deploy on Vercel

The recommended setup deploys the **whole application as one Vercel project**
(site + API from a single origin, no CORS needed) — see
`../docs/deploy-vercel.md`. In that setup no environment variable is needed
here; the frontend simply calls `/api/...`.

To deploy this app on its own instead, import the repository with root
directory `frontend/`; `vercel.json` handles the SPA rewrites. One variable:

| Variable | Value |
|---|---|
| `VITE_API_BASE_URL` | the API project's URL, e.g. `https://smartstock-api.vercel.app` (no trailing slash) |

Then add the web project's URL to the API's `CORS_ALLOWED_ORIGINS`.

## Checks

```bash
npm run typecheck
npm test
npm run build
```
