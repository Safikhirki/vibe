-- Migration 007: Advanced Promo Codes & Vouchers (Section 11)
-- Extends promos with scheduling, max percent cap, first-order-only, free shipping, description,
-- and category/product targeting join tables.
-- Never modifies migrations 001-006.

ALTER TABLE promos
  ADD COLUMN IF NOT EXISTS starts_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS max_discount_amount INTEGER
    CHECK (max_discount_amount IS NULL OR max_discount_amount > 0),
  ADD COLUMN IF NOT EXISTS first_order_only BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS free_shipping BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_promos_date_window'
  ) THEN
    ALTER TABLE promos
      ADD CONSTRAINT chk_promos_date_window
      CHECK (expires_at IS NULL OR starts_at IS NULL OR expires_at > starts_at);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_promos_active_window
  ON promos (active, starts_at, expires_at);

CREATE TABLE IF NOT EXISTS promo_categories (
  promo_id INTEGER NOT NULL REFERENCES promos(id) ON DELETE CASCADE,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  PRIMARY KEY (promo_id, category_id)
);

CREATE INDEX IF NOT EXISTS idx_promo_categories_category
  ON promo_categories (category_id);

CREATE TABLE IF NOT EXISTS promo_products (
  promo_id INTEGER NOT NULL REFERENCES promos(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  PRIMARY KEY (promo_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_promo_products_product
  ON promo_products (product_id);
