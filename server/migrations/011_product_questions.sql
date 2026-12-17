-- Migration 11: Public Product Questions & Answers (connected to Admin)
CREATE TABLE IF NOT EXISTS product_questions (
  id BIGSERIAL PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  asker_name TEXT NOT NULL CHECK (LENGTH(TRIM(asker_name)) >= 2 AND LENGTH(asker_name) <= 80),
  question TEXT NOT NULL CHECK (LENGTH(TRIM(question)) >= 5 AND LENGTH(question) <= 600),
  answer TEXT,
  answered_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  answered_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'hidden')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_product_questions_product
  ON product_questions (product_id, created_at DESC);
