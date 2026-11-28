# Deploying SmartStock

Two pieces: the Spring Boot API and Postgres on Railway, the React app on Vercel.

## 1. API and database on Railway

1. Create a Railway project and add a **PostgreSQL** plugin.
2. Add a service from this repository with **Root Directory** `backend`. Railway sees the
   `backend/Dockerfile` and builds it.
3. Set these variables on the API service (Railway's Postgres plugin provides `DATABASE_URL`;
   use its host, port, database, user and password fields for the names below):

   | Variable | Value |
   |---|---|
   | `DB_URL` | `jdbc:postgresql://<host>:<port>/<database>` |
   | `DB_USER` | database user |
   | `DB_PASSWORD` | database password |
   | `JWT_SECRET` | at least 32 random characters (`openssl rand -base64 48`) |
   | `CORS_ALLOWED_ORIGINS` | the Vercel URL, e.g. `https://smartstock.vercel.app` |
   | `BOOTSTRAP_OWNER_EMAIL` | owner sign-in email |
   | `BOOTSTRAP_OWNER_PASSWORD` | owner password, 12+ characters |

   `BOOTSTRAP_OWNER_*` only creates the owner when the users table is empty, so set both before
   the first start. Flyway runs the migrations automatically on boot.

4. Generate a public domain for the API and check `https://<api>/actuator/health` returns
   `{"status":"UP"}`.

## 2. Frontend on Vercel

1. Import the repository, set **Root Directory** `frontend`. Vercel detects Vite.
2. Add an environment variable `VITE_API_BASE_URL` pointing at the Railway API, for example
   `https://smartstock-api.up.railway.app` (no trailing slash, no `/api`).
3. Deploy. `frontend/vercel.json` rewrites all routes to `index.html` so deep links work.
4. Put the resulting Vercel domain into `CORS_ALLOWED_ORIGINS` on Railway and redeploy the API.

## 3. After the first deploy

- Sign in as the bootstrap owner, open **Users** and create the manager and staff accounts.
- Open **Suppliers**, add each supplier, then "Item prices" for every item they deliver.
- Set the approval threshold in the `settings` row (500.00 by default). The owner is the only
  role that can approve orders above it.

## Notes

- Never commit `.env`; production configuration lives in Railway/Vercel variables.
- The API exposes only `/actuator/health` publicly; everything else needs a JWT.
- CORS is a fixed allow-list from `CORS_ALLOWED_ORIGINS` (comma-separated, no wildcard).
- Uploads are not used; the CSV import posts multipart to `/api/items/import`.
