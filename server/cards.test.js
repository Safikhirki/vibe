import test from "node:test";
import assert from "node:assert/strict";
import {
  isValidLuhn,
  detectCardBrand,
  validateNewCardInput,
  formatCardForOwner,
  formatCardForAdmin,
} from "./cards.js";
import { decryptSecretsObject } from "./integrations.js";

test("Luhn check and card brand detection work accurately", () => {
  assert.equal(isValidLuhn("4242424242424242"), true);
  assert.equal(isValidLuhn("4242424242424243"), false);
  assert.equal(detectCardBrand("4242424242424242"), "Visa");
  assert.equal(detectCardBrand("5555555555554444"), "Mastercard");
  assert.equal(detectCardBrand("6221260000000001"), "UnionPay");
});

test("validateNewCardInput encrypts PAN with AES-256-GCM and never stores CVV", () => {
  const res = validateNewCardInput({
    card_number: "4242 4242 4242 4242",
    cardholder_name: "Safi Ullah",
    exp_month: 12,
    exp_year: 2029,
    cvv: "123",
  });
  assert.equal(res.valid, true);
  assert.equal(res.brand, "Visa");
  assert.equal(res.last4, "4242");
  assert.equal(typeof res.encrypted_payload, "string");
  assert.ok(res.encrypted_payload.length > 20);
  assert.ok(!res.encrypted_payload.includes("4242424242424242"));
  assert.ok(!res.encrypted_payload.includes("Safi Ullah"));

  const decrypted = decryptSecretsObject(res.encrypted_payload);
  assert.equal(decrypted.card_number, "4242424242424242");
  assert.equal(decrypted.cardholder_name, "Safi Ullah");
  assert.equal(decrypted.cvv, undefined);
});

test("formatCardForOwner and formatCardForAdmin strictly mask card data", () => {
  const validated = validateNewCardInput({
    card_number: "4242424242424242",
    cardholder_name: "Ayesha Khan",
    exp_month: 8,
    exp_year: 2029,
  });
  const fakeRow = {
    id: 7,
    user_id: 2,
    brand: validated.brand,
    last4: validated.last4,
    exp_month: validated.exp_month,
    exp_year: validated.exp_year,
    encrypted_payload: validated.encrypted_payload,
    is_default: true,
    created_at: "2026-12-18T12:00:00Z",
  };

  const ownerView = formatCardForOwner(fakeRow);
  assert.equal(ownerView.last4, "4242");
  assert.equal(ownerView.masked_number, "•••• •••• •••• 4242");
  assert.equal(ownerView.cardholder_name, "Ayesha Khan");
  assert.equal(ownerView.card_number, undefined);
  assert.equal(ownerView.encrypted_payload, undefined);

  const adminView = formatCardForAdmin(fakeRow);
  assert.deepEqual(Object.keys(adminView).sort(), ["brand", "last4", "masked_number"]);
  assert.equal(adminView.last4, "4242");
  assert.equal(adminView.masked_number, "•••• 4242");
  assert.equal(adminView.cardholder_name, undefined);
  assert.equal(adminView.exp_month, undefined);
  assert.equal(adminView.exp_year, undefined);
  assert.equal(adminView.encrypted_payload, undefined);
});
