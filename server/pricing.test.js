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

test("percentage discounts honor maxDiscountAmount cap", () => {
  assert.equal(
    calculateDiscount({ subtotal: 10000, type: "percent", value: 25, maxDiscountAmount: 1000 }),
    1000
  );
  assert.equal(
    calculateDiscount({ subtotal: 2000, type: "percent", value: 25, maxDiscountAmount: 1000 }),
    500
  );
});

test("discounts apply only to eligibleSubtotal when provided", () => {
  assert.equal(
    calculateDiscount({ subtotal: 5000, eligibleSubtotal: 1000, type: "percent", value: 20 }),
    200
  );
  assert.equal(
    calculateDiscount({ subtotal: 5000, eligibleSubtotal: 300, type: "fixed", value: 500 }),
    300
  );
});
