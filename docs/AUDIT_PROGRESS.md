# AUDIT_PROGRESS

Repository-wide audit progress for numbered items. Items 1-6 and final self-audit are in scope. Reviews, order tracking, promos and button cleanup are excluded unless needed for regression safety.

## Item 1 - Variant stock bug
- Status: done
- Added shared variant-aware stock adjustment and restore guard in server/stock.js.
- Updated customer cancel, admin cancel/un-cancel and refund approval paths in server/index.js.
- Deleted variants are skipped and never fall back to base product stock.
- Read-only review SQL added: scripts/review-variant-stock.sql.
- Tests: server/stock.test.js (ran: 2 passed).

## Item 2 - Docker and deployment
- Status: done (Docker run/build not run: docker executable unavailable).
- Dockerfile removed ./data copy and runs as non-root.
- .dockerignore and Compose hardening added; Postgres port unpublished, PGPASSWORD required, env_file used, app healthcheck added.
- Backup scripts permissions, encryption and retention updated; restore requires --yes and prints target.
- .env.example and README runbook updated.
- Script syntax: sh -n passed. Docker/Compose build not run.

## Item 3 - COD OTP
- Status: done (focused tests/migrations run).
- OTP uses crypto.randomInt and verification token uses crypto.randomBytes.
- Added per-phone request limits, cooldown, failed-attempt lock and migration 006.
- dev_otp/logging are gated on NODE_ENV exactly development.
- Tests: cod-otp.test.js 3 passed; stock.test.js 2 passed; migrations 4 passed.
