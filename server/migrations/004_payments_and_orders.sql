-- Migration 004: Phase 4 - Payments, COD OTP, Shipping Rates, Courier Tracking, Cancel & Refund Flows
-- Never edit earlier migrations; all money stored strictly as INTEGER (PKR).

ALTER TABLE products
  ADD COLUMN IF NOT EXISTS weight_grams INTEGER NOT NULL DEFAULT 500 CHECK (weight_grams >= 0);

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS courier_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS tracking_number TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS tracking_url TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS cod_phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS cancel_reason TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;

ALTER TABLE payments
  DROP CONSTRAINT IF EXISTS payments_method_check;

ALTER TABLE payments
  ADD CONSTRAINT payments_method_check
  CHECK (method IN ('cod', 'bank', 'jazzcash', 'easypaisa', 'safepay'));

ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS gateway TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS gateway_session_id TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS webhook_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS refund_amount INTEGER NOT NULL DEFAULT 0 CHECK (refund_amount >= 0),
  ADD COLUMN IF NOT EXISTS refund_reason TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS refunded_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS cod_phone_verifications (
  id SERIAL PRIMARY KEY,
  phone_normalized TEXT NOT NULL,
  otp_hash TEXT NOT NULL,
  verification_token_hash TEXT NOT NULL DEFAULT '',
  attempts INTEGER NOT NULL DEFAULT 0,
  verified_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cod_phone_verifications_phone
  ON cod_phone_verifications(phone_normalized, created_at DESC);

CREATE TABLE IF NOT EXISTS order_requests (
  id SERIAL PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  request_type TEXT NOT NULL CHECK (request_type IN ('cancel', 'refund')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'processed')),
  reason TEXT NOT NULL DEFAULT '',
  admin_note TEXT NOT NULL DEFAULT '',
  refund_amount INTEGER NOT NULL DEFAULT 0 CHECK (refund_amount >= 0),
  processed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_requests_order_status
  ON order_requests(order_id, status);
CREATE INDEX IF NOT EXISTS idx_order_requests_status_created
  ON order_requests(status, created_at DESC);

CREATE TABLE IF NOT EXISTS shipping_rates (
  id SERIAL PRIMARY KEY,
  city TEXT NOT NULL CHECK (length(trim(city)) > 0),
  min_weight_grams INTEGER NOT NULL DEFAULT 0 CHECK (min_weight_grams >= 0),
  max_weight_grams INTEGER NOT NULL DEFAULT 100000 CHECK (max_weight_grams >= min_weight_grams),
  base_fee INTEGER NOT NULL CHECK (base_fee >= 0),
  free_above_amount INTEGER CHECK (free_above_amount IS NULL OR free_above_amount >= 0),
  estimated_days TEXT NOT NULL DEFAULT '2-4 business days',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_shipping_rates_lookup
  ON shipping_rates(LOWER(city), active, min_weight_grams, max_weight_grams);

INSERT INTO shipping_rates (city, min_weight_grams, max_weight_grams, base_fee, free_above_amount, estimated_days, active)
SELECT v.city, v.min_w, v.max_w, v.fee, v.free_above, v.days, TRUE
FROM (
  VALUES
    ('Lahore', 0, 3000, 150, 3000, '1-2 business days'),
    ('Lahore', 3001, 100000, 300, 6000, '1-2 business days'),
    ('Islamabad', 0, 3000, 200, 3000, '2-3 business days'),
    ('Rawalpindi', 0, 3000, 200, 3000, '2-3 business days'),
    ('Karachi', 0, 3000, 220, 3000, '2-4 business days'),
    ('*', 0, 3000, 250, 3000, '3-5 business days'),
    ('*', 3001, 100000, 450, 6000, '3-5 business days')
) AS v(city, min_w, max_w, fee, free_above, days)
WHERE NOT EXISTS (SELECT 1 FROM shipping_rates LIMIT 1);

CREATE TABLE IF NOT EXISTS payment_webhook_events (
  id SERIAL PRIMARY KEY,
  gateway TEXT NOT NULL,
  event_id TEXT NOT NULL,
  order_number TEXT NOT NULL DEFAULT '',
  signature_valid BOOLEAN NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (gateway, event_id)
);
