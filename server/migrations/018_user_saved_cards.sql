CREATE TABLE IF NOT EXISTS user_saved_cards (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  brand VARCHAR(32) NOT NULL DEFAULT 'Card',
  last4 CHAR(4) NOT NULL,
  exp_month SMALLINT NOT NULL CHECK (exp_month >= 1 AND exp_month <= 12),
  exp_year SMALLINT NOT NULL CHECK (exp_year >= 2024 AND exp_year <= 2100),
  encrypted_payload TEXT NOT NULL,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_saved_cards_user_id ON user_saved_cards (user_id, is_default DESC, id DESC);
