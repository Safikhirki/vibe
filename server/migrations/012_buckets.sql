-- 012_buckets.sql
-- Bundle / Bucket packages created by admin with discounted bundle pricing and reduced delivery fees

CREATE TABLE IF NOT EXISTS buckets (
  id SERIAL PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  description TEXT DEFAULT '',
  bundle_price INTEGER NOT NULL CHECK (bundle_price >= 0),
  delivery_fee INTEGER CHECK (delivery_fee IS NULL OR delivery_fee >= 0),
  badge_tag VARCHAR(40) DEFAULT 'BUNDLE DEAL',
  color VARCHAR(32) DEFAULT '#EFE4FF',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bucket_items (
  id SERIAL PRIMARY KEY,
  bucket_id INTEGER NOT NULL REFERENCES buckets(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1),
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE (bucket_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_buckets_active ON buckets(active);
CREATE INDEX IF NOT EXISTS idx_bucket_items_bucket_id ON bucket_items(bucket_id);
