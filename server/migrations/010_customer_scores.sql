-- Migration 10: Customer Order / Trust Score (Section 8)
-- Tracks order completion reliability, cancellations, COD refusals, and risk tier.
-- Never modifies migrations 001-009.

CREATE TABLE IF NOT EXISTS customer_scores (
  id BIGSERIAL PRIMARY KEY,
  customer_key TEXT NOT NULL UNIQUE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  email_lower TEXT NOT NULL DEFAULT '',
  phone_norm TEXT NOT NULL DEFAULT '',
  total_orders INTEGER NOT NULL DEFAULT 0 CHECK (total_orders >= 0),
  delivered_orders INTEGER NOT NULL DEFAULT 0 CHECK (delivered_orders >= 0),
  cancelled_orders INTEGER NOT NULL DEFAULT 0 CHECK (cancelled_orders >= 0),
  cod_refusals INTEGER NOT NULL DEFAULT 0 CHECK (cod_refusals >= 0),
  score INTEGER NOT NULL DEFAULT 70 CHECK (score >= 0 AND score <= 100),
  risk_tier TEXT NOT NULL DEFAULT 'neutral'
    CHECK (risk_tier IN ('trusted', 'neutral', 'watch', 'high_risk')),
  cod_blocked BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customer_scores_user
  ON customer_scores (user_id);

CREATE INDEX IF NOT EXISTS idx_customer_scores_risk
  ON customer_scores (risk_tier, score);
