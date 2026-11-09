# SmartStock: project guide for Claude Code

Web-based inventory and ordering system for Malaysian restaurants (university final year project, BIT4376).
Owner / Manager / Staff roles. Single restaurant, single location.

## Stack
- Backend: Spring Boot (Java 21, Maven), Spring Data JPA, Flyway, PostgreSQL 16, Spring Security (JWT), Jakarta Validation
- Frontend: React + Vite + TypeScript, Material-UI, Chart.js, jsPDF, react-i18next (English / Bahasa Malaysia)
- Tests: JUnit 5 + Testcontainers (backend), Vitest (frontend)
- Local DB: `docker compose up -d` (Postgres on 5432). Deploy: Railway (API + DB), Vercel (frontend)

## Layout
- `backend/` Spring Boot app, package `com.smartstock`, packages by feature:
  common, config, auth, user, item, supplier, stock, forecast, purchase, report, settings
- `frontend/` React app
- Layers per feature: Controller -> Service -> Repository. Never expose JPA entities in the API; use DTO records.

## Commands
- Run API: `cd backend && ./mvnw spring-boot:run`
- Test API: `cd backend && ./mvnw verify`
- DB shell: `docker compose exec db psql -U smartstock -d smartstock`

## Database rules
- Schema is owned by Flyway (`backend/src/main/resources/db/migration`). `ddl-auto` stays `validate`.
- NEVER edit an applied migration. Add a new `V<next>__description.sql`.
- Money = NUMERIC(12,2) / BigDecimal. Quantities = NUMERIC(12,3) / BigDecimal. Never double or float.
- `stock_movements` is append-only (a DB trigger blocks update/delete).

## Business rules (keep in sync with the design workbook)
- R1 Stock never below zero. R2 Quantity changes only via stock movements (IN, USAGE, WASTE, ADJUST).
- R3 Movements are never edited or deleted; corrections are new ADJUST rows.
- R5/R11 ADJUST requires MANAGER or OWNER and a reason. WASTE requires a reason.
- R9 Concurrent stock changes use a row lock (SELECT ... FOR UPDATE / PESSIMISTIC_WRITE) inside one transaction.
- R12 Perishable items need an expiry date on receiving.
- R13 Reorder point = avg daily usage x lead time + safety stock.
- R14 Suggested order = target level - (stock + on order), rounded up to pack size and min order qty.
- R16 PO lines store a price snapshot.
- R17 PO statuses: DRAFT, PENDING_APPROVAL, APPROVED, SENT, PARTIALLY_RECEIVED, RECEIVED, CANCELLED; only allowed transitions.
- R20 Soft delete items (active = false).

## Working agreement
- Work in small vertical slices; one feature per branch/commit; Conventional Commits (feat:, fix:, test:, docs:).
- Write tests with each feature, especially stock, forecast and PO state machine.
- Validate every input; enforce roles on the server with @PreAuthorize.
- Never commit secrets; config via environment variables.
- Ask before changing the data model or adding dependencies.
