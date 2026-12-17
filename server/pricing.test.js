import test from "node:test";
import assert from "node:assert/strict";
import { calculateDiscount } from "./pricing.js";

test("integer percentage discounts round safely", () => {
  assert.equal(calculateDiscount({ subtotal: 1001, type: "percent", value: 10 }), 100);
  assert.equal(calculateDiscount({ subtotal: 1001, type: "percent", value: 91 }), 901);
});

test("fixed discounts never exceed subtotal", () => {
  assert.equal(calculateDiscount({ subtotal: 500, type: "fixed", value: 800 }), 500);
  assert.equal(calculateDiscount({ subtotal: 500, type: "fixed", value: 200 }), 200);
});
