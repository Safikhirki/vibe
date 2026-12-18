import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  INTEGRATION_CATALOG,
  encryptSecretsObject,
  decryptSecretsObject,
  formatIntegrationForAdmin,
  formatShippingAddressText,
  testIntegrationReadiness,
  sendWhatsAppOrderConfirmation,
  verifyWhatsAppWebhookSignature,
} from "./integrations.js";

test("integration catalog covers payments, couriers and Meta WhatsApp", () => {
  const keys = INTEGRATION_CATALOG.map((p) => p.provider_key);
  for (const required of [
    "jazzcash",
    "easypaisa",
    "safepay",
    "fastpay",
    "postex",
    "leopards",
    "tcs",
    "dex",
    "trax",
    "mnp",
    "meta_whatsapp",
  ]) {
    assert.ok(keys.includes(required), `Missing provider: ${required}`);
  }
});

test("encryptSecretsObject / decryptSecretsObject round-trip and admin masking", () => {
  const secrets = { api_token: "super-secret-postex-token-123" };
  const enc = encryptSecretsObject(secrets);
  assert.ok(enc && !enc.includes("super-secret-postex-token-123"));
  assert.deepEqual(decryptSecretsObject(enc), secrets);

  const postexSpec = INTEGRATION_CATALOG.find((p) => p.provider_key === "postex");
  const formatted = formatIntegrationForAdmin(postexSpec, {
    enabled: true,
    mode: "simulation",
    config_json: { pickup_city: "Lahore" },
    secrets_encrypted: enc,
  });
  assert.equal(formatted.secret_flags.api_token, true);
  assert.equal(JSON.stringify(formatted).includes("super-secret-postex-token-123"), false);
});

test("testIntegrationReadiness distinguishes simulation vs live mode", () => {
  const spec = INTEGRATION_CATALOG.find((p) => p.provider_key === "meta_whatsapp");
  const sim = testIntegrationReadiness({ spec, mode: "simulation", config: {}, secrets: {} });
  assert.equal(sim.ok, true);
  assert.equal(sim.mode, "simulation");
  assert.ok(sim.missing.length > 0);

  const liveMissing = testIntegrationReadiness({ spec, mode: "live", config: {}, secrets: {} });
  assert.equal(liveMissing.ok, false);
  assert.equal(liveMissing.mode, "live");
});

test("formatShippingAddressText never prints [object Object]", () => {
  const txt = formatShippingAddressText({
    street_address: "House 14-B, Street 5, Johar Town",
    city: "Lahore",
    postal_code: "54770",
  });
  assert.equal(txt, "House 14-B, Street 5, Johar Town, Lahore, 54770");
  assert.equal(txt.includes("[object Object]"), false);
});

test("sendWhatsAppOrderConfirmation formats real DB order JSONB cleanly in simulation", async () => {
  const fakePool = { query: async () => ({ rows: [] }) };
  const result = await sendWhatsAppOrderConfirmation(fakePool, {
    order: {
      order_number: "VIBE-1042",
      total_amount: 4500,
      shipping_address: {
        first_name: "Ahmed",
        last_name: "Khan",
        phone: "03001234567",
        street_address: "House 12, Street 5, F-7/2",
        city: "Islamabad",
      },
    },
    confirmUrl: "http://localhost:3001/confirm-order/testtoken123456",
  });
  assert.equal(result.mode, "simulation");
  assert.equal(result.sent, true);
  assert.ok(result.messagePreview.includes("Ahmed Khan"));
  assert.ok(result.messagePreview.includes("VIBE-1042"));
  assert.ok(result.messagePreview.includes("4,500"));
  assert.ok(result.messagePreview.includes("House 12, Street 5, F-7/2, Islamabad"));
  assert.equal(result.messagePreview.includes("[object Object]"), false);
});

import { verifyWhatsAppWebhookToken } from "./integrations.js";

test("verifyWhatsAppWebhookToken uses timing-safe match and rejects empty/wrong tokens", () => {
  const loaded = { secrets: { webhook_verify_token: "vibe-meta-verify-2026" } };
  assert.equal(verifyWhatsAppWebhookToken(loaded, "vibe-meta-verify-2026"), true);
  assert.equal(verifyWhatsAppWebhookToken(loaded, "wrong-token"), false);
  assert.equal(verifyWhatsAppWebhookToken(loaded, ""), false);
  assert.equal(verifyWhatsAppWebhookToken({ secrets: {} }, "vibe-meta-verify-2026"), false);
});

test("template_language is optional so Meta WhatsApp live readiness does not falsely fail", () => {
  const spec = INTEGRATION_CATALOG.find((p) => p.provider_key === "meta_whatsapp");
  const res = testIntegrationReadiness({
    spec,
    mode: "live",
    config: {
      phone_number_id: "1001",
      business_account_id: "2002",
      template_name: "order_confirm_dispatch",
    },
    secrets: {
      access_token: "tok",
      webhook_verify_token: "ver",
    },
  });
  assert.equal(res.ok, true);
  assert.deepEqual(res.missing, []);
});

import { detectCancelIntent, buildCancelIntentReply } from "./integrations.js";

test("detectCancelIntent catches English, Roman Urdu, and common typos", () => {
  const positives = [
    "I want to cancel the order",
    "cancel my order please",
    "cancle krdo",
    "cncl",
    "order cancel kar do",
    "nahi chahiye",
    "order nahi lena",
    "stop dispatch",
    "don't send",
    "rok do bhai",
  ];
  for (const msg of positives) {
    assert.equal(detectCancelIntent(msg), true, `Expected cancel intent for: ${msg}`);
  }

  const negatives = [
    "Thanks, please confirm my order",
    "When will it arrive?",
    "My house number is 14-B",
    "Yes send it today",
  ];
  for (const msg of negatives) {
    assert.equal(detectCancelIntent(msg), false, `Did not expect cancel intent for: ${msg}`);
  }
});

test("buildCancelIntentReply prompts before dispatch and blocks after dispatch", () => {
  const pre = buildCancelIntentReply({
    orderNumber: "VIBE-1099",
    orderStatus: "confirmed",
    confirmUrl: "http://localhost:3001/confirm-order/tok?intent=cancel",
  });
  assert.equal(pre.action, "confirm_cancel_prompt");
  assert.ok(pre.message.includes("Do you want to cancel your order VIBE-1099?"));
  assert.deepEqual(pre.buttons.map((b) => b.id), ["cancel", "keep"]);

  const shipped = buildCancelIntentReply({
    orderNumber: "VIBE-1099",
    orderStatus: "shipped",
  });
  assert.equal(shipped.action, "already_dispatched");
  assert.ok(shipped.message.toLowerCase().includes("already dispatched"));
  assert.equal(shipped.buttons.length, 0);

  const delivered = buildCancelIntentReply({
    orderNumber: "VIBE-1099",
    orderStatus: "delivered",
  });
  assert.equal(delivered.action, "already_delivered");
  assert.ok(delivered.message.toLowerCase().includes("already been delivered"));
});

import { detectCustomerReplyIntent, buildCustomerReply } from "./integrations.js";

test("detectCustomerReplyIntent classifies cancel, address_change, status, confirm, and unknown", () => {
  assert.equal(detectCustomerReplyIntent("I want to cancel my order"), "cancel");
  assert.equal(detectCustomerReplyIntent("don't confirm, cancel it"), "cancel");
  assert.equal(detectCustomerReplyIntent("wrong address, need to change location"), "address_change");
  assert.equal(detectCustomerReplyIntent("mera pata badalna hai"), "address_change");
  assert.equal(detectCustomerReplyIntent("where is my order?"), "status");
  assert.equal(detectCustomerReplyIntent("order kab aayega"), "status");
  assert.equal(detectCustomerReplyIntent("hanji"), "confirm");
  assert.equal(detectCustomerReplyIntent("confirm kar do"), "confirm");
  assert.equal(detectCustomerReplyIntent("random hello message"), "unknown");
});

test("buildCustomerReply includes courier and tracking info when shipped", () => {
  const cancelShipped = buildCustomerReply({
    intent: "cancel",
    orderNumber: "VIBE-2001",
    orderStatus: "shipped",
    courierName: "PostEx",
    trackingNumber: "10928374651",
  });
  assert.equal(cancelShipped.action, "already_dispatched");
  assert.ok(cancelShipped.message.includes("already dispatched"));
  assert.ok(cancelShipped.message.includes("PostEx"));
  assert.ok(cancelShipped.message.includes("10928374651"));

  const addrPre = buildCustomerReply({
    intent: "address_change",
    orderNumber: "VIBE-2001",
    orderStatus: "confirmed",
    confirmUrl: "http://localhost:3001/confirm-order/tok?intent=address",
  });
  assert.equal(addrPre.action, "update_address_prompt");
  assert.ok(addrPre.message.includes("?intent=address"));
});

test("verifyWhatsAppWebhookSignature validates HMAC-SHA256 X-Hub-Signature-256 header", () => {
  const appSecret = "meta-app-secret-test-2026";
  const loaded = { secrets: { app_secret: appSecret } };
  const rawBody = JSON.stringify({ object: "whatsapp_business_account", entry: [] });
  const goodSig = `sha256=${crypto.createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex")}`;

  assert.deepEqual(verifyWhatsAppWebhookSignature(loaded, rawBody, goodSig), {
    valid: true,
    configured: true,
  });

  const tampered = verifyWhatsAppWebhookSignature(loaded, `${rawBody} `, goodSig);
  assert.equal(tampered.valid, false);
  assert.equal(tampered.configured, true);

  const missingHeader = verifyWhatsAppWebhookSignature(loaded, rawBody, "");
  assert.equal(missingHeader.valid, false);
  assert.equal(missingHeader.configured, true);

  const unconfigured = verifyWhatsAppWebhookSignature({ secrets: {} }, rawBody, goodSig);
  assert.equal(unconfigured.valid, false);
  assert.equal(unconfigured.configured, false);
});
