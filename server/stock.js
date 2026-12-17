import { AppError } from "./security.js";

export async function adjustOrderStock(client, orderId, direction) {
  const itemsRes = await client.query(
    `SELECT oi.id, oi.product_id, oi.variant_id, oi.quantity, oi.product_snapshot
     FROM order_items oi
     WHERE oi.order_id = $1
     ORDER BY oi.id`,
    [orderId]
  );

  for (const item of itemsRes.rows) {
    const snapshotVariantId = Number(item.product_snapshot?.variant_id);
    const variantId =
      item.variant_id != null
        ? Number(item.variant_id)
        : Number.isInteger(snapshotVariantId) && snapshotVariantId > 0
          ? snapshotVariantId
          : null;

    if (variantId) {
      const variantRes = await client.query(
        "SELECT id FROM product_variants WHERE id = $1",
        [variantId]
      );
      if (!variantRes.rows.length) continue;
      if (direction === "restore") {
        await client.query(
          "UPDATE product_variants SET stock = stock + $1, updated_at = NOW() WHERE id = $2",
          [item.quantity, variantId]
        );
      } else {
        const deductRes = await client.query(
          "UPDATE product_variants SET stock = stock - $1, updated_at = NOW() WHERE id = $2 AND stock >= $1",
          [item.quantity, variantId]
        );
        if (deductRes.rowCount !== 1) {
          throw new AppError(400, "Cannot un-cancel order: a variant has insufficient stock.");
        }
      }
    } else if (direction === "restore") {
      await client.query(
        "UPDATE products SET stock = stock + $1, updated_at = NOW() WHERE id = $2",
        [item.quantity, item.product_id]
      );
    } else {
      const deductRes = await client.query(
        "UPDATE products SET stock = stock - $1, updated_at = NOW() WHERE id = $2 AND stock >= $1",
        [item.quantity, item.product_id]
      );
      if (deductRes.rowCount !== 1) {
        throw new AppError(400, "Cannot un-cancel order: a product has insufficient stock.");
      }
    }
  }
}

export async function restoreOrderStockOnce(client, orderId, alreadyRestored) {
  if (alreadyRestored) return false;
  await adjustOrderStock(client, orderId, "restore");
  return true;
}
