import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyCustomerMessage,
  detectCustomerReplyIntent,
  INTENT_RULE_CATALOG,
} from "./whatsapp-intents.js";
import { buildCustomerReply } from "./integrations.js";

test("catalog has comprehensive rule coverage across 6 intents", () => {
  const intents = new Set(INTENT_RULE_CATALOG.map((r) => r.intent));
  for (const required of ["cancel", "address_change", "phone_change", "reschedule", "status", "confirm"]) {
    assert.ok(intents.has(required), `Missing intent group: ${required}`);
  }
  assert.ok(INTENT_RULE_CATALOG.length >= 40, `Expected 40+ rules, got ${INTENT_RULE_CATALOG.length}`);
});

test("classifies 65+ real Pakistani customer messages (English, Roman Urdu, Urdu, typos, emojis)", () => {
  const cases = [
    // CANCEL (16)
    ["I want to cancel the order", "cancel"],
    ["cancel my order please", "cancel"],
    ["plz cancel", "cancel"],
    ["cancle krdo", "cancel"],
    ["cncl", "cancel"],
    ["don't send", "cancel"],
    ["stop dispatch", "cancel"],
    ["changed my mind", "cancel"],
    ["ordered by mistake", "cancel"],
    ["duplicate order", "cancel"],
    ["mene apna order cancel karna hai", "cancel"],
    ["nahi chahiye", "cancel"],
    ["order nahi lena", "cancel"],
    ["na bhejo", "cancel"],
    ["rok do", "cancel"],
    ["galti se order ho gaya", "cancel"],
    ["آرڈر منسوخ کریں", "cancel"],
    ["نہیں چاہیے", "cancel"],

    // ADDRESS CHANGE (18)
    ["change my delivery address", "address_change"],
    ["update shipping address", "address_change"],
    ["wrong address", "address_change"],
    ["I shifted to a new house", "address_change"],
    ["deliver to a different location", "address_change"],
    ["forgot to add landmark", "address_change"],
    ["mene apna address change karna hai", "address_change"],
    ["mera address change kar do delivery ka", "address_change"],
    ["mera pata tabdeel karna hai", "address_change"],
    ["change kar do mera address", "address_change"],
    ["address galat hai", "address_change"],
    ["galat pata hai", "address_change"],
    ["ghar shift ho gaya", "address_change"],
    ["dusre address pe bhejo", "address_change"],
    ["office ke address pe bhejo", "address_change"],
    ["landmark add karna hai", "address_change"],
    ["location pin bhej raha hun", "address_change"],
    ["پتہ تبدیل کرنا ہے", "address_change"],

    // PHONE CHANGE (7)
    ["change my phone number", "phone_change"],
    ["wrong mobile number", "phone_change"],
    ["call me on another number", "phone_change"],
    ["number change karna hai", "phone_change"],
    ["dusre number pe call karna", "phone_change"],
    ["sim band hai", "phone_change"],
    ["نمبر تبدیل کرنا ہے", "phone_change"],

    // RESCHEDULE (8)
    ["deliver tomorrow please", "reschedule"],
    ["not at home today", "reschedule"],
    ["out of city", "reschedule"],
    ["hold my order", "reschedule"],
    ["kal deliver karna", "reschedule"],
    ["ghar pe nahi hun", "reschedule"],
    ["5 baje ke baad", "reschedule"],
    ["کل ڈیلیور کریں", "reschedule"],

    // STATUS / TRACKING (7)
    ["where is my order", "status"],
    ["order status", "status"],
    ["tracking number", "status"],
    ["kab tak aayega", "status"],
    ["order kahan pohancha", "status"],
    ["rider ka number", "status"],
    ["آرڈر کہاں ہے", "status"],

    // CONFIRM (9)
    ["yes", "confirm"],
    ["ok", "confirm"],
    ["confirm", "confirm"],
    ["hanji", "confirm"],
    ["theek hai", "confirm"],
    ["confirm kar do", "confirm"],
    ["bhej do", "confirm"],
    ["👍", "confirm"],
    ["جی ہاں", "confirm"],
  ];

  for (const [msg, expected] of cases) {
    const res = classifyCustomerMessage(msg);
    assert.equal(
      res.intent,
      expected,
      `Message "${msg}" expected "${expected}" but got "${res.intent}" (rule: ${res.ruleId}, blocked: ${res.blockedIntents})`
    );
  }
});

test("negation guards block false cancellations and false address changes", () => {
  assert.notEqual(detectCustomerReplyIntent("don't cancel my order"), "cancel");
  assert.notEqual(detectCustomerReplyIntent("cancel nahi karna"), "cancel");
  assert.notEqual(detectCustomerReplyIntent("galti se cancel ho gaya"), "cancel");
  assert.notEqual(detectCustomerReplyIntent("کینسل نہیں کرنا"), "cancel");
  assert.notEqual(detectCustomerReplyIntent("address sahi hai"), "address_change");
  assert.notEqual(detectCustomerReplyIntent("address change nahi karna"), "address_change");
  assert.notEqual(detectCustomerReplyIntent("don't change my address"), "address_change");
});

test("fallback concern prompt triggers on unrecognized messages for active orders", () => {
  const pre = buildCustomerReply({
    intent: "unknown",
    orderNumber: "VIBE-3001",
    orderStatus: "confirmed",
    confirmUrl: "http://localhost:3001/confirm-order/tok?intent=concern",
  });
  assert.equal(pre.action, "fallback_concern_prompt");
  assert.ok(pre.message.includes("Do you have some concern"));
  assert.deepEqual(
    pre.buttons.map((b) => b.title),
    ["Change Shipping Address", "Cancel My Order"]
  );

  const shipped = buildCustomerReply({
    intent: "unknown",
    orderNumber: "VIBE-3001",
    orderStatus: "shipped",
    courierName: "Leopards",
    trackingNumber: "LE78901234",
  });
  assert.equal(shipped.action, "fallback_dispatched");
  assert.ok(shipped.message.includes("already shipped"));
  assert.ok(shipped.message.includes("Leopards"));
});
