-- Migration 003: Database Fixes & Scalability (Phase 3)
-- 1. promos + promo_redemptions + newsletter_subscribers tables (replaces data/store-config.json)
-- 2. reviews table (verified buyers, 1 review per user per product, length limits, moderation status)
-- 3. wishlist_items table (composite PK on user_id + product_id, ON DELETE CASCADE)
-- 4. Order idempotency columns & unique index on orders
-- 5. PostgreSQL Full-Text Search (tsvector + GIN index + trigger) & pagination indexes on products
-- Never modifies 001_initial_schema.sql or 002_sessions_accounts_audit.sql.

-- ================= 1. PROMOS & NEWSLETTER SUBSCRIBERS =================
CREATE TABLE IF NOT EXISTS promos (
  id SERIAL PRIMARY KEY,
  code TEXT NOT NULL UNIQUE CHECK (length(trim(code)) BETWEEN 2 AND 32),
  type TEXT NOT NULL CHECK (type IN ('percent', 'fixed')),
  value INTEGER NOT NULL CHECK (value > 0 AND (type <> 'percent' OR value <= 90)),
  min_order INTEGER NOT NULL DEFAULT 0 CHECK (min_order >= 0),
  usage_limit INTEGER CHECK (usage_limit IS NULL OR usage_limit > 0),
  per_user_limit INTEGER NOT NULL DEFAULT 1 CHECK (per_user_limit > 0),
  usage_count INTEGER NOT NULL DEFAULT 0
    CHECK (usage_count >= 0 AND (usage_limit IS NULL OR usage_count <= usage_limit)),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_promos_upper_code ON promos ((UPPER(code)));

CREATE TABLE IF NOT EXISTS promo_redemptions (
  id SERIAL PRIMARY KEY,
  promo_id INTEGER NOT NULL REFERENCES promos(id) ON DELETE CASCADE,
  order_id INTEGER NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  customer_email TEXT NOT NULL CHECK (length(trim(customer_email)) > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_promo_redemptions_promo_user
  ON promo_redemptions(promo_id, user_id);
CREATE INDEX IF NOT EXISTS idx_promo_redemptions_promo_email
  ON promo_redemptions(promo_id, (LOWER(customer_email)));

CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  id SERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE CHECK (position('@' in email) > 1 AND length(email) <= 254),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ================= 2. NORMALIZED REVIEWS TABLE =================
CREATE TABLE IF NOT EXISTS reviews (
  id SERIAL PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
  user_name TEXT NOT NULL CHECK (length(trim(user_name)) BETWEEN 1 AND 80),
  city TEXT NOT NULL DEFAULT 'Pakistan' CHECK (length(trim(city)) <= 80),
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL CHECK (length(trim(comment)) BETWEEN 2 AND 1000),
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('pending', 'approved', 'hidden')),
  verified_purchase BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_reviews_product_user UNIQUE (product_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_reviews_product_status
  ON reviews(product_id, status, created_at DESC);

-- Migrate any legacy embedded JSON reviews from products.attributes->'reviews' into reviews table once,
-- then strip 'reviews' from products.attributes JSONB so product rows stay compact.
DO $$
DECLARE
  prod RECORD;
  rev JSONB;
BEGIN
  FOR prod IN
    SELECT id, attributes
    FROM products
    WHERE jsonb_typeof(attributes->'reviews') = 'array'
      AND jsonb_array_length(attributes->'reviews') > 0
  LOOP
    FOR rev IN SELECT * FROM jsonb_array_elements(prod.attributes->'reviews')
    LOOP
      IF length(trim(COALESCE(rev->>'user_name', ''))) >= 1
         AND length(trim(COALESCE(rev->>'comment', ''))) >= 2
      THEN
        INSERT INTO reviews (
          product_id, user_id, user_name, city, rating, comment, status, verified_purchase
        )
        VALUES (
          prod.id,
          NULL,
          left(trim(rev->>'user_name'), 80),
          left(trim(COALESCE(rev->>'city', 'Pakistan')), 80),
          LEAST(5, GREATEST(1, COALESCE((rev->>'rating')::int, 5))),
          left(trim(rev->>'comment'), 1000),
          'approved',
          TRUE
        );
      END IF;
    END LOOP;

    UPDATE products
    SET attributes = attributes - 'reviews'
    WHERE id = prod.id;
  END LOOP;
END $$;

-- ================= 3. WISHLIST ITEMS TABLE =================
CREATE TABLE IF NOT EXISTS wishlist_items (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_wishlist_items_user_created
  ON wishlist_items(user_id, created_at DESC);

-- ================= 4. ORDER IDEMPOTENCY KEYS =================
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS idempotency_scope TEXT,
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT,
  ADD COLUMN IF NOT EXISTS idempotency_payload_hash TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_idempotency_scope_key
  ON orders(idempotency_scope, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- ================= 5. POSTGRESQL FULL-TEXT SEARCH & PAGINATION INDEXES =================
ALTER TABLE products
  ADD COLUMN IF NOT EXISTS search_vector tsvector;

CREATE OR REPLACE FUNCTION products_update_search_vector()
RETURNS trigger AS $$
BEGIN
  NEW.search_vector :=
    setweight(to_tsvector('english', COALESCE(NEW.name, '')), 'A') ||
    setweight(
      to_tsvector(
        'english',
        COALESCE(NEW.sku, '') || ' ' || COALESCE(NEW.attributes->>'tag', '')
      ),
      'B'
    ) ||
    setweight(to_tsvector('english', COALESCE(NEW.description, '')), 'C');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_products_search_vector ON products;
CREATE TRIGGER trg_products_search_vector
  BEFORE INSERT OR UPDATE OF name, sku, description, attributes
  ON products
  FOR EACH ROW
  EXECUTE FUNCTION products_update_search_vector();

-- Backfill search_vector on any existing products
UPDATE products
SET search_vector =
  setweight(to_tsvector('english', COALESCE(name, '')), 'A') ||
  setweight(
    to_tsvector(
      'english',
      COALESCE(sku, '') || ' ' || COALESCE(attributes->>'tag', '')
    ),
    'B'
  ) ||
  setweight(to_tsvector('english', COALESCE(description, '')), 'C')
WHERE search_vector IS NULL;

CREATE INDEX IF NOT EXISTS idx_products_search_vector
  ON products USING GIN (search_vector);

CREATE INDEX IF NOT EXISTS idx_products_status_price
  ON products(status, price);
