-- Per-product SEO metadata columns + read-optimization indexes for high-load / minimal DB reads

ALTER TABLE products
  ADD COLUMN IF NOT EXISTS meta_title VARCHAR(160) DEFAULT '',
  ADD COLUMN IF NOT EXISTS meta_description VARCHAR(320) DEFAULT '',
  ADD COLUMN IF NOT EXISTS meta_keywords VARCHAR(400) DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_product_questions_unanswered_created
  ON product_questions (created_at DESC)
  WHERE answer IS NULL OR TRIM(answer) = '';

CREATE INDEX IF NOT EXISTS idx_buckets_featured_active
  ON buckets (featured DESC, id DESC)
  WHERE active = TRUE;
