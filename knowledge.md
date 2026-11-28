# Project knowledge (Codebuff / Freebuff reads this file)

This project's full context lives in FREEBUFF.md. Read these before working:
- FREEBUFF.md  master context: scope, stack, rules, API, status
- STYLE.md     coding conventions
- DESIGN.md    UI/UX design system
- TEST.md      testing strategy and test cases
- DEBUG.md     troubleshooting playbook

Key rules: never edit applied Flyway migrations; money and quantities use BigDecimal/NUMERIC; stock changes only via
StockService with row locking; stock_movements are append-only; enforce roles on the server; ask before adding
dependencies or changing the data model; plan first, then code; run tests and report real results.
