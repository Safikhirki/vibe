-- Read-only review: cancelled or returned orders containing variant lines whose
-- stock_restored flag is already TRUE. Run as a read-only review; this script
-- does not update any data.
SELECT
  o.id AS order_id,
  o.order_number,
  o.status,
  o.stock_restored,
  oi.id AS order_item_id,
  oi.product_id,
  COALESCE(oi.variant_id, (oi.product_snapshot->>'variant_id')::integer) AS variant_id,
  oi.quantity,
  oi.product_snapshot
FROM orders o
JOIN order_items oi ON oi.order_id = o.id
WHERE o.status IN ('cancelled', 'returned')
  AND o.stock_restored = TRUE
  AND (
    oi.variant_id IS NOT NULL
    OR NULLIF(oi.product_snapshot->>'variant_id', '') IS NOT NULL
  )
ORDER BY o.id DESC, oi.id;
