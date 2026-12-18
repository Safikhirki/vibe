-- Add explicit time-based expiry for bearer order-confirmation links (default 72h).
ALTER TABLE order_confirmations
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '72 hours');

UPDATE order_confirmations
SET expires_at = created_at + INTERVAL '72 hours'
WHERE expires_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_order_confirmations_expires_at
  ON order_confirmations(expires_at);
