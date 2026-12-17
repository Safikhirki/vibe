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

## Item 4 - Payments
- Status: done for enforced controls; gateways disabled pending official reviewed signatures.
- ENABLE_ONLINE_PAYMENTS default false and online methods hidden/rejected.
- Sandbox complete requires NODE_ENV exactly development, ENABLE_PAYMENT_SANDBOX=true and ENABLE_ONLINE_PAYMENTS=true.
- Removed hardcoded webhook secret fallback. Webhooks require event id and amount/currency match.
- Cancelled paid webhooks are recorded for admin review and not marked paid.
- Safepay, JazzCash and Easypaisa kept disabled because no confirmed official implementation/signature scheme in repository context; this is an explicit decision, not a live integration claim.
- Tests: payments.test.js 3 passed.

## Item 5 - Tests and CI
- Status: partly done / local API run blocked.
- npm test now includes pricing, stock, COD OTP, payments, migrations and API test files.
- Real ESLint added and npm run lint passed.
- CI has PostgreSQL 16 service, migrations, tests, lint, audit and build steps.
- API test harness and cases for weak/extra fields, lockout, HttpOnly cookies, tracking privacy, cross-customer access, admin authorization, removed admin, COD OTP, oversell, idem and promo limit were added.
- API tests were not runnable in this local role: current PostgreSQL role lacks CREATEDB and throwaway vibe_pk_api_test database does not exist (permission denied 42501). This is explicitly not run/passed. CI postgres superuser should allow.

## Item 6 - Small items
- Status: done for env/dead-code pass in this scope.
- Added test database variables to .env.example.
- ESLint pass found no remaining server unused-variable warnings after removal.
- No TODO/FIXME/HACK markers found in server/src in this pass.

## Group A - repair / COD-only bank gate
- Status: implemented and API suite run.
- api.test.js syntax corrected/kept async function getCsrf and throwaway DB safety guards added.
- Tests refuse unsafe DROP unless API_TEST_DATABASE ends in _test and differs from main PGDATABASE.
- Stray markdown link-text scan found no ](mailto: or ](http patterns.
- Bank Transfer hidden unless VITE_ENABLE_BANK_TRANSFER=true and server rejects unless ENABLE_BANK_TRANSFER=true.
- Evidence: npm test passed 27/27 in the local environment.

## Group B - tests and CI
- Status: implemented and locally validated.
- npm test runs pricing, stock, COD OTP, payments, migrations and API tests sequentially and is non-zero on failures.
- ESLint config covers server and src; npm run lint passed.
- CI PostgreSQL service, migrations, test, lint, audit and build are configured.
- Evidence: npm test 27/27 passed; npm run lint passed; npm run build passed.

## Group C - environment/dead code
- Status: done.
- Added usable throwaway DB names to .env.example and kept feature/payment variables documented.
- Dead-code/TODO/HACK scan found no repository TODO/FIXME/HACK markers in server/src.

## Final independent audit
- Status: audit pass completed; project not launch-ready.
- Items 1-4 re-read independently against code rather than progress notes.
- npm run lint passed; npm test passed 27/27; npm run build passed; migration suite 4/4 passed; npm audit 0 vulnerabilities.
- Existing-data copy migration applied 006 successfully. Docker unavailable. Official gateways and live external providers not verified.
