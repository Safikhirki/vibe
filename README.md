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
- **Minimum Reads & Writes**:
  - Stateless HMAC-SHA256 JWT verification in memory (`0` DB reads per authenticated request).
  - Read-through in-memory catalog cache invalidated automatically on product/stock mutations.
  - Single-query order hydration (`LEFT JOIN payments` + `json_agg(order_items)`), eliminating `N+1` queries.
  - Single ACID transaction for checkout (`BEGIN` ... bulk `UNNEST` stock reduction with `stock >= qty` ... `INSERT orders` ... bulk `UNNEST` `INSERT order_items` ... `INSERT payments` ... `COMMIT`), ensuring stock never drops below zero.
- **Security & Secrets**:
  - All SQL queries use `$1, $2, ...` parameterized placeholders.
  - Database credentials live strictly in `.env` (excluded from Git via `.gitignore`); copy `.env.example` to `.env` when deploying.

## Quick Start

1. Copy `.env.example` to `.env` and set your PostgreSQL credentials (`PGPASSWORD` or `DATABASE_URL`).
2. Run versioned database migrations and initial seed:
   ```bash
   npm install
   npm run db:seed
   ```
3. Start the full-stack development server (Express API on `:3001` + Vite storefront on `:5173`):
   ```bash
   npm run dev
   ```

## Demo Accounts
- **Admin Portal (`/admin`)**: `admin@vibe.pk` / `VibeAdmin123!`
- **Customer Account (`/account`)**: `ayesha@example.com` / `VibeUser123!`
- **Promo Codes**: `VIBE10` (10% off), `WELCOME500` (Rs. 500 off Rs. 3,500+), `PAKISTAN15` (15% off Rs. 5,000+)
