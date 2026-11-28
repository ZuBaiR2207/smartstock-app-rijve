# Learning Docker and CI/CD from SmartStock

This is a hands-on lab book. Every lab uses this repository's real files, so by the end you have
run, built, shipped and re-deployed the application yourself rather than reading about it.

Two artefacts drive everything:

| Artefact | Produced by | Needs |
|---|---|---|
| `backend/target/smartstock-api-*.jar` | `./mvnw verify` | JDK 21 + Docker (Testcontainers) |
| `frontend/dist/` | `npm run build` | Node 22 |

**Vocabulary you need before Lab 1**

| Word | Meaning here |
|---|---|
| Image | A frozen filesystem + start command. `postgres:16`, `smartstock-api:local`. |
| Container | A running copy of an image. You can run many from one image. |
| Volume | Storage owned by Docker, mounted into a container so data outlives the container. |
| Port mapping | `host:container`. `5432:5432` means "my laptop's 5432 reaches the container's 5432". |
| Network | A private DNS zone. Containers on the same network reach each other by **service name**. |
| CI | Build + test every push, automatically, on a clean machine. |
| CD | Take the green build and put it in front of users, automatically. |

---

# Part A — Docker

## Lab 1: run the stack and prove the volume works

```bash
cd <project root>
docker compose up -d
docker compose ps                      # STATUS should say healthy
docker compose logs -f db              # Ctrl+C to stop watching
```

The app itself is not in compose; run it on the host:

```bash
cd backend && ./mvnw spring-boot:run   # terminal 1
cd frontend && npm run dev             # terminal 2
```

**Prove persistence.** Insert a row, destroy the container, start it again:

```bash
docker compose exec db psql -U smartstock -d smartstock -c \
  "select count(*) from items;"

docker compose down                     # container gone, volume kept
docker compose up -d
docker compose exec db psql -U smartstock -d smartstock -c \
  "select count(*) from items;"         # same number
```

Now the destructive one, only if you are happy to lose the dev data:

```bash
docker compose down -v                  # -v also removes the pgdata volume
```

Record in your log book: *what survived `down`, what did not survive `down -v`*.

**Why it matters:** this is the same distinction as "restarting the app" versus "restoring a
database backup" in production. Railway's Postgres plugin is a managed volume, but the concept is
identical.

## Lab 2: read `docker-compose.yml` line by line

Open `docker-compose.yml` beside this table and annotate your copy.

| Line | What it does | Why it is written that way |
|---|---|---|
| `services:` | Declares containers | Compose is a description of a *set* of containers; here there is one |
| `db:` | Service name | Also the hostname other containers use on the compose network |
| `image: postgres:16` | Base image, pinned major | `latest` would silently jump to 17 and refuse the existing data directory |
| `container_name: smartstock-db` | Fixed container name | So docs' `docker compose exec db` and `docker ps` are predictable |
| `restart: unless-stopped` | Restart policy | Survives a Docker Desktop restart without you remembering |
| `POSTGRES_DB: ${DB_NAME:-smartstock}` | Env with default | Reads `.env`; the `:-` value is the fallback |
| `ports: "5432:5432"` | host:container | Left side is how `localhost:5432` from Spring Boot reaches it |
| `volumes: pgdata:/var/lib/postgresql/data` | Named volume | Data lives outside the container layer |
| `healthcheck.test: pg_isready ...` | Readiness probe | Distinguishes "process started" from "accepting connections" |
| `interval: 5s`, `retries: 10` | Probe cadence | Up to ~50 s of grace before `unhealthy` |
| `volumes: pgdata:` | Declares the volume | Names it so Docker manages it separately from the container |

Two gotchas worth writing down:

1. `POSTGRES_PASSWORD` is only applied **when the volume is first initialised**. Changing it in
   `.env` afterwards does nothing; the old password stays inside the volume. This is the
   "password authentication failed" row in DEBUG.md.
2. Spring Boot reads the same `.env` through `spring.config.import` in `application.yml`, so
   there is one source of truth for `DB_USER` / `DB_PASSWORD`.

## Lab 3: build and run the production image

`backend/Dockerfile` is a **multi-stage build**: a fat build stage, a slim runtime stage.

```bash
cd backend
docker build -t smartstock-api:local .
docker images smartstock-api:local          # note the size, ~300 MB
docker history smartstock-api:local | head  # see the layers
```

Run it against the compose database. On Windows/macOS, `host.docker.internal` is how a container
reaches a port published on your machine:

```bash
docker run --rm -p 8081:8080 \
  -e DB_URL=jdbc:postgresql://host.docker.internal:5432/smartstock \
  -e DB_USER=smartstock \
  -e DB_PASSWORD=change_me \
  -e JWT_SECRET="local-test-secret-at-least-32-characters-long" \
  smartstock-api:local
```

Then in another terminal:

```bash
curl -s localhost:8081/actuator/health     # {"status":"UP"}
docker ps                                   # your container, port 8080->8081
```

**Why `-DskipTests` inside the Dockerfile is correct:** tests belong in CI, where failures are
visible and reported. A deploy build that silently runs tests doubles build time and hides results
in image layers. You will meet the opposite opinion in tutorials; be able to argue yours.

## Lab 4: add the API to compose (exercise)

This is where Docker networking clicks. Add a second service:

```yaml
  api:
    build: ./backend
    depends_on:
      db:
        condition: service_healthy
    environment:
      DB_URL: jdbc:postgresql://db:5432/smartstock   # "db" = the service name
      DB_USER: ${DB_USER:-smartstock}
      DB_PASSWORD: ${DB_PASSWORD:-change_me}
      JWT_SECRET: ${JWT_SECRET:?set JWT_SECRET in .env}
      CORS_ALLOWED_ORIGINS: http://localhost:5173
      BOOTSTRAP_OWNER_EMAIL: ${BOOTSTRAP_OWNER_EMAIL:-owner@smartstock.local}
      BOOTSTRAP_OWNER_PASSWORD: ${BOOTSTRAP_OWNER_PASSWORD:?set it in .env}
    ports:
      - "8080:8080"
```

Then `docker compose up --build -d` and `curl localhost:8080/actuator/health`.

Things to notice and write up:

- `DB_URL` uses **`db`**, not `localhost`. Inside the network, `localhost` is the API container
  itself. This single misunderstanding causes most "connection refused" bugs.
- `depends_on ... condition: service_healthy` is why the healthcheck exists: without it, the API
  starts before Postgres accepts connections and Flyway fails on boot.
- `${JWT_SECRET:?...}` — the `:?` form **fails the command** when the variable is missing, which is
  much safer than starting with an empty secret.
- Your frontend still runs on the host (`npm run dev`), so CORS must allow `http://localhost:5173`.

## Lab 5: image size and layer caching

```bash
cd backend
time docker build -t smartstock-api:local .          # first build
touch src/main/java/com/smartstock/smartstock_api/SmartstockApiApplication.java
time docker build -t smartstock-api:local .          # code change
# then change a dependency version in pom.xml and rebuild again
```

Expect: the code change rebuilds only from `COPY src src` onward, because `pom.xml` and
`dependency:go-offline` are in an earlier, unchanged layer. Record the three timings — that table
is the concrete evidence for "layer caching" in Chapter 2.

---

# Part B — Continuous Integration

## Lab 6: run exactly what CI will run

```bash
cd backend && ./mvnw -B verify
cd ../frontend && npm ci && npm run typecheck && npm test && npm run build
```

| Local habit | CI version | Why |
|---|---|---|
| `./mvnw -o verify` | `./mvnw -B verify` | `-o` is offline; a fresh runner has an empty `~/.m2` |
| `npm install` | `npm ci` | Installs exactly `package-lock.json`, fails if it drifted |
| `npm run build` only | typecheck + test + build | Compiling is not testing |
| Docker Desktop already running | provided by `ubuntu-latest` | Testcontainers starts `postgres:16` itself |

Note the backend suite really does need Docker: `TestcontainersConfiguration` starts a disposable
Postgres, Flyway migrates it, and each test class runs against a real schema. That is why the
pipeline must not run the backend job on a runner without a Docker daemon.

## Lab 7: the pipeline itself

Create `.github/workflows/ci.yml`:

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:

jobs:
  backend:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: '21'
          cache: maven
      - name: Build and test
        working-directory: backend
        run: chmod +x mvnw && ./mvnw -B verify
      - uses: actions/upload-artifact@v4
        with:
          name: api-jar
          path: backend/target/*.jar

  frontend:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: frontend
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
          cache: npm
          cache-dependency-path: frontend/package-lock.json
      - run: npm ci
      - run: npm run typecheck
      - run: npm test
      - run: npm run build
      - uses: actions/upload-artifact@v4
        with:
          name: web-dist
          path: frontend/dist
```

Push it (a remote is required — the repository currently has none):

```bash
git remote add origin https://github.com/<you>/smartstock.git
git push -u origin main
```

Watch the **Actions** tab. Then break something on purpose — change one assertion in
`AutoReorderIT` from `hasSize(1)` to `hasSize(2)`, push to a branch, open a pull request, and watch
the check fail on the PR before merge. That is the whole point of CI: **the failure is visible
before it reaches `main`.**

## Lab 8: measure the cache

Run the workflow once, note total duration, then push any trivial commit (a comment) and compare.

| Run | backend | frontend |
|---|---|---|
| Cold (no cache) | | |
| Warm (cache hit) | | |

`cache: maven` and `cache: npm` persist `~/.m2` and `~/.npm`. Explain in the report why Maven's
cache matters more here: the Spring Boot + Testcontainers dependency set is large, and your 58
integration tests spend their time starting contexts, not downloading.

## Lab 9: inspect the artefacts

From a finished run, download `api-jar` and `web-dist` from the run's summary page. Unzip and check
`dist/index.html` and `dist/assets/*.js` exist. This is "the same bytes that would ship", which is
exactly what the deploy step should consume.

---

# Part C — Continuous Deployment

## Lab 10: deploy once, then deploy per pull request

Follow `DEPLOY.md`:

1. **Railway** → new project → PostgreSQL plugin → service from the repo, root `backend`, so its
   `Dockerfile` is used. Set `DB_URL`, `DB_USER`, `DB_PASSWORD`, `JWT_SECRET`,
   `CORS_ALLOWED_ORIGINS`, `BOOTSTRAP_OWNER_EMAIL`, `BOOTSTRAP_OWNER_PASSWORD`. Flyway migrates on
   boot. Confirm `https://<api>/actuator/health`.
2. **Vercel** → import repo, root `frontend`, framework Vite. Set `VITE_API_BASE_URL` to the
   Railway URL (no trailing slash, no `/api`). `vercel.json` rewrites every path to `index.html`
   so `/orders/12` works on refresh.
3. Put the Vercel domain into `CORS_ALLOWED_ORIGINS` on Railway and redeploy the API.

Two failures you should cause on purpose, because examiners love this section:

- **Wrong build-time variable.** Set `VITE_API_BASE_URL` to `http://localhost:8080` on Vercel and
  redeploy. The login page loads, and sign-in fails with a network error, because Vite *compiled*
  that URL into the bundle. Variables prefixed `VITE_` are not read at runtime.
- **Missing CORS origin.** Deploy a Vercel **preview** for a branch; previews get their own URL, so
  the API rejects it until you add that origin. The API looks healthy; only the browser console
  shows the block.

Then open the deployed site and complete a real flow: sign in, record usage, see the gauge move.

## Lab 11: verify the deployment, do not assume it

Add a job that only runs after deploy, using `needs:` and a repository variable for the URL:

```yaml
  smoke:
    needs: [backend, frontend]
    runs-on: ubuntu-latest
    steps:
      - name: Health endpoint answers
        run: |
          body=$(curl -fsS "${{ vars.API_URL }}/actuator/health")
          echo "$body"
          echo "$body" | grep -q '"status":"UP"'
      - name: Private endpoint rejects anonymous callers
        run: test "$(curl -s -o /dev/null -w '%{http_code}' "${{ vars.API_URL }}/api/items")" = "401"
```

A deploy that returns HTTP 200 for `index.html` while the API is broken is the most common false
"success". These two assertions catch it.

## Lab 12: migrations and rollback

Your schema is owned by Flyway (`backend/src/main/resources/db/migration/V1__init.sql`), and the
working agreement says **never edit an applied migration**. So:

- Rolling back code does **not** roll back the schema. If you deploy a `V2` that adds a column and
  then roll back to the old image, the old code still runs against the new schema — which works only
  because added columns are usually backwards compatible. Dropping one is not.
- Correct rollback = deploy a new migration that undoes the change (`V3__drop_x.sql`), then deploy
  the older application image. Practise it once on a throwaway Railway service:
  add a nullable column in `V2`, deploy, roll back the image, then add `V3`.

## Lab 13 (stretch): publish an image to GHCR

```yaml
  image:
    needs: backend
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write
    steps:
      - uses: actions/checkout@v4
      - uses: docker/login-action@v3
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}
      - uses: docker/build-push-action@v6
        with:
          context: backend
          push: true
          tags: |
            ghcr.io/${{ github.repository_owner }}/smartstock-api:latest
            ghcr.io/${{ github.repository_owner }}/smartstock-api:${{ github.sha }}
```

The SHA tag is the useful one: a rollback becomes `docker pull ...:<sha>` or pointing Railway at a
previous image, instead of "revert the commit and hope the build is reproducible".

---

# Pitfalls table (paste ready)

| Symptom | Cause | Fix |
|---|---|---|
| `Connection to localhost:5432 refused` | Postgres container not up | `docker compose up -d`, `docker compose ps` |
| `password authentication failed` | `.env` password changed after the volume was created | dev only: `docker compose down -v` |
| `port is already allocated` | Another Postgres on 5432 | change the left side of `ports:` |
| API container cannot reach DB | Used `localhost` inside the container | use the service name `db` |
| Flyway fails on boot in compose | API started before DB was ready | `depends_on: condition: service_healthy` |
| CI backend job fails at startup | No Docker daemon for Testcontainers | use `ubuntu-latest`, not a bare container runner |
| `mvnw: Permission denied` on CI | Exec bit not preserved | `chmod +x mvnw` in the step |
| Maven CI fails resolving deps | `-o` (offline) copied from local habit | drop `-o` |
| Deployed site calls localhost | `VITE_API_BASE_URL` wrong at build time | set it on Vercel, redeploy |
| Browser shows CORS error, API healthy | Frontend origin not in `CORS_ALLOWED_ORIGINS` | add the exact origin, redeploy API |
| Actions minutes burn fast | Two jobs, Testcontainers pulls | cache Maven/npm, avoid `-o` tricks, keep one IT class |

---

# What each lab gives your report

| Report section | Evidence from this lab book |
|---|---|
| 2.6 Containerisation: Docker | Labs 1–5, compose annotation table, image size + rebuild timings |
| 2.8 Cloud deployment | Lab 10, deployed URLs, the two deliberate failures |
| 4.12 Deployment architecture | Parts A and C: diagram of Vercel → Railway API → Postgres, plus the Dockerfile stages |
| 4.13 System testing | Lab 6/7: CI run IDs, green and red runs, test counts (84 backend, 17 frontend) |
| 4.15 Security implementation | Lab 11 smoke job, Lab 10 CORS exercise, secrets as variables |
| 5.4 Future work | Lab 13, plus things deliberately not built (automatic supplier email, rate limiting) |

Keep a log book entry per lab: date, command, what you expected, what happened, what you learned.
That log is worth real marks because it proves the pipeline ran rather than being described.
