# TEST.md: testing strategy

Principle: test the rules that cost money or trust if wrong: stock quantities, concurrency, permissions, forecast math,
PO state transitions. Show REAL test output. Never claim tests pass without running them.

## Commands
- Backend: `cd backend && ./mvnw verify` (needs Docker running for Testcontainers).
- One class: `./mvnw -Dtest=StockServiceIT test`.
- Frontend: `cd frontend && npm test` (Vitest), `npm run lint`, `npm run build`.

## Test pyramid
1. Unit tests (fast, no DB): ForecastService math, PurchaseOrderStateMachine, rounding to pack size, money helpers, CSV parsing.
2. Integration tests (Spring Boot + Testcontainers PostgreSQL 16, real Flyway migrations): repositories, services, REST + security via MockMvc.
3. Frontend component tests (Vitest + Testing Library): forms, role-based menus, error mapping.
4. A few end-to-end checks (manual script, optional Playwright): login -> receive -> usage -> reorder -> PO -> receive.
5. User acceptance testing with real people (script below).

Naming: unit tests `XxxTest`, integration tests `XxxIT`. Test method names describe behavior:
`outMoreThanAvailable_returns409_andLeavesStockUnchanged`.

## Backend test setup notes
- Use a shared Testcontainers Postgres (static container / @ServiceConnection) and the real Flyway migrations. No H2.
- Provide a test JWT secret in src/test/resources/application-test.yml (32+ bytes). Use a helper to mint tokens for each role.
- Clean data between tests with @Transactional rollback or truncation (never truncate flyway_schema_history). Remember
  stock_movements blocks DELETE/UPDATE by trigger: truncate with TRUNCATE ... CASCADE or recreate the container schema per class.
- Inject a fixed Clock for date-based logic.

## Backend test matrix

| ID | Area | Test |
|---|---|---|
| A1 | Auth | Valid login returns token; claims include sub, role, name, exp, iss |
| A2 | Auth | Wrong password, unknown email, inactive user: identical 401 body |
| A3 | Auth | No token -> 401; STAFF on /api/users -> 403; OWNER -> 200 |
| A4 | Auth | User deactivated after login: existing token now rejected (401) |
| A5 | Auth | Role changed after login: new role applies on next request |
| A6 | Users | Duplicate email 409; weak password 400; invalid email 400 |
| A7 | Users | Cannot deactivate/demote self or last active OWNER (409) |
| A8 | Auth | /actuator/health public; other actuator endpoints not exposed |
| I1 | Items | Create with duplicate SKU -> 409; soft delete hides from lists but keeps history |
| I2 | Items | Search matches sku, English and Malay names, case-insensitive |
| I3 | Items | Import CSV: valid rows saved, invalid rows reported with line numbers, whole file rejected on bad header |
| S1 | Stock | IN increases quantity; movement row has quantity_after and user |
| S2 | Stock | USAGE decreases quantity; OUT more than stock -> 409 and nothing changes |
| S3 | Stock | WASTE without reason -> 400; ADJUST without reason -> 400; STAFF ADJUST -> 403 |
| S4 | Stock | ADJUST with countedQuantity computes the signed delta; counted = current -> 400 (no-op) |
| S5 | Stock | Perishable IN without expiry date -> 400 |
| S6 | Stock | CONCURRENCY: stock 5, 10 parallel USAGE of 1 -> exactly 5 succeed, 5 get 409, final quantity 0 |
| S7 | Stock | Database refuses UPDATE/DELETE on stock_movements (trigger) and negative item quantity (CHECK) |
| F1 | Forecast | Chicken example: usage [12,10,11,9,14,20,18], lead 2, safety 10, stock 30, review 3, pack 5 -> avg 13.43, ROP 36.86, reorder yes, suggestion 50 kg |
| F2 | Forecast | Stock above reorder point -> no suggestion |
| F3 | Forecast | On-order quantity reduces/removes the suggestion (R15) |
| F4 | Forecast | Fewer days of data than required -> "not enough data" (falls back to target level if set) |
| F5 | Forecast | Min order qty larger than raw suggestion -> uses min order qty; pack-size rounding always rounds UP |
| F6 | Forecast | No usage at all -> avg 0 -> no suggestion; item without supplier -> flagged, no PO line |
| F7 | Forecast | DailyUsageJob aggregates yesterday's USAGE (Asia/Kuala_Lumpur day boundary), idempotent on re-run |
| P1 | PO | Every allowed transition succeeds; every other transition -> 409 (table-driven test) |
| P2 | PO | Total <= threshold -> APPROVED on submit; above -> PENDING_APPROVAL; only OWNER can approve/reject |
| P3 | PO | Price snapshot: changing supplier price later does not change an existing PO line |
| P4 | PO | Partial receive: IN movement created, qty_received updated, status PARTIALLY_RECEIVED; full -> RECEIVED |
| P5 | PO | Over-receipt allowed with warning; receive on CANCELLED/DRAFT -> 409 |
| P6 | PO | Create from suggestions groups lines by supplier into separate DRAFT POs |
| R1 | Reports | Dashboard numbers match hand-calculated values on a small fixed dataset |
| R2 | Reports | Waste report totals by reason and period; costs use quantity x unit price with HALF_UP rounding |

## Forecast evaluation (stretch, for the report)
Generate 90 days of usage per item with weekend peaks and noise (seeded random, reproducible). Hold out the last 14 days.
Compare SMA7, SMA14 and same-weekday average with MAE and MAPE; store in forecast_evaluations; report which method wins
and why. Include a chart in the thesis.

## Frontend tests
- Login form: validation messages, error from API shown, redirect on success.
- Role guard: STAFF cannot see Reorder/Orders/Users in menu or reach their routes.
- Quantity input: rejects zero/negative, accepts decimals, disables Save while submitting.
- Stock form maps API 409 "Only X left" to a visible message.
- i18n: switching to Bahasa Malaysia changes labels; no missing-key warnings in the console.
- Reorder screen: checkbox selection groups by supplier before calling the API (mock the API).

## Security tests (checklist)
- [ ] Every endpoint has a role rule; try each endpoint with no token, STAFF, MANAGER, OWNER and compare to the matrix
- [ ] SQL injection strings in search/CSV do not break queries (parameterized)
- [ ] Passwords are stored as BCrypt hashes; password_hash never appears in any response or log
- [ ] CORS only allows configured origins; no wildcard
- [ ] Expired and tampered tokens rejected; JWT secret length enforced at startup
- [ ] No secrets in Git history (`git log -p | grep -i secret` spot check, .env ignored)
- [ ] Rate limiting / lockout on login (if implemented) works; otherwise documented as future work
- [ ] Dependencies scanned (`./mvnw dependency-check` or GitHub Dependabot, `npm audit`)

## Performance plan
Seed 1,000+ items and 90 days of movements (script in backend/src/test or a seed profile). Measure p50/p95 response time for:
item search, dashboard, reorder suggestions, stock movement POST. Targets: search and stock POST under 300 ms p95, dashboard and
reorder under 1 s p95 on the deployed instance. Run the concurrency test S6 with 50 threads as a stress variant.
Record machine, dataset size and results in the report (a table).

## User acceptance test (UAT) script
Participants: 3-5 people (restaurant staff/owners if possible). 30 minutes each. Observe, do not help. Tasks:
1. Log in and find "chicken" by typing "ayam". 2. Record 5 kg usage. 3. Record 2 kg waste (spoiled). 4. Receive a delivery against a PO with expiry date.
5. (Manager) Do a stock count that differs by 2 kg. 6. (Manager) Review reorder suggestions and create a PO. 7. (Owner) Approve a PO above threshold
and share it on WhatsApp. 8. Find this week's waste report.
Measure: task success (yes/partial/no), time per task, errors, comments. Finish with the System Usability Scale (SUS, 10 questions) and
3 open questions. Summarize results in a table and list changes made because of them.

## Seed and demo data
Realistic items (ayam/chicken, ikan bilis, santan, cili, beras, telur, minyak masak, sos cili, kotak takeaway, tisu, pencuci pinggan,
sabun tangan), 3 suppliers, 90 days of usage with weekend peaks, a few POs in each status. Use a `dev` profile seeder; never run in production.

## Definition of done for tests
Every feature has tests for the happy path, validation failures, permission failures and the business rules it touches;
`./mvnw verify` and `npm test` pass locally and in CI; no flaky tests (no sleeps; use latches/awaits); test output pasted in the PR/commit notes.
