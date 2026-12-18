# Vibe It project audit

**Audit date:** 2026-12-18  
**Scope:** Current working tree in `/Volumes/ExternalDisk/Development/VIBE`  
**Method:** Static, read-only review of architecture, frontend, API handlers, authentication/security helpers, database access and migrations, deployment files, and the described customer/admin flows. No files other than this report were changed. No tests, build, database operations, live provider calls, or browser/E2E flows were run.

## Executive summary

The project is a full-stack single-seller commerce application: React/Vite storefront and admin UI, Express API, PostgreSQL persistence, and operational integrations. It has substantial defensive work in place, including parameterized SQL, schema validation, transactional checkout and stock handling, refresh-session rotation, CSRF checks, admin authorization, rate limits, audit logs, security headers, and versioned migrations.

**Overall assessment: elevated risk; not independently verified for production release.** The most actionable findings are an undocumented integration encryption key that can prevent saving live credentials in production, bearer order-confirmation links that have no time-based expiry and whose paths can be written to error logs, and demo catalog data that remains visible if the database catalog is empty or the product request fails. The backend entry point is also a large monolith, which makes changes and regression review harder.

This is a code audit, not a penetration test or launch certification. The current checkout contains uncommitted work, so findings describe that exact tree and may include behavior not yet present on the remote branch.

## Architecture and flow map

```text
Browser
  React routes and shared StoreContext
       | same-origin /api requests, cookies + CSRF header
       v
  Express server/index.js
       | auth / validation / business logic / integrations
       v
  PostgreSQL (pool in server/db.js; migrations 001–016)

External boundaries: email, optional SMS webhook, payment webhooks,
WhatsApp integrations, image storage, Sentry, optional Google Analytics
```

Primary customer flow reviewed from code: catalog/product discovery → local cart and wishlist → shipping quote and (for COD) phone OTP → server-side checkout validation, stock decrement, order/payment creation and promo redemption → account/tracking/invoice and order status actions. Admin flow: session and production 2FA gate → order/product/promo/review/shipping/integration management → audit log and notification records. The React route table is in `src/main.jsx`; API and orchestration are mostly in `server/index.js`; PostgreSQL queries and migrations are split between `server/db.js` and `server/migrations/`.

## Findings

### High — Integration secret encryption key is not configured by the documented production setup

`server/integrations.js:152-158` derives the AES-256-GCM key from `INTEGRATIONS_ENCRYPTION_KEY` or `JWT_SECRET`, and throws in production if neither is set. The documented auth secret is `VIBE_JWT_SECRET` (`.env.example:19-21` and README), not `JWT_SECRET`; `.env.example` does not document `INTEGRATIONS_ENCRYPTION_KEY`. Saving integration secrets calls this encryption path (`server/index.js:5495`). As a result, a production install following the documented configuration can fail when an administrator saves credentials, and existing encrypted credentials cannot be decrypted without the expected key.

**Recommendation:** Use an explicitly documented dedicated key, required by startup validation, or intentionally derive from the configured `VIBE_JWT_SECRET`. Document key rotation and recovery because changing this key makes stored integration secrets unreadable. Add a production configuration check before deployment.

### High — Order confirmation links are long-lived bearer capabilities; errors can log their token

Confirmation tokens are generated from 24 random bytes and placed in `/confirm-order/<token>` (`server/index.js:5584-5587`). The API reads and acts on the token at `server/index.js:5629-5656` and `5658-5899`. There is no time-based expiry column or expiry check; a pending link is invalidated only when another link is sent (`server/index.js:5593-5605`; migration 015/016). The GET response includes customer name, shipping address, city, order number, and total (`server/index.js:5635-5652`). The generic server error logger stores `req.originalUrl` (`server/security.js:27-40`), which includes the token path on an exception in either token endpoint.

Further, `update_address` is processed before the already-responded check and only blocks based on order fulfillment status (`server/index.js:5689-5710`). Thus a still-valid token can change the address repeatedly even after the confirmation itself is no longer pending, until the order reaches a blocked status.

**Recommendation:** Add an explicit expiry and one-time/revocation policy for these bearer links; require pending status for address updates; avoid returning more order PII than the page needs; and redact token path segments in application, proxy, and error logs. Review notification/audit text for address retention as well.

### Medium — Home can show sample products when the live catalog is empty or unavailable

The shared context initializes with eight hard-coded products (`src/context/StoreContext.jsx:4-19`). `refreshProducts` only replaces them when the API returns a non-empty list (`:70-81`), and catches failures without clearing the sample list. This means a first-run or empty production database, or a failed catalog request, can show demo prices, stock, ratings, and items on views backed by the shared context. Checkout remains server-authoritative, so these products may be unpurchasable or disagree with the backend. The Shop page separately fetches and displays an empty/error result (`src/pages/Storefront.jsx:1108-1124`), creating inconsistent storefront behavior.

**Recommendation:** Keep sample products behind an explicit development/demo flag. In production, represent loading, empty catalog, and API failure separately and show a retryable state rather than sample inventory.

### Medium — Backend structure concentrates routing, policy, and persistence in one very large module

`server/index.js` is about 6,600 lines and contains route declarations for authentication, checkout, customer actions, admin CRUD, payment webhooks, integrations, notifications, feeds, and deployment behavior. Although `db.js`, `auth.js`, `validation.js`, and domain helper modules exist, most request orchestration and substantial business logic remain in the entry point. Route-level policies are consequently harder to audit consistently, and edits in this file carry broad regression risk.

**Recommendation:** Incrementally extract route groups (auth, catalog, checkout/orders, admin, payments/webhooks, integrations) into routers with explicit dependency injection. Keep transactions and business rules in named domain services, with route middleware enforcing shared validation/auth policies.

### Medium — Payment and messaging integrations are not evidence of live end-to-end operation

The prior scoped audit in `docs/AUDIT_REPORT.md` records that Safepay/JazzCash/Easypaisa remain disabled pending verified provider signature implementations, and that Docker/Compose and external-provider operation were not verified. Current code and dependency/configuration checks in this audit did not validate live merchant credentials, webhook signatures against provider documentation, SMS delivery, WhatsApp delivery, email deliverability, or image storage behavior. “Ready” configuration checks are not an end-to-end transaction.

**Recommendation:** Before accepting online payments, verify each provider's current signing, replay, amount/currency, idempotency, refund, and failure behavior in a provider sandbox, then perform a controlled production smoke test. Keep unsupported methods disabled. Run the deployment image and healthcheck in CI or a staging environment.

### Low — Static file paths and a few cross-cutting checks deserve focused follow-up

The app has a broad route surface and a custom HTML sanitizer. Product descriptions use `dangerouslySetInnerHTML`, with tag/attribute handling in `src/components/RichTextEditor.jsx:53-128`; this is a sensitive boundary worth dedicated adversarial tests. The static review found active sanitization and URL restrictions, but did not execute hostile payloads in a browser. The frontend also stores cart, wishlist, and bundle selections in local storage; those are client convenience state and must remain untrusted, as checkout currently does by recomputing authoritative values server-side.

**Recommendation:** Add security-focused tests for sanitizer URL schemes and malformed markup, and confirm price, promotion, stock, shipping, user ownership, and order state are recomputed/enforced on the server for every mutation.

## What is working well in the reviewed code

- SQL uses parameter placeholders in the reviewed database and route paths; schema migrations add database constraints and indexes.
- Checkout uses a database transaction and guarded stock updates; idempotency keys are supported (`server/index.js` checkout path, roughly lines 1836 onward).
- Password/reset and verification tokens are stored as hashes; sessions use HttpOnly cookies, refresh-session persistence/rotation, and database-backed user/role checks (`server/auth.js`).
- Mutating API calls use a double-submit CSRF token; CORS is allow-list based; Helmet config includes a CSP; API and sensitive endpoints have rate limits (`server/security.js`, `server/index.js:221-234`).
- Admin access is checked server-side and production admins without 2FA are denied (`server/auth.js`); the admin UI is not relied on as the security boundary.
- Payment sandbox is gated by environment/feature flags and provider webhooks are separated from browser CSRF handling.
- Product descriptions are sanitized before HTML insertion, and checkout uses backend data rather than trusting local cart pricing.
- Schema evolution uses numbered SQL migrations and has backup/restore scripts and Docker configuration.

## Coverage and limitations

- Reviewed source: project manifest and README, frontend routing/shared state/product flows, API client, server middleware/auth/security/validation/integration/payment code, DB query helpers, all migration filenames and key schema changes, Docker/Compose, and existing audit notes.
- Not run: tests, lint, build, migration against PostgreSQL, dependency audit, Docker build, browser/responsive/accessibility review, API runtime checks, live provider tests, backup/restore, or production configuration validation.
- No production database, browser session, deployment, credentials, or provider documentation were supplied for this audit. Findings rely on source behavior only.
- Existing `docs/AUDIT_REPORT.md` and `docs/AUDIT_PROGRESS.md` describe a previous narrower audit and contain historical test results. Those results were not rerun or treated as proof about the current uncommitted tree.
- Git reported a dirty worktree at audit time, including modifications to `server/index.js`, `server/integrations.js`, `server/payments.js`, `server/validation.js`, multiple frontend files, and new files. These changes were preserved.

## Suggested remediation order

1. Fix and document the production integration-secret key contract; ensure production boot/config checks match the actual variable names.
2. Establish expiry/revocation and single-use semantics for order confirmation links; prevent address mutation after response and redact tokens from logs.
3. Remove production demo catalog fallback and make catalog failure/empty states explicit.
4. Add focused integration tests for checkout, confirmation-link actions, permissions, webhook replay/signature handling, and integration-secret encryption/decryption.
5. Split the server entry point by bounded domain routes and services, then exercise lint/build/test/migrations and browser E2E flows.
6. Validate production deployment and provider flows in staging before enabling real payment or communication providers.
