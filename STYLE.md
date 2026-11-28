# STYLE.md: how we write code

Goal: simple, readable, consistent code that a student can explain line by line.

## General
- English identifiers and comments. Comment the WHY (business rule, trade-off), not the obvious WHAT.
- Small files and small methods. One responsibility per class. No speculative abstractions.
- No dead code, no commented-out code, no TODO without a ticket/note in FREEBUFF.md status.
- Never commit secrets. Configuration comes from environment variables.

## Git
- Branches: feature/<name>, fix/<name>. One slice per branch; merge to main when tests pass.
- Conventional Commits: feat:, fix:, test:, docs:, refactor:, chore:. Imperative, under 72 chars.
- Commit small and often. Never commit .env, target/, node_modules/.

## Java / Spring Boot
- Packages by feature (see FREEBUFF.md section 4). Layers: Controller -> Service -> Repository.
- Controllers: HTTP only (parse, validate with @Valid, authorize with @PreAuthorize, map to DTO). No business rules.
- Services: business rules, transactions (@Transactional on service methods, not controllers). Throw domain exceptions.
- Repositories: Spring Data interfaces; custom queries with JPQL and named parameters. Never string-concatenate SQL.
- Entities are never returned from controllers. Use DTO records (XxxRequest, XxxResponse). Map in the service or a small mapper.
- Naming: classes PascalCase, methods/fields camelCase, constants UPPER_SNAKE, tables/columns snake_case, enums UPPER.
- Money and quantities: BigDecimal only. Compare with compareTo, never equals. Scale 2 for money, 3 for quantity.
  Round money with RoundingMode.HALF_UP. Use a Money/Quantity helper in common/ if repeated.
- Time: store timestamps as Instant/OffsetDateTime (UTC in DB). Convert to Asia/Kuala_Lumpur only for display,
  daily aggregation and reports. Use java.time, inject Clock for testability.
- Validation: Jakarta annotations on request records (@NotBlank, @Size, @DecimalMin, @Email...). Business validation in services.
- Exceptions: NotFoundException (404), ConflictException (409), BusinessException (400/409 with message),
  AccessDenied/Authentication handled by Spring Security. All mapped in GlobalExceptionHandler to the standard error shape.
- Logging: SLF4J (@Slf4j). INFO for business events (PO sent, stock adjusted by user id), WARN for odd but handled cases,
  ERROR with stack trace for unexpected failures. Never log passwords, tokens, secrets or full personal data.
- Jackson 3 (Boot 4): imports from tools.jackson.* for databind; annotations stay com.fasterxml.jackson.annotation.
- Lombok: only @Getter/@Setter/@NoArgsConstructor/@RequiredArgsConstructor/@Slf4j. Prefer records for DTOs. No @Data on entities.
- JPA: LAZY relationships, open-in-view = false (fetch what you need in the service or with a join fetch/DTO projection).
  Entities have equals/hashCode on id only if needed; avoid bidirectional mappings unless required.
- Locking: stock changes use a repository method with @Lock(PESSIMISTIC_WRITE); keep the transaction short.
- Security: every endpoint has an explicit rule. New endpoints are denied by default until authorized.

## REST API
- Plural nouns, lowercase, kebab-case paths: /api/purchase-orders. Verbs only for actions: /submit, /approve.
- JSON camelCase. Dates ISO-8601 (yyyy-MM-dd or full instant). Money as string or number with 2 decimals, quantities with 3.
- Pagination params: page (0-based), size (default 20, max 100), sort. Always paginate lists that can grow.
- Status codes as in FREEBUFF.md section 9. Never return 200 with an error body.
- Document endpoints with springdoc annotations only where it adds clarity.

## SQL / Flyway
- File names V<n>__snake_case_description.sql. Never edit an applied migration.
- Every table: primary key, NOT NULL where possible, CHECK constraints for business rules, indexes for lookups used by queries.
- Name constraints and indexes explicitly (idx_..., uq_..., chk_...).

## TypeScript / React
- TypeScript strict. No `any` (use unknown + narrowing). Types for API payloads live in src/api/types.ts.
- Function components and hooks only. One component per file, PascalCase file names; hooks start with `use`.
- Feature folders: features/<name>/{components, hooks, pages, api}. Shared UI in components/.
- Server state with TanStack Query (keys like ['items', filters]); local UI state with useState; avoid global state libraries.
- Forms with react-hook-form + zod schemas; show field errors from the API error shape.
- API calls only inside src/api or feature api files, never directly in components.
- No inline magic strings for roles, statuses or movement types: use shared constants/enums.
- All user-facing text through t('key'). Keys are nested by feature: items.title, stock.usage.save.
- Money formatted with Intl.NumberFormat('en-MY', {style:'currency', currency:'MYR'}); dates with Intl.DateTimeFormat in Asia/Kuala_Lumpur.
- Accessibility: every input has a label, buttons have text or aria-label, focus is visible, colors are never the only signal.
- Formatting: Prettier + ESLint (run before commit). 2-space indent, single quotes, semicolons.

## Definition of done (every slice)
Code follows this file; input validated; roles enforced; tests written and passing (real output shown);
no secrets; docs/status in FREEBUFF.md updated; committed with a clear message.
