-- Migration 08: Full Order Tracking System (Section 10)
-- Adds immutable order_status_history timeline table and backfills initial entries.
-- Never modifies migrations 001-007.

CREATE TABLE IF NOT EXISTS order_status_history (
  id BIGSERIAL PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status TEXT NOT NULL
    CHECK (status IN ('pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled')),
  note TEXT NOT NULL DEFAULT '',
  courier_name TEXT NOT NULL DEFAULT '',
  tracking_number TEXT NOT NULL DEFAULT '',
  actor_type TEXT NOT NULL DEFAULT 'system'
    CHECK (actor_type IN ('system', 'customer', 'admin', 'webhook')),
  actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_status_history_order
  ON order_status_history (order_id, created_at ASC, id ASC);

INSERT INTO order_status_history (order_id, status, note, courier_name, tracking_number, actor_type, created_at)
SELECT
  o.id,
  o.status,
  CASE
    WHEN o.status = 'cancelled' THEN COALESCE(NULLIF(o.cancel_reason, ''), 'Order cancelled')
    WHEN o.status = 'delivered' THEN 'Order delivered'
    WHEN o.status = 'shipped' THEN 'Order dispatched'
    WHEN o.status = 'processing' THEN 'Preparing your items'
    WHEN o.status = 'confirmed' THEN 'Order confirmed'
    ELSE 'Order placed'
  END,
  COALESCE(o.courier_name, ''),
  COALESCE(o.tracking_number, ''),
  'system',
  COALESCE(o.created_at, NOW())
FROM orders o
WHERE NOT EXISTS (
  SELECT 1 FROM order_status_history h WHERE h.order_id = o.id
);
