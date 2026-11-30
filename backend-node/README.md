# SmartStock API — Node port

NestJS + Kysely + `pg` + decimal.js. Same database, same 46-route contract, same
JWTs. The React app and the Spring app are untouched; this directory is a second
implementation of the same API.

See `../docs/api-contract.md` for the frozen contract and
`../smartstock-spring-boot-node-js-backend-migration-assessment.md` for the plan.

## Status

| Phase | Scope | State |
|---|---|---|
| 0 | Frozen contract (`docs/api-contract.md`) | done |
| 1 | Skeleton: config, CORS, error filter, request ids, health, migrations | done |
| 2 | Auth: login, refresh, change-password, me, roles guard, lockout, owner bootstrap | done |
| 3 | Reference data: categories, suppliers, supplier-items, settings | done |
| 4 | Items: CRUD, search paging, CSV import | done |
| 5 | Stock: movements, locking, counts, history | done |
| 6 | Forecast, reorder, reports | done |
| 7 | Purchase orders, receiving, auto-draft, users | done |
| 8 | Jest + Supertest + Testcontainers parity run | |
| 9 | Cutover | |

## Run it

```bash
# from the repository root: start Postgres
docker compose up -d db

# from backend-node/
npm install
npm run migrate     # applies backend/src/main/resources/db/migration/*.sql
npm run start:dev   # http://localhost:8080
```

Environment comes from the project-root `.env` (the same file the Spring app
reads), so `DB_*`, `JWT_SECRET` and `BOOTSTRAP_OWNER_*` need no duplication.
`DATABASE_URL` overrides the `DB_*` parts when set, which is what Render/Neon
provides.

```bash
npm run typecheck
npm test
npm run build

# contract smoke test against a running server
SMOKE_BASE_URL=http://localhost:8080 \
SMOKE_EMAIL=owner@smartstock.local SMOKE_PASSWORD=... \
node scripts/smoke-auth.mjs
```

## Layout

```
src/
  config/     env loading, typed config, database URL
  common/     error types, error filter, request id, decimal helpers, KL dates, validation
  db/         Kysely instance, table types, migration runner
  auth/       login, JWT guard, roles guard, lockout, owner bootstrap
  health/     /health and /actuator/health
  categories/ suppliers/ items/ stock/ settings/  feature modules
  forecast/   reorder maths, daily usage job, forecast evaluation
  report/     summary, waste, expiring
```

## Parity rules the code enforces

- **Money and quantities never become a JS float.** `pg` returns `NUMERIC` as a
  string; `src/common/decimal.ts` does the arithmetic with `decimal.js` and only
  `toJsonNumber()` converts at the JSON boundary.
- **Dates that mean a day stay strings.** The `DATE` type parser returns
  `YYYY-MM-DD` so a Kuala Lumpur date cannot shift by a timezone offset.
- **Ids are numbers.** `BIGSERIAL` comes back from `pg` as text; the `INT8`
  parser converts it so the JSON matches Jackson's `Long`.
- **Errors keep the Spring envelope** `{status, error, message, path, timestamp,
  requestId?, fields?}` and the same status codes (including 423 for a locked
  account).
- **JWTs are compatible both ways**: HS256, issuer `smartstock-api`, claims
  `sub`/`role`/`name`/`jti`. A token issued by the Spring app verifies here, so
  nobody has to sign in again after the cutover.
- **A valid token is not enough**: the user must still exist and be active.

## Deliberate deviation: migrations

The assessment suggested `node-pg-migrate`. This port instead runs the existing
Flyway files from `backend/src/main/resources/db/migration` directly
(`src/db/migrate.ts`):

- the schema keeps exactly one home, so the two implementations cannot drift;
- `V1__init.sql` and the immutability trigger are the files already reviewed and
  tested;
- a database Flyway already migrated is detected through `flyway_schema_history`
  and not replayed;
- an applied file whose bytes changed fails loudly, because applied migrations
  are immutable.

The runner records what it applied in `node_schema_migrations`. If you would
rather use `node-pg-migrate`, it needs a copy of the SQL in its own naming
scheme, which reintroduces the drift this avoids.
