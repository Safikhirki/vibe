import test from "node:test";
import assert from "node:assert/strict";
import { computeCustomerScore, buildCustomerKey } from "./customer-score.js";

test("new customer starts neutral at score 70", () => {
  const res = computeCustomerScore({});
  assert.equal(res.score, 70);
  assert.equal(res.risk_tier, "neutral");
  assert.equal(res.cod_blocked, false);
});

test("repeat delivered customer becomes trusted", () => {
  const res = computeCustomerScore({
    totalOrders: 3,
    deliveredOrders: 3,
    cancelledOrders: 0,
    codRefusals: 0,
  });
  assert.equal(res.score, 98);
  assert.equal(res.risk_tier, "trusted");
  assert.equal(res.cod_blocked, false);
});

test("cancellations and COD refusals downgrade risk tier and block COD", () => {
  const watch = computeCustomerScore({
    totalOrders: 2,
    deliveredOrders: 0,
    cancelledOrders: 1,
    codRefusals: 1,
  });
  assert.equal(watch.risk_tier, "high_risk");
  assert.equal(watch.score, 33);

  const blocked = computeCustomerScore({
    totalOrders: 3,
    deliveredOrders: 0,
    cancelledOrders: 3,
    codRefusals: 3,
  });
  assert.equal(blocked.score, 0);
  assert.equal(blocked.risk_tier, "high_risk");
  assert.equal(blocked.cod_blocked, true);
});

test("buildCustomerKey prefers userId then email then phone", () => {
  assert.equal(buildCustomerKey({ userId: 42, email: "a@b.pk" }), "user:42");
  assert.equal(buildCustomerKey({ email: "TEST@VibeIt.pk" }), "email:test@vibeit.pk");
  assert.equal(buildCustomerKey({ phoneNorm: "923001234567" }), "phone:923001234567");
});
