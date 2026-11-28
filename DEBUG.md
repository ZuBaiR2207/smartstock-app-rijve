# DEBUG.md: troubleshooting playbook

## Method (always in this order)
1. Reproduce: exact steps, input, user role. 2. Read the FIRST error in the log (not the last). 3. Find the layer:
browser -> network tab -> API log -> service -> database. 4. Form one hypothesis, test it with the smallest change or a query.
5. Fix the cause, add a test that would have caught it, commit. Do not change several things at once.

## First-aid commands
```
docker compose ps                                   # is Postgres up and healthy?
docker compose logs -f db                           # database log
docker compose exec db psql -U smartstock -d smartstock
  \dt                                               # list tables
  SELECT * FROM flyway_schema_history;              # which migrations ran, success flag
  SELECT id,sku,quantity FROM items ORDER BY id;
cd backend && ./mvnw spring-boot:run                # read startup log from the top
./mvnw -q dependency:tree | grep -i jackson          # check Jackson 2 vs 3
curl -i http://localhost:8080/actuator/health        # 200 (public) expected once SecurityConfig exists
curl -i -X POST localhost:8080/api/auth/login -H 'Content-Type: application/json' -d '{"email":"...","password":"..."}'
curl -i localhost:8080/api/items -H "Authorization: Bearer <token>"
```
Frontend: browser DevTools -> Network (status, request/response body, CORS errors) and Console.

## Symptom -> cause -> fix

| Symptom | Likely cause | Fix |
|---|---|---|
| App fails on start: Unsupported Database: PostgreSQL | Flyway needs the PostgreSQL module | Add org.flywaydb:flyway-database-postgresql (or the Boot 4 flyway starter) |
| Connection refused / Connection to localhost:5432 failed | Postgres not running or wrong env | `docker compose up -d`; check DB_URL/DB_USER/DB_PASSWORD; port 5432 not used by another Postgres |
| password authentication failed | .env password differs from the existing volume's password | Data volume keeps the first password. Dev only: `docker compose down -v` then up (DESTROYS data) |
| Flyway: checksum mismatch / validate failed | An applied migration file was edited | Never edit applied migrations. Dev only: reset DB with `down -v`. Otherwise add a new V file |
| Flyway: migration failed halfway | SQL error; history row marked failed | Fix SQL; in dev reset DB. In shared/prod use `flyway repair` only after understanding the failure |
| Schema-validation: wrong column type / missing column | Entity does not match the table (e.g. Integer vs numeric, camelCase name) | Use BigDecimal for NUMERIC; @Column(name="...") or snake_case naming; fix entity, not V1 |
| Hibernate: no session / LazyInitializationException | open-in-view is false (correct) and a lazy field is read outside the transaction | Map to DTO inside the @Transactional service, or use join fetch / projection |
| 401 on every request | Missing/expired token, wrong secret, issuer mismatch, user inactive | Decode token (jwt.io offline or locally), check exp/iss, same JWT_SECRET for encoder and decoder, user active in DB |
| 403 for a user who should have access | Role not mapped to ROLE_<ROLE> or wrong @PreAuthorize | Check the converter's authorities; remember role comes from the DB |
| 403 on POST only, GET works | CSRF still enabled | Disable CSRF for the stateless API in SecurityConfig |
| Browser: CORS policy blocked / preflight fails | Origin not allowed or OPTIONS blocked by security | CorsConfigurationSource with exact origin from CORS_ALLOWED_ORIGINS, allow Authorization header and methods, apply before security filters |
| Works in Postman, fails in browser | CORS (above) | See above; in dev use the Vite proxy for /api |
| JWT secret too short / WeakKeyException at startup | HS256 needs >= 32 bytes | Generate with `openssl rand -base64 48` |
| ClassNotFound / NoSuchMethod with Jackson | Mixed Jackson 2 and 3 (e.g. JJWT jackson, old libs) | Use tools.jackson.* in Boot 4 code; remove jjwt-jackson; check `dependency:tree` |
| JSON dates look different from before | Jackson 3 writes ISO-8601 strings, not numeric timestamps | Expect ISO strings in the frontend; do not parse numbers |
| 409 "Only X left" but UI shows more stock | Stale UI cache | Invalidate item queries after every stock mutation; refetch on window focus |
| Deadlock / lock timeout under load | Movements locking items in different orders, long transactions | Lock rows in a consistent order (by item id), keep transactions short, no remote calls inside |
| Quantity off by 0.001 | Used double/float or compared with equals | BigDecimal everywhere, compareTo, setScale(3, HALF_UP) |
| "Yesterday's usage" wrong around midnight | UTC vs Asia/Kuala_Lumpur day boundary | Convert instants to LocalDate in Asia/Kuala_Lumpur before aggregating; test with a fixed Clock |
| Forecast returns nothing | Less than the required days of data or no supplier link | Check daily_usage rows, settings.forecast_days, supplier_items for the item |
| Insert into stock_movements blocked in tests | Immutability trigger on DELETE/UPDATE | Tests must not delete rows; use TRUNCATE or fresh containers |
| Testcontainers cannot start | Docker not running / no permission | Start Docker Desktop; run `docker ps`; on Linux add user to docker group |
| Port 8080 or 5173 already in use | Old process still running | Find with `lsof -i :8080` (macOS/Linux) or `netstat -ano | findstr 8080` (Windows) and stop it |
| Vite proxy returns 404/502 | API not running or proxy target wrong | Run API on :8080; vite.config server.proxy '/api' -> http://localhost:8080 |
| React Router page 404 after refresh on Vercel | SPA rewrite missing | Add vercel.json rewrite of all paths to /index.html |
| Railway: app crashes on boot | Wrong DB URL format or port, low memory | Spring needs a jdbc: URL (build SPRING_DATASOURCE_URL from the host/port/db); bind to the PORT env (server.port=${PORT:8080}); set -XX:MaxRAMPercentage=70 and consider 1 GB RAM |
| Missing translation shows the key | Key not in ms.json/en.json | Add to both files; enable i18next missing-key logging in dev |
| CSV import garbled Malay text | Encoding not UTF-8, BOM | Read as UTF-8, strip BOM, document the template; export with UTF-8 BOM for Excel |
| PDF text cut off or wrong font | jsPDF default font lacks characters | Use only standard characters or embed a font; test with Malay names |

## Reading Spring logs
Start at the first "ERROR" or "Caused by" line near the top of the stack trace; the root cause is the LAST "Caused by".
Set `logging.level.org.springframework.security=DEBUG` temporarily to see why a request was denied (turn it off after).
Set `spring.jpa.show-sql=true` temporarily to see queries (turn it off after; never in production).

## Debugging stock bugs
Reconstruct from history: `SELECT created_at,type,quantity,quantity_after,user_id FROM stock_movements WHERE item_id=? ORDER BY id;`
Each quantity_after should equal the previous quantity_after + quantity. The latest quantity_after should equal items.quantity.
If not, a code path changed items.quantity outside StockService (violates R2): find it and remove it.

## Asking an AI for help (template)
```
Goal: <what I wanted>
Steps: <what I did, role, input>
Expected: <...>   Actual: <...>
Error (first error + root cause line, trimmed): <paste>
Relevant files: <paths>   Recent change: <what changed>
Rules: read FREEBUFF.md and DEBUG.md. Find the root cause before editing. Explain it, then propose the smallest fix and a test.
Do not touch applied migrations or add dependencies without asking.
```
Never paste secrets, tokens, .env values or real customer data. Redact them first.

## When stuck for more than 30 minutes
Write down what you know, revert to the last working commit (`git stash` or `git switch`), re-apply changes in smaller steps,
or ask your supervisor/peer. Record the lesson in this file.
