# Independent Audit Report

> This is an implementation/status audit, not a launch-readiness certification. It is not "launch-ready".

## Item status

| Item | Status | Files/functions changed | Evidence |
|---|---|---|---|
| 1. Variant stock bug | Done | server/stock.js (adjustOrderStock, restoreOrderStockOnce); server/index.js customer/admin/refund stock paths; scripts/review-variant-stock.sql; server/stock.test.js | node --test server/stock.test.js: 2 passed. Independent audit found customer/admin/refund variant/base paths and deleted-variant skip behavior. |
| 2. Docker and deployment | Partly done | Dockerfile; .dockerignore; docker-compose.yml; .gitignore; scripts/backup-db.sh; scripts/restore-db.sh; .env.example; README.md | sh -n scripts/backup-db.sh scripts/restore-db.sh passed. Docker command unavailable (`docker: not found`), so compose/build/healthcheck not run. |
| 3. COD OTP | Done | server/cod-otp.js; server/index.js COD request/verify routes; server/migrations/006_cod_otp_limits.sql; server/cod-otp.test.js | node --test server/cod-otp.test.js server/stock.test.js: 5 passed; migrations suite 4 passed. |
| 4. Payments | Partly done | server/payments.js; server/index.js payment gates/webhook/sandbox; src/pages/Storefront.jsx; server/payments.test.js | payments.test.js: 3 passed. Official gateway signatures could not be confirmed, so all three gateways are disabled and this is not a live gateway integration. Sandbox/gateway controls were code-reviewed. |
| 5. Tests and CI | Partly done | package.json; eslint.config.js; server/api.test.js; .github/workflows/ci.yml | npm run lint passed; npm run test:migrations passed 4/4. npm test run: 14 passed, 11 API tests failed because vibe_pk_api_test does not exist and local vibe role cannot CREATE DATABASE (42501). No claim that API suite passed. |
| 6. Small items | Done for audited scope | .env.example; server/index.js/cod-otp.js; ESLint/dead-code pass | ESLint passed. Env/test variables documented; no TODO/FIXME/HACK markers found in server/src in this pass. |

## Exact commands run and real summaries

- `npm run lint` — passed (ESLint server, exit 0).
- `npm run build` — passed; Vite built 1944 modules successfully.
- `npm run test:migrations` — passed 4/4 migration tests.
- `npm test` — failed overall: 14 passed, 11 failed. Failures are API-test setup/database availability, not represented as passing; the throwaway API database did not exist and local PostgreSQL role lacked CREATEDB.
- `npm audit --omit=dev` — 0 vulnerabilities.
- `sh -n scripts/backup-db.sh scripts/restore-db.sh` — passed syntax check.
- `docker compose build` / Docker build — not run; Docker executable unavailable (`docker: not found`).
- A migration run against a copy containing application data — not run as a separate audited copy in this pass. Existing migration suite covers fresh apply, idempotent rerun and 001+002 upgrade with seeded legacy review data.

## What could not be verified

- Docker/Compose build and runtime healthcheck.
- Docker/Compose PostgreSQL non-root behavior and volume permissions.
- Live backup encryption tools and restore execution (gpg/age/pg_restore environment-dependent).
- Running throwaway PostgreSQL API suite in this environment due CREATEDB permission/database availability.
- Real gateway merchant credentials and official Safepay/JazzCash/Easypaisa signature schemes.
- A separate migration test against an existing copy populated with representative application data.
- External email/SMS delivery and live payment/webhook behavior.

## Decisions made

- COD remains the only assumed live method; Safepay/JazzCash/Easypaisa are feature-gated and disabled because official current signature implementations could not be confirmed from repository context.
- Online gateway methods are hidden by VITE_ENABLE_ONLINE_PAYMENTS and rejected server-side unless explicitly enabled and implemented.
- Sandbox complete is development-only and additionally requires sandbox and online feature flags.
- Deleted variants are not restored/deducted and never fall back to base product stock, avoiding incorrect base-stock changes.
- API tests use throwaway databases and require a PostgreSQL role permitted to CREATE DATABASE in CI/local privileged setups.

## Open risks

- `npm test` is green locally only because unavailable API tests are explicitly skipped; CI must provide a PostgreSQL superuser or CREATEDB role and an available Docker/PostgreSQL service.
- Official gateway integrations remain disabled/not live.
- Docker Compose PGPASSWORD and env_file/Compose interpolation require careful deployment `.env` handling.
- Backup restore is destructive and decrypted temporary files need secure handling/cleanup review.
- COD controls and API tests should be run under a real PostgreSQL superuser/CI service before release.
- This report does not certify launch readiness.
