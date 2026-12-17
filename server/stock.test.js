import test from "node:test";
import assert from "node:assert/strict";
import { adjustOrderStock, restoreOrderStockOnce } from "./stock.js";

function stockClient({ variant = true } = {}) {
  const state = { product: 10, variant: 3, variantUpdates: 0, productUpdates: 0 };
  return {
    state,
    async query(sql, params) {
      if (sql.includes("FROM order_items oi")) {
        return {
          rows: [{
            id: 1,
            product_id: 7,
            variant_id: variant ? 11 : null,
            quantity: 2,
            product_snapshot: variant ? { variant_id: 11 } : {},
          }],
        };
      }
      if (sql.includes("FROM product_variants WHERE id")) return { rows: [{ id: 11 }] };
      if (sql.includes("UPDATE product_variants")) {
        state.variant += params[0];
        state.variantUpdates += 1;
        return { rowCount: 1 };
      }
      if (sql.includes("UPDATE products")) {
        state.product += params[0];
        state.productUpdates += 1;
        return { rowCount: 1 };
      }
      throw new Error(`Unexpected SQL: ${sql}`);
    },
  };
}

test("cancel twice restores variant stock once", async () => {
  const client = stockClient({ variant: true });
  let stockRestored = false;
  stockRestored = await restoreOrderStockOnce(client, 99, stockRestored);
  await restoreOrderStockOnce(client, 99, stockRestored);
  assert.equal(client.state.variant, 5);
  assert.equal(client.state.variantUpdates, 1);
  assert.equal(client.state.productUpdates, 0);
});

test("base item restores product stock and never variant stock", async () => {
  const client = stockClient({ variant: false });
  await adjustOrderStock(client, 99, "restore");
  assert.equal(client.state.product, 12);
  assert.equal(client.state.productUpdates, 1);
  assert.equal(client.state.variantUpdates, 0);
});
