import test from "node:test";
import assert from "node:assert/strict";
import {
  GATEWAY_METHODS,
  computeEasypaisaHash,
  computeHmacHex,
  computeJazzCashSecureHash,
  createGatewayCheckoutSession,
  getGatewayWebhookSecret,
  isGatewayConfigured,
  paymentWebhookMatchesOrder,
  verifyGatewayWebhook,
} from "./payments.js";

function withEnv(overrides, fn) {
  const previous = {};
  for (const [k, v] of Object.entries(overrides)) {
    previous[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  const restore = () => {
    for (const [k, v] of Object.entries(previous)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  };
  const result = fn();
  if (result && typeof result.then === "function") {
    return result.finally(restore);
  }
  restore();
  return result;
}

test("all three Pakistan gateways are registered but unconfigured without env vars", () => {
  assert.deepEqual([...GATEWAY_METHODS].sort(), ["easypaisa", "jazzcash", "safepay"]);
  withEnv(
    {
      SAFEPAY_API_KEY: undefined,
      SAFEPAY_WEBHOOK_SECRET: undefined,
      JAZZCASH_MERCHANT_ID: undefined,
      JAZZCASH_INTEGRITY_SALT: undefined,
      EASYPAISA_STORE_ID: undefined,
      EASYPAISA_HASH_KEY: undefined,
    },
    () => {
      assert.equal(isGatewayConfigured("safepay"), false);
      assert.equal(isGatewayConfigured("jazzcash"), false);
      assert.equal(isGatewayConfigured("easypaisa"), false);
    }
  );
});

test("webhook secret never falls back to JWT or a hardcoded secret", () => {
  withEnv(
    {
      VIBE_JWT_SECRET: "super-secret-jwt-value-that-must-not-be-reused",
      SAFEPAY_WEBHOOK_SECRET: undefined,
      JAZZCASH_INTEGRITY_SALT: undefined,
      EASYPAISA_HASH_KEY: undefined,
    },
    () => {
      assert.equal(getGatewayWebhookSecret("safepay"), "");
      assert.equal(getGatewayWebhookSecret("jazzcash"), "");
      assert.equal(getGatewayWebhookSecret("easypaisa"), "");
    }
  );
});

test("webhook amount and PKR currency must match order total", () => {
  assert.equal(paymentWebhookMatchesOrder({ amount: 2500, currency: "PKR", orderTotal: 2500 }), true);
  assert.equal(paymentWebhookMatchesOrder({ amount: 2499, currency: "PKR", orderTotal: 2500 }), false);
  assert.equal(paymentWebhookMatchesOrder({ amount: 2500, currency: "USD", orderTotal: 2500 }), false);
});

test("Safepay webhook verifies HMAC-SHA512 X-SFPY-SIGNATURE and rejects tampering", () => {
  const secret = "safepay_webhook_secret_test";
  const rawBody = JSON.stringify({ event_id: "evt_1", order_number: "VIBE-1001", amount: 2500, currency: "PKR" });
  const sig = computeHmacHex(secret, rawBody, "sha512");

  withEnv({ SAFEPAY_WEBHOOK_SECRET: secret }, () => {
    assert.equal(
      verifyGatewayWebhook({
        gateway: "safepay",
        rawBody,
        headers: { "x-sfpy-signature": sig },
        body: JSON.parse(rawBody),
      }).valid,
      true
    );
    assert.equal(
      verifyGatewayWebhook({
        gateway: "safepay",
        rawBody: rawBody.replace("2500", "100"),
        headers: { "x-sfpy-signature": sig },
        body: JSON.parse(rawBody),
      }).valid,
      false
    );
  });
});

test("Safepay timestamped webhook verifies HMAC-SHA256 and rejects stale timestamps", () => {
  const rawSecret = Buffer.from("raastwire-signing-secret-bytes", "utf8");
  const base64Secret = rawSecret.toString("base64");
  const rawBody = JSON.stringify({ event_id: "evt_2", amount: 1500, currency: "PKR" });
  const freshTs = new Date().toISOString();
  const freshSig = `sha256=${computeHmacHex(rawSecret, `${freshTs}.${rawBody}`, "sha256")}`;
  const staleTs = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const staleSig = `sha256=${computeHmacHex(rawSecret, `${staleTs}.${rawBody}`, "sha256")}`;

  withEnv({ SAFEPAY_WEBHOOK_SECRET: base64Secret }, () => {
    assert.equal(
      verifyGatewayWebhook({
        gateway: "safepay",
        rawBody,
        headers: { "x-sfpy-timestamp": freshTs, "x-sfpy-signature": freshSig },
        body: JSON.parse(rawBody),
      }).valid,
      true
    );
    assert.equal(
      verifyGatewayWebhook({
        gateway: "safepay",
        rawBody,
        headers: { "x-sfpy-timestamp": staleTs, "x-sfpy-signature": staleSig },
        body: JSON.parse(rawBody),
      }).valid,
      false
    );
  });
});

test("JazzCash webhook verifies sorted pp_* HMAC-SHA256 pp_SecureHash", () => {
  const salt = "0F5DD14AE2";
  const body = {
    pp_MerchantID: "MER123",
    pp_OrderInfo: "A48cvE28",
    pp_Amount: "299500",
    pp_SubMerchantID: "",
    order_number: "VIBE-1002",
  };
  const hash = computeJazzCashSecureHash(body, salt);

  withEnv({ JAZZCASH_INTEGRITY_SALT: salt }, () => {
    assert.equal(
      verifyGatewayWebhook({
        gateway: "jazzcash",
        rawBody: "",
        headers: {},
        body: { ...body, pp_SecureHash: hash },
      }).valid,
      true
    );
    assert.equal(
      verifyGatewayWebhook({
        gateway: "jazzcash",
        rawBody: "",
        headers: {},
        body: { ...body, pp_Amount: "100", pp_SecureHash: hash },
      }).valid,
      false
    );
  });
});

test("Easypaisa webhook verifies HMAC header and AES-128-ECB merchantHashedResp", () => {
  const aesKey = "1234567890abcdef"; // 16 bytes for AES-128-ECB
  const rawBody = JSON.stringify({ event_id: "ep_1", order_number: "VIBE-1003", amount: 3000, currency: "PKR" });
  const headerSig = computeHmacHex(aesKey, rawBody, "sha256");

  const callbackBody = {
    orderRefNum: "VIBE-1003",
    responseCode: "0000",
    transactionAmount: "3000.00",
  };
  const bodyHash = computeEasypaisaHash(callbackBody, aesKey);

  withEnv({ EASYPAISA_HASH_KEY: aesKey }, () => {
    assert.equal(
      verifyGatewayWebhook({
        gateway: "easypaisa",
        rawBody,
        headers: { "x-easypaisa-signature": headerSig },
        body: JSON.parse(rawBody),
      }).valid,
      true
    );
    assert.equal(
      verifyGatewayWebhook({
        gateway: "easypaisa",
        rawBody: "",
        headers: {},
        body: { ...callbackBody, merchantHashedResp: bodyHash },
      }).valid,
      true
    );
    assert.equal(
      verifyGatewayWebhook({
        gateway: "easypaisa",
        rawBody: "",
        headers: {},
        body: { ...callbackBody, transactionAmount: "1.00", merchantHashedResp: bodyHash },
      }).valid,
      false
    );
  });
});

test("JazzCash and Easypaisa checkout session builders return signed POST payloads", async () => {
  const order = { order_number: "VIBE-1055", total_amount: 1500 };

  await withEnv(
    {
      NODE_ENV: "production",
      APP_BASE_URL: "https://vibeit.pk",
      JAZZCASH_ENV: "sandbox",
      JAZZCASH_MERCHANT_ID: "MC12345",
      JAZZCASH_PASSWORD: "demo-password",
      JAZZCASH_INTEGRITY_SALT: "sandbox-salt-123",
      EASYPAISA_ENV: "sandbox",
      EASYPAISA_STORE_ID: "98765",
      EASYPAISA_HASH_KEY: "1234567890abcdef",
    },
    async () => {
      const jc = await createGatewayCheckoutSession({ order, method: "jazzcash" });
      assert.equal(jc.gateway, "jazzcash");
      assert.equal(jc.method, "POST");
      assert.equal(jc.fields.pp_Amount, "150000");
      assert.equal(
        jc.fields.pp_SecureHash,
        computeJazzCashSecureHash(jc.fields, "sandbox-salt-123")
      );

      const ep = await createGatewayCheckoutSession({ order, method: "easypaisa" });
      assert.equal(ep.gateway, "easypaisa");
      assert.equal(ep.method, "POST");
      assert.equal(ep.fields.amount, "1500.00");
      assert.equal(
        ep.fields.merchantHashedReq,
        computeEasypaisaHash(ep.fields, "1234567890abcdef")
      );
    }
  );
});

test("Admin API Hub DB config overrides .env for checkout and webhooks when enabled", async () => {
  const order = { order_number: "VIBE-2099", total_amount: 4200 };
  const jcLoaded = {
    enabled: true,
    mode: "live",
    config: { merchant_id: "DB_MC_999", return_url: "/api/payments/jazzcash/return" },
    secrets: { password: "db-secret-password", integrity_salt: "DB_SALT_999" },
  };
  const epLoaded = {
    enabled: true,
    mode: "live",
    config: { store_id: "DB_STORE_77" },
    secrets: { hash_key: "abcdef1234567890" },
  };
  const disabledJc = {
    enabled: false,
    mode: "live",
    config: { merchant_id: "DB_MC_999" },
    secrets: { integrity_salt: "DB_SALT_999" },
  };

  await withEnv(
    {
      NODE_ENV: "production",
      JAZZCASH_MERCHANT_ID: undefined,
      JAZZCASH_PASSWORD: undefined,
      JAZZCASH_INTEGRITY_SALT: undefined,
      EASYPAISA_STORE_ID: undefined,
      EASYPAISA_HASH_KEY: undefined,
    },
    async () => {
      assert.equal(isGatewayConfigured("jazzcash", disabledJc), false);
      assert.equal(isGatewayConfigured("jazzcash", jcLoaded), true);
      assert.equal(getGatewayWebhookSecret("jazzcash", jcLoaded), "DB_SALT_999");
      assert.equal(getGatewayWebhookSecret("jazzcash", disabledJc), "DB_SALT_999");

      const jcSession = await createGatewayCheckoutSession({
        order,
        method: "jazzcash",
        loadedConfig: jcLoaded,
      });
      assert.equal(jcSession.mode, "live");
      assert.ok(!jcSession.checkoutUrl.includes("sandbox."));
      assert.equal(jcSession.fields.pp_MerchantID, "DB_MC_999");
      assert.ok(jcSession.fields.pp_ReturnURL.endsWith("/api/payments/jazzcash/return"));
      assert.equal(
        jcSession.fields.pp_SecureHash,
        computeJazzCashSecureHash(jcSession.fields, "DB_SALT_999")
      );

      const jcWebhookBody = {
        pp_MerchantID: "DB_MC_999",
        pp_Amount: "420000",
        order_number: "VIBE-2099",
      };
      const jcSig = computeJazzCashSecureHash(jcWebhookBody, "DB_SALT_999");
      assert.equal(
        verifyGatewayWebhook({
          gateway: "jazzcash",
          rawBody: "",
          headers: {},
          body: { ...jcWebhookBody, pp_SecureHash: jcSig },
          loadedConfig: jcLoaded,
        }).valid,
        true
      );

      const epSession = await createGatewayCheckoutSession({
        order,
        method: "easypaisa",
        loadedConfig: epLoaded,
      });
      assert.equal(epSession.mode, "live");
      assert.ok(!epSession.checkoutUrl.includes("easypaystg."));
      assert.equal(epSession.fields.storeId, "DB_STORE_77");
      assert.equal(
        epSession.fields.merchantHashedReq,
        computeEasypaisaHash(epSession.fields, "abcdef1234567890")
      );
    }
  );
});
