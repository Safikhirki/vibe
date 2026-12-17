import test from "node:test";
import assert from "node:assert/strict";
import {
  GATEWAY_METHODS,
  getGatewayWebhookSecret,
  isGatewayConfigured,
  paymentWebhookMatchesOrder,
} from "./payments.js";

test("online gateways are disabled until an official signature implementation is confirmed", () => {
  assert.equal(GATEWAY_METHODS.size, 0);
  assert.equal(isGatewayConfigured("safepay"), false);
  assert.equal(isGatewayConfigured("jazzcash"), false);
  assert.equal(isGatewayConfigured("easypaisa"), false);
});

test("webhook secret never falls back to JWT or a hardcoded secret", () => {
  assert.equal(getGatewayWebhookSecret("safepay"), "");
  assert.equal(getGatewayWebhookSecret("jazzcash"), "");
  assert.equal(getGatewayWebhookSecret("easypaisa"), "");
});

test("webhook amount and PKR currency must match order total", () => {
  assert.equal(paymentWebhookMatchesOrder({ amount: 2500, currency: "PKR", orderTotal: 2500 }), true);
  assert.equal(paymentWebhookMatchesOrder({ amount: 2499, currency: "PKR", orderTotal: 2500 }), false);
  assert.equal(paymentWebhookMatchesOrder({ amount: 2500, currency: "USD", orderTotal: 2500 }), false);
});
