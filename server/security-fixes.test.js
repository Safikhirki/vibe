import test from "node:test";
import assert from "node:assert/strict";
import { redactSensitivePath } from "./security.js";
import {
  encryptSecretsObject,
  decryptSecretsObject,
  validateIntegrationsEnv,
} from "./integrations.js";

function withEnv(overrides, fn) {
  const prev = {};
  for (const [k, v] of Object.entries(overrides)) {
    prev[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  try {
    return fn();
  } finally {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

test("redactSensitivePath masks bearer confirmation, reset, verify, and query tokens", () => {
  assert.equal(
    redactSensitivePath("/api/confirmations/abc123SECRETtoken/respond"),
    "/api/confirmations/[REDACTED]/respond"
  );
  assert.equal(
    redactSensitivePath("/confirm-order/xyz987token?intent=cancel"),
    "/confirm-order/[REDACTED]?intent=cancel"
  );
  assert.equal(
    redactSensitivePath("/api/webhooks/whatsapp?hub.verify_token=my-secret&hub.challenge=123"),
    "/api/webhooks/whatsapp?hub.verify_token=[REDACTED]&hub.challenge=123"
  );
  assert.equal(
    redactSensitivePath("/api/auth/reset-password/supersecret?token=abc"),
    "/api/auth/reset-password/[REDACTED]?token=[REDACTED]"
  );
  assert.equal(redactSensitivePath("/api/products?limit=48"), "/api/products?limit=48");
});

test("integration secret encryption honors VIBE_JWT_SECRET and fails fast in production when missing", () => {
  withEnv(
    {
      NODE_ENV: "production",
      INTEGRATIONS_ENCRYPTION_KEY: undefined,
      VIBE_JWT_SECRET: undefined,
      JWT_SECRET: undefined,
    },
    () => {
      assert.throws(() => validateIntegrationsEnv(), /VIBE_JWT_SECRET/);
    }
  );

  withEnv(
    {
      NODE_ENV: "production",
      INTEGRATIONS_ENCRYPTION_KEY: undefined,
      VIBE_JWT_SECRET: "a-strong-32-char-production-vibe-jwt-secret",
      JWT_SECRET: undefined,
    },
    () => {
      assert.equal(validateIntegrationsEnv(), true);
      const enc = encryptSecretsObject({ api_token: "live-token-xyz" });
      assert.deepEqual(decryptSecretsObject(enc), { api_token: "live-token-xyz" });
    }
  );
});
