# VIBE.pk — Full-Stack E-Commerce Storefront & Admin Dashboard

A full-stack React + Tailwind CSS v4 + Express + **PostgreSQL** e-commerce platform built for **VIBE.pk**.

## Architecture & Database Design

- **Normalized PostgreSQL Schema (`server/migrations/001_initial_schema.sql`)**:
  - `users` — customer & admin accounts (`role` CHECK, unique email, `address_snapshot JSONB`)
  - `categories` — normalized product categories (`name`, `slug`, `attributes JSONB`)
  - `products` — `category_id` FK, `sku`, `price` (INTEGER PKR), `compare_at_price` (INTEGER PKR), `stock` (`CHECK (stock >= 0)`), `status` (`active` | `draft` | `archived`), and flexible `attributes JSONB`
  - `orders` — `order_number`, `user_id` FK, `status`, integer PKR totals (`subtotal_amount`, `discount_amount`, `delivery_fee`, `total_amount`), and purchase-time `shipping_address JSONB` snapshot
  - `order_items` — `order_id` FK, `product_id` FK, `quantity` (`CHECK (quantity > 0)`), purchase-time `unit_price` & `line_total` (INTEGER PKR, `CHECK (line_total = unit_price * quantity)`), and `product_snapshot JSONB`
  - `payments` — `order_id` FK, `method` (`cod`, `jazzcash`, `easypaisa`, `bank`), `status` (`pending`, `paid`, `failed`, `refunded`), integer `amount`, `transaction_ref`, `paid_at`
- **Checkout & Data Integrity**:
  - Single ACID transaction for checkout (`BEGIN` ... bulk `UNNEST` stock reduction with `stock >= qty` ... `INSERT orders` ... bulk `UNNEST` `INSERT order_items` ... `INSERT payments` ... `COMMIT`), ensuring stock never drops below zero and money is stored strictly as PKR integers.
  - All SQL queries use `$1, $2, ...` parameterized placeholders.
- **Security Controls**:
  - `VIBE_JWT_SECRET` required in production (minimum 32 random characters; no fallback secret).
  - `requireAuth` and `requireAdmin` re-verify user existence and live role from PostgreSQL on every protected request.
  - Strict Zod input validation across all routes (`100kb` JSON body limit, unknown fields rejected).
  - Helmet security headers + Content Security Policy, strict `CORS_ORIGINS` allow-list, `express-rate-limit` per-route protection, failed-login temporary lockouts, contact-verified order tracking without PII leaks, and request-ID masked server error logging.

## Quick Start

1. Copy `.env.example` to `.env` and configure PostgreSQL (`PGPASSWORD` or `DATABASE_URL`), `VIBE_JWT_SECRET` (`openssl rand -hex 32`), and `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
2. Run versioned database migrations (and development-only sample seed):
   ```bash
   npm install
   npm run db:seed
   ```
   *(In `NODE_ENV=production`, demo seeding is disabled and the first administrator is created from `ADMIN_EMAIL` and `ADMIN_PASSWORD`.)*
3. Start the full-stack development server (Express API on `:3001` + Vite storefront on `:5173`):
   ```bash
   npm run dev
   ```

## Phase 3 — Database fixes

- **Promos & newsletter** now live in PostgreSQL (`promos`, `promo_redemptions`, `newsletter_subscribers`). `data/store-config.json` is no longer used. Promos support a total `usage_limit` and a `per_user_limit` (by account, or by email for guests). Usage is counted inside the order transaction with a row lock, so limits hold under concurrent checkouts.
- **Reviews** live in a `reviews` table. Only signed-in customers with a **delivered** order for the product can review, one review per product, 2–1000 characters. The display name comes from the account. Admins approve/hide reviews in *Promos & Customers → Review moderation*. Set `REVIEWS_REQUIRE_MODERATION=true` to hold new reviews as pending.
- **Wishlist** is stored in `wishlist_items` for signed-in users. The guest (browser) wishlist is merged on login.
- **Idempotent checkout**: the client sends an `Idempotency-Key` header per checkout attempt. Retries and double clicks return the original order (HTTP 200, `idempotent_replay: true`). Reusing a key with a different cart returns 422.
- **Catalog**: `GET /api/products?search=&category=&sort=featured|low|high|rating&featured=1&page=1&limit=12` (limit ≤ 48) uses PostgreSQL full-text search (`search_vector` + GIN) and returns `{products,total,page,limit,pages}`. A small per-query cache (30 s TTL, 200 entries) is cleared on every product, stock, order or review change.
- **Migrations**: `002+` are additive and `001` is never edited. Run `npm run test:migrations` against a throwaway DB (`MIGRATION_TEST_DATABASE`) to check a fresh apply, an idempotent re-run, the `001` checksum, and an upgrade from 001+002 including legacy JSON reviews.
