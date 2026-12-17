# Vibe It — Database Architecture, Read/Write Efficiency, SEO & AI Catalog Guide

This document explains how **Vibe It** structures its PostgreSQL database, minimizes database reads and writes under load, manages per-product SEO metadata, and exposes structured product catalogs for AI platforms (**Google / Gemini**, **OpenAI / ChatGPT**, and **Anthropic / Claude**).

---

## 1. Database Schema Overview (30 Tables, 13 Migrations)

Every feature lives in its own normalized table with foreign keys and targeted indexes under `server/migrations/`:

| Area | Tables | Migration |
| :--- | :--- | :--- |
| Core Storefront | `users`, `categories`, `products`, `orders`, `order_items`, `payments` | `001_initial_schema.sql` |
| Auth, Sessions & Audit | `auth_sessions`, `auth_tokens`, `audit_logs` | `002_sessions_accounts_audit.sql` |
| Promos, Reviews & Wishlist | `promos`, `promo_redemptions`, `newsletter_subscribers`, `reviews`, `wishlist_items` | `003_database_fixes.sql` |
| COD OTP, Requests & Shipping | `cod_phone_verifications`, `order_requests`, `shipping_rates`, `payment_webhook_events` | `004_payments_and_orders.sql` |
| Product Media & Alerts | `product_images`, `product_variants`, `back_in_stock_alerts` | `005_product_management.sql` |
| OTP Rate Limits | `cod_phone_controls` | `006_cod_otp_limits.sql` |
| Scoped Promo Rules | `promo_categories`, `promo_products` | `007_advanced_promos.sql` |
| Order Tracking Timeline | `order_status_history` | `008_order_status_history.sql` |
| Review Voting & Reports | `review_votes`, `review_reports` | `009_advanced_reviews.sql` |
| Customer Trust & Risk | `customer_scores` | `010_customer_scores.sql` |
| Product Q&A / Messages | `product_questions` | `011_product_questions.sql` |
| Value Buckets / Bundles | `buckets`, `bucket_items` | `012_buckets.sql` |
| Product SEO & Read Indexes | `products` (`meta_title`, `meta_description`, `meta_keywords`), partial indexes | `013_product_seo.sql` |

---

## 2. Read/Write Efficiency Strategy

- **Bounded in-memory read caches (`server/db.js`):**
  - `catalogCache` (30s TTL, max 200 entries) caches filtered/paginated `GET /api/products` queries.
  - `endpointCache` (60s TTL, max 100 entries) caches `GET /api/categories`, `GET /api/buckets`, `GET /sitemap.xml`, `GET /api/catalog/feed.json`, and `GET /api/catalog/feed.csv`.
  - Any admin write (product, image, variant, bucket, review, or order stock change) immediately calls `invalidateCatalogCache()` so data stays fresh without polling or repetitive DB reads.
- **Zero N+1 queries:**
  - Orders use a single aggregated SQL query (`HYDRATED_ORDERS_BASE_SQL`) with `json_agg` for `order_items` and `LEFT JOIN payments`.
  - Value Buckets hydrate all items in one batched `ANY($1::int[])` query instead of per-bucket loops.
- **Single-query atomic checkout:**
  - Base product stock and variant stock are decremented with bulk `UNNEST(...)` updates inside one PostgreSQL transaction, guarded by `CHECK (stock >= 0)`.
- **Targeted indexes:**
  - Full-text search GIN index (`idx_products_search_vector`) on `products`.
  - Partial index `idx_product_questions_unanswered_created` keeps the Admin Messages inbox fast as Q&A grows.
  - Partial index `idx_buckets_featured_active` keeps active bucket lookups minimal.
  - Partial unique index `uq_back_in_stock_pending` prevents duplicate alert writes.

---

## 3. Per-Product SEO Metadata

Each product supports three dedicated optional database columns (editable in **Admin Panel → Products → Edit/New Product → SEO Metadata**):

- `meta_title` (max 160 chars) — defaults to `{Product Name} — Buy in Pakistan | Vibe It`
- `meta_description` (max 320 chars) — defaults to a clean plain-text excerpt of the product description plus price and nationwide delivery info
- `meta_keywords` (max 400 chars) — defaults to `{Product Name}, {Category}, {Tag}, buy online Pakistan, Vibe It`

Every product page (`/product/<slug>-<id>`) automatically injects via `src/components/Seo.jsx`:
- `<title>`, `<meta name="description">`, `<meta name="keywords">`, `<link rel="canonical">`
- Open Graph (`og:title`, `og:description`, `og:type="product"`, `og:image`) and Twitter Card tags
- Schema.org **JSON-LD `Product`** markup including `name`, `description`, `image`, `sku`, `brand`, `category`, `offers` (`PKR` price & stock availability), and `aggregateRating` (when reviews exist)

---

## 4. Live SEO & AI Discovery Endpoints

Set `APP_BASE_URL` in `.env` to your production site origin so all generated URLs point to your live domain.

| Endpoint | Purpose | Cache |
| :--- | :--- | :--- |
| `GET /robots.txt` | Explicitly welcomes search & AI crawlers (`GPTBot`, `OAI-SearchBot`, `ChatGPT-User`, `ClaudeBot`, `anthropic-ai`, `Google-Extended`, `PerplexityBot`) while blocking `/admin`, `/account`, `/checkout`, `/invoice/` | Static |
| `GET /sitemap.xml` | XML sitemap listing all storefront pages + every active product URL with `lastmod` | 60s |
| `GET /llms.txt` | Plain-text AI index describing Vibe It, currency (`PKR`), policies, and links to live product feeds | 60s |
| `GET /api/catalog/feed.json` | Machine-readable JSON catalog of active products (with SEO fields, images, stock, ratings) and active Value Buckets | 60s |
| `GET /api/catalog/feed.csv` | Merchant-compatible CSV feed (`id,title,description,availability,condition,price,sale_price,link,image_link,brand,product_type,identifier_exists`) | 60s |

---

## 5. Registering with AI & Search Business Platforms

### Google Search Console & Google Merchant Center (Gemini / AI Overviews)
1. Verify your domain ownership in **Google Search Console**.
2. Submit your sitemap path: `/sitemap.xml`.
3. In **Google Merchant Center → Products → Feeds**, add a **Scheduled Fetch** pointing to `/api/catalog/feed.csv` on your live domain (daily fetch recommended).
4. Product pages already expose JSON-LD `Product` structured data for Rich Results and Gemini Shopping results.

### OpenAI / ChatGPT (Search & Business Catalog)
1. Ensure your production CDN/WAF does not block `GPTBot`, `OAI-SearchBot`, or `ChatGPT-User` (already allowed in `/robots.txt`).
2. During OpenAI Merchant / Product Feed onboarding, provide:
   - **Product Feed:** `/api/catalog/feed.json` (or `/api/catalog/feed.csv`)
   - **AI Site Guide:** `/llms.txt`
   - **Sitemap:** `/sitemap.xml`

### Anthropic / Claude & Other AI Assistants
1. Ensure `ClaudeBot`, `anthropic-ai`, and `PerplexityBot` are allowed by your CDN/WAF (already allowed in `/robots.txt`).
2. Share `/llms.txt` and `/api/catalog/feed.json` in your AI business directory or tool integration so assistants accurately cite live **PKR** prices, stock status, and direct product links.
