# FYP report outline — SmartStock

The table of contents you supplied came from a different project (a thesis supervision system,
microservices, MySQL, Render). The structure is reusable; the content is not. Below is that same
structure adapted to **SmartStock — restaurant inventory and ordering system**, with notes on what
belongs in each section and which file, test or command in this repository is the evidence for it.

Delete the italic notes as you write. Page budgets are for a 60–80 page report; adjust to your
module's limit.

---

## Front matter

- **Declaration** — standard wording from your faculty template. Sign and date.
- **Abstract** (ii, 250–300 words, one page) — problem, method, what was built, how it was tested,
  headline result. Write it last. A usable shape: *Malaysian restaurants track stock on paper and
  reorder by guesswork, which causes stock-outs during service and spoilage of perishables.
  SmartStock is a web application with owner/manager/staff roles that records stock movements,
  forecasts daily usage, suggests order quantities, and runs purchase orders from draft to
  received delivery. It was built with Spring Boot, React, PostgreSQL and JWT authentication,
  tested with 84 automated tests plus a 5-participant usability study, and deployed to Railway and
  Vercel with a GitHub Actions pipeline.* Then two sentences of results.
- **Acknowledgement** — supervisor, participants, family. Keep to one page.
- **Table of Content** — generate from headings in Word; keep the numbering style you already have.
- **List of Abbreviations and Nomenclatures** — fill from the table below.
- **Log Book** (xi) — a dated table of weekly work: date, activity, hours, evidence (commit hash,
  test run, screenshot). Your existing log book stays; this is the easiest section to make credible.

| Abbreviation | Meaning |
|---|---|
| API | Application Programming Interface |
| ADJUST | Stock movement type for a manual count correction |
| CI/CD | Continuous Integration / Continuous Deployment |
| CORS | Cross-Origin Resource Sharing |
| CRUD | Create, Read, Update, Delete |
| DFD | Data Flow Diagram |
| DTO | Data Transfer Object |
| ERD | Entity Relationship Diagram |
| FEFO | First Expired, First Out |
| JWT | JSON Web Token |
| MAE / MAPE | Mean Absolute Error / Mean Absolute Percentage Error |
| PO | Purchase Order |
| RBAC | Role-Based Access Control |
| REST | Representational State Transfer |
| SMA | Simple Moving Average |
| SUS | System Usability Scale |
| UAT | User Acceptance Testing |
| WBS | Work Breakdown Structure |

---

## CHAPTER 1: INTRODUCTION

**1.1 Background of Study** (2 pages)
Malaysian restaurant operations: daily market buying, chillers, wet markets, supplier WhatsApp
ordering, staff turnover, cash-flow pressure. Narrow from the sector to the kitchen to the problem:
one outlet, someone writes usage on masking tape, the owner reorders from memory. Cite 3–4 sources
on F&B food waste in Malaysia and small-business inventory practice.

**1.2 Problem Statement** — replace the five supervision sub-problems with these five, one paragraph
each with evidence (interview quotes or observation notes are strongest):
1. **Manual counting is slow and inaccurate** — morning counts compete with prep; differences are
   discovered only when something runs out mid-service.
2. **Ordering is guesswork** — no usage average, no lead time, no pack size; the kitchen either
   over-orders perishables (spoilage) or under-orders and substitutes.
3. **No traceable record of stock** — paper notes cannot answer "who used 5 kg of chicken on
   Tuesday", so waste and shrinkage are invisible.
4. **Supplier terms live in someone's head** — price per pack, minimum order, delivery days.
5. **Reporting is retrospective and manual** — the owner cannot see stock value, waste cost or
   which items are about to expire without a stocktake.

**1.3 Objectives** (5, each measurable — this list is also your Chapter 5 checklist)
1. Record stock in, usage, waste and count corrections as an append-only ledger that never allows
   negative stock.
2. Forecast daily usage from history and compute a reorder point and suggested quantity per item.
3. Manage purchase orders through a controlled approval and receiving workflow with price snapshots.
4. Provide role-based access and bilingual (English/Bahasa Malaysia) screens usable one-handed on a
   phone in a kitchen.
5. Deliver the system with automated tests and an automated build/deploy pipeline, and evaluate
   forecast accuracy and usability.

**1.4 Scope** — in scope: single outlet, three roles, the modules listed in 4.2, English + Malay.
Out of scope (say it plainly, it protects you in the viva): POS/customer sales, payments, multi-outlet
or franchise consolidation, supplier-facing portal, native mobile app, email/WhatsApp sending to
suppliers, barcode hardware.

**1.5 Project Feasibility** — technical (free tier stack, Docker), economic (zero licence cost,
Railway/Vercel free tiers, one laptop), operational (staff already use phones; 52 px targets, three
taps), schedule (14-week table matching your Gantt in 3.6).

---

## CHAPTER 2: LITERATURE REVIEW

Keep the section pattern — technology, why chosen, alternatives rejected — but swap the topics for
the ones this system actually uses. Two pages each, and every claim needs a citation.

**2.1 Introduction** — what the review covers and how sources were selected (official docs, peer
reviewed papers, industry reports).

**2.2 Inventory Management and Forecasting in Food Service** — par levels, reorder points, safety
stock, FEFO rotation, perishable spoilage. Introduce moving-average forecasting and why a 7-day and
14-day window suits a small menu. *This replaces "Microservice Architecture" — SmartStock is a
modular monolith, and 4.3 should say why that was the right call at this scale.*

**2.3 Backend Technology: Spring Boot** — layered Controller → Service → Repository, Spring Data
JPA, Bean Validation, Spring Security. Rejected: Express/NestJS (weaker typing and transaction
story), Laravel (your team's Java coursework).

**2.4 Frontend Technology: React** — component model, React Query for server state, React Router,
react-i18next, MUI as the accessible control layer. Rejected: Angular (heavier for a small team),
plain server-rendered pages (poor offline-ish kitchen UX).

**2.5 Security: JWT-Based Authentication** — stateless tokens, claims, RBAC, why the server enforces
`@PreAuthorize` rather than the UI hiding buttons. Cite RFC 7519 and OWASP guidance on token storage.

**2.6 Containerisation: Docker** — images vs containers, multi-stage builds, compose for local
dependencies, why a reproducible database beats "works on my machine". Evidence: `docker-compose.yml`,
`backend/Dockerfile`, and your lab timings from `docs/ci-cd-docker-lab.md`.

**2.7 Database: PostgreSQL with Flyway** — relational fit for stock ledgers, `NUMERIC(12,3)` for
quantities, `NUMERIC(12,2)` for money, CHECK constraints, triggers for append-only tables. Flyway's
versioned migrations versus `ddl-auto`. *Replaces MySQL; if your module requires MySQL, state that
PostgreSQL was chosen for stricter constraint and trigger support and that the schema is portable.*

**2.8 Cloud Deployment and CI/CD** — Railway (container + managed Postgres), Vercel (static SPA,
preview deployments per branch), GitHub Actions (build, test, artefacts, smoke checks).
*Replaces Render.* Explain the split: API and database stateful, frontend static and cacheable.

**2.9 Comparable Systems and Local Practice** — POS/inventory products (Loyverse, StoreHub,
TradeGecko-era tools) and what they do that this project does not; Malaysian SME adoption barriers.
This replaces "Academic Management Systems" and justifies the scope in 1.4.

---

## CHAPTER 3: METHODOLOGY

**3.1 Introduction** — one paragraph on how the chapter is organised.

**3.2 Research Methodology** — requirements gathering: semi-structured interview with a restaurant
owner/manager, observation of a morning count, document review (supplier price lists, receipts).
Include the interview guide as an appendix if you have it.

**3.3 Development Methodology** — Agile with two-week increments, vertical slices, each slice ending
in a demo. Justify against waterfall (requirements for a kitchen are discovered, not specified).
Map the real slices: (1) auth + shell, (2) items + suppliers, (3) stock movements, (4) forecast and
reorder, (5) purchase orders and receiving, (6) reports, (7) count/history/import/users,
(8) tests + CI/CD + deployment, (9) automatic order drafting + forecast evaluation.

**3.4 Project Phases** — requirement, design, implementation, testing, deployment, documentation,
each with entry/exit criteria. Use the DESIGN.md palette/typography decisions as design-phase
artefacts.

**3.5 Key Milestones** — a table with planned vs actual dates, plus a one-line reason for every slip.
Examiners read this; honesty scores better than a perfect plan.

**3.6 Gantt Chart** — from your 14-week plan; mark the real completion dates alongside.

**3.7 Work Breakdown Structure** — three levels: modules → features → tasks, with hours. Use the
package list in `backend/src/main/java/com/smartstock/smartstock_api/` as the module level (auth,
user, item, supplier, stock, forecast, purchase, report, settings, common, config).

**3.8 Tools and Technologies** — table with version and purpose: Java 21, Spring Boot, Maven,
PostgreSQL 16, Flyway, Docker/Compose, React 19, Vite, TypeScript, MUI, React Query, Chart.js,
jsPDF, i18next, JUnit 5, Testcontainers, Vitest, Git/GitHub, GitHub Actions, Railway, Vercel,
IntelliJ/VS Code, pgAdmin/psql.

---

## CHAPTER 4: RESULTS AND DISCUSSION

This is the longest chapter and where most marks sit. Every subsection below names its evidence.

**4.1 Data Collection and Research**
- 4.1.1 Literature findings — three or four themes with citations.
- 4.1.2 Requirements gathering — interview/observation summary, how the 20 business rules (R1–R20)
  were derived. These rules are listed in `CLAUDE.md` and each is enforced somewhere in code; show
  the mapping table (rule → module → test).
- 4.1.3 User feedback and validation — the UAT and SUS results (see 4.13 and TEST.md's script).

**4.2 Functional and Non-Functional Requirements**
FR table by module with IDs, then NFR table: performance targets (search and stock POST < 300 ms p95;
dashboard and reorder < 1 s at 1,000 items / 90 days), security (JWT, RBAC, BCrypt, CORS allow-list,
no secrets in repo), usability (52 px targets, EN/MS, works on a 360 px phone), reliability
(append-only ledger, row locks, migrations validated on every boot), maintainability (layered
packages, DTOs, 84 automated tests).

**4.3 System Architecture**
A three-tier diagram plus a package/module diagram. Then, replacing the five microservice
subsections, describe the modules as **logical services inside one deployable** and justify the
monolith: one team, one database, transactional stock updates that would be painful across network
boundaries.
- 4.3.1 Authentication and User Management (`auth/`, `user/`)
- 4.3.2 Inventory and Stock Ledger (`item/`, `stock/`) — append-only movements, row lock, non-negative
  CHECK, ADJUST rules
- 4.3.3 Forecasting and Reorder (`forecast/`) — R13/R14 formulas, on-order deduction, usage jobs
- 4.3.4 Purchase Ordering (`purchase/`) — 7-state machine, price snapshot, receiving into stock,
  automatic drafting
- 4.3.5 Reporting (`report/`) — summary, waste by range, expiring list, forecast evaluation

**4.4 Context Diagram (Level 0 DFD)** — SmartStock as one process; external entities Owner, Manager,
Staff, Supplier (receives PO as a document); data stores. Note honestly that the supplier is a
document recipient, not a system integration.

**4.5 Level 1 Data Flow Diagram** — processes: manage items, record movement, forecast and suggest,
manage orders, receive delivery, report. Show `stock_movements` and `daily_usage` as stores.

**4.6 Entity Relationship Diagram** — 11 tables: `users`, `categories`, `suppliers`, `items`,
`supplier_items`, `purchase_orders`, `po_items`, `stock_movements`, `daily_usage`,
`forecast_evaluations`, `settings`. Include cardinalities, the PO → `po_items` → `items` chain, and
the `po_item_id` link from receiving movements. Screenshot the diagram, not the SQL.

**4.7 Use Case Overview** — actors and 8–10 use cases with a table of actor–use-case pairs;
expand two in detail (Record usage; Receive delivery) with main and alternate flows.

**4.8 Stock Movement Lifecycle State Machine** — replaces "Thesis Lifecycle". Draw the states of a
movement (requested → validated → applied) and, more usefully, the **purchase order** machine:
DRAFT → PENDING_APPROVAL → APPROVED → SENT → PARTIALLY_RECEIVED → RECEIVED, with CANCELLED branches,
and which role may fire each transition. Cite `PurchaseOrderStatus.java` as the single source of
truth.

**4.9 System Design — API Endpoints** — 43 endpoints in 10 groups (auth 2, users 3, items 6,
categories 2, suppliers/supplier-items 7, stock 3, reorder 2, purchase orders 11, reports 5,
settings 2). Table columns: method, path, role, purpose, request/response DTO, status codes.

**4.10 React Component Hierarchy** — `main.tsx` → providers (Auth, Query, Theme, i18n) → `AppShell`
→ route pages → shared components (`LevelGauge`, `StockStateText`, `Field`, `SelectField`,
`QuantityField`, `ItemRow`). Mention route guards (`Protected`, `ManagersOnly`, `OwnerOnly`) and the
role-driven navigation in `access.ts`.

**4.11 JWT Authentication Flow** — sequence diagram: login → BCrypt verify → signed token → client
stores it → `Authorization: Bearer` on each request → filter validates → `@AuthenticationPrincipal`.
Contrast with sessions, and explain why the UI guard is convenience while `@PreAuthorize` is the
control.

**4.12 Deployment Architecture** — Vercel (static `dist/`, SPA rewrite) → Railway API container
(`backend/Dockerfile`, two stages) → managed PostgreSQL; GitHub Actions between them. Include the
environment variable table from `DEPLOY.md`, the CORS allow-list, `VITE_API_BASE_URL` being baked at
build time, and your Docker timings from the lab book.

**4.13 System Testing** — organised by the TEST.md matrices:
- unit and integration totals (26 unit + 58 integration, 84 backend; 17 frontend across 5 files);
- table per area: auth (A), items (I), stock (S), forecast (F), purchase orders (P), reports (R),
  with case ID, scenario, input, expected, actual, pass;
- the deliberate negative cases that carry the most credit: negative stock rejected with remaining
  quantity, ADJUST without reason rejected, staff ADJUST forbidden, perishable receive without expiry
  rejected, illegal PO transition returns 409, duplicate line rejected, over-receive warns;
- forecast evaluation results (MAE/MAPE for SMA7, SMA14, same-weekday) with a short discussion of
  which method wins on your data — this is the analytical highlight;
- performance table (dataset, machine, p50/p95 per endpoint) from `perf-seed.sql`;
- the red CI run you produced on purpose in Lab 7.

**4.14 Discussion** — what worked, what was harder than expected (row locking and 409 semantics;
timezone-correct daily aggregation at 00:10 KL; forecasting with thin history; keeping the UI quiet
under the DESIGN constraints), and how each problem was resolved with evidence.

**4.15 Security Implementation Deep Dive** — password hashing, token lifetime, role checks per
endpoint, CORS allow-list, secrets as environment variables, append-only trigger blocking UPDATE and
DELETE on `stock_movements`, DB CHECK preventing negative stock, input validation, generic login
errors, and the honest gaps: no rate limiting, no password reset, no refresh tokens.

**4.16 Backend Implementation Details** — package-by-feature layout, DTO records instead of entities,
`BigDecimal` everywhere for money and quantities, pessimistic locking in `StockService`, the
scheduled jobs (usage roll-up 00:10, automatic order drafting 00:30), Flyway-vs-`ddl-auto`, and the
settings row that holds the approval threshold and forecast window.

**4.17 Frontend Implementation Details** — design tokens from `DESIGN.md` (Tile/Paper/Ballpoint
palette, Barlow Condensed + Source Sans 3, no cards/shadows), the level gauge as the signature
component including its `role="meter"` accessibility, i18n key parity test, React Query cache
invalidation after mutations, and the lazy-loaded PDF chunk.

**4.18 Detailed Test Case Analysis** — the deep table for 8–10 representative cases with actual
request/response bodies and screenshots; include timings.

**4.19 System User Guide** — screenshot walkthrough per role:
staff (record usage/waste/receive delivery from Today), manager (review low stock, stock count,
reorder, draft/approve/send a PO, receive against it, reports), owner (users, approval above
threshold, settings). Fifteen to twenty numbered steps with screenshots and EN/MS side by side.

---

## CHAPTER 5: RECOMMENDATIONS AND CONCLUSION

**5.1 Summary of Work** — restate problem → what was built → how verified → where deployed, in
1.5 pages.

**5.2 Achievement of Objectives** — table: objective (from 1.3) | how achieved | evidence | met /
partly met. Never claim "fully met" for something with a caveat.

**5.3 Limitations** — be specific and unafraid: single outlet only; forecast needs ~30 days of
history and falls back to target level before that; supplier contact is manual (PDF + WhatsApp
text), no automatic email; no POS, so sales are captured indirectly as usage; no rate limiting or
password reset; forecasting evaluated on a small number of items; English and Malay only; no offline
mode for a dead kitchen Wi-Fi.

**5.4 Recommendations for Future Work** — automatic supplier ordering by email/WhatsApp API;
POS integration so sales drive stock directly; multi-outlet consolidation; barcode/scale input;
ML-based forecasting (gradient boosting) benchmarked against your SMA baseline; push notifications
for expiring stock; approval tiers and spend budgets; native mobile app; audit log of admin actions.

**5.5 Conclusion** — 3 paragraphs: what the project proved, what it contributed (a rule-driven,
usable, tested system for a real Malaysian kitchen), what it taught you as a developer.

---

## References — IEEE style, 25–40 entries

Cite at minimum: Spring Boot reference docs, React docs, RFC 7519 (JWT), OWASP ASVS / Authentication
Cheat Sheet, PostgreSQL docs (constraints, `SELECT FOR UPDATE`), Flyway docs, Docker docs
(multi-stage builds), Railway and Vercel docs, GitHub Actions docs, 2–3 papers on demand forecasting
or moving averages, 2–3 Malaysian F&B waste or SME digitalisation reports, and TEST.md's usability
sources (SUS by Brooke, 1996).

## Appendix A — UAT instruments

Replace the MCQ appendix unless your module explicitly requires it. Include the SUS questionnaire
(10 items, 5-point scale), the 8-task observation sheet, the consent note, and the participant
summary table (role, years of experience, success per task, time, SUS score).

## Appendix B — Selected code snippets

Six to ten short excerpts, each with a one-sentence justification:

1. `StockService.record` — row lock + non-negative check with a meaningful error.
2. `V1__init.sql` — the append-only trigger on `stock_movements`.
3. `PurchaseOrderStatus` — the transition table.
4. `ForecastService.compute` — R13/R14 formulas and pack rounding.
5. `AutoReorderService.draftMissingOrders` — grouping by supplier, skipping covered items.
6. `PurchaseOrderService.receive` — receiving through `StockService`, lock ordering.
7. `JwtAuthenticationConverter` — role mapping.
8. `application.yml` — config import and validation posture.
9. `docker-compose.yml` — healthcheck and volume.
10. `.github/workflows/ci.yml` — the pipeline.

---

## Writing order that keeps you sane

1. Chapter 4 tables that are pure extraction: requirements, endpoints, test cases, deployment env vars.
2. Chapter 4 diagrams: architecture, ERD, DFD, state machine, JWT sequence, component tree.
3. Chapter 5 (short, and it fixes the narrative).
4. Chapter 1, then Chapter 3.
5. Chapter 2 last among chapters — it is the one that benefits from knowing what you actually built.
6. Abstract, declaration, TOC, abbreviations, appendices.

## Evidence checklist (tick before submission)

- [ ] Screenshot of a green `mvnw verify` and `npm test`
- [ ] Screenshot of a deliberately red CI run and the PR it blocked
- [ ] Railway and Vercel URLs, opened and signed into on the day of submission
- [ ] Docker build timings table, image size
- [ ] Performance table from `perf-seed.sql`
- [ ] Forecast evaluation table (MAE/MAPE per method)
- [ ] UAT table + SUS scores + the list of changes made because of them
- [ ] ERD, architecture, DFD, state machine, sequence diagram exported at readable resolution
- [ ] Role matrix test table (endpoint × role)
- [ ] Log book filled for every week with dates
