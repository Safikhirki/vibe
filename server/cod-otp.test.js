import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_FALLBACK_COD_OTP,
  generateCodOtp,
  generateCodVerificationToken,
  nextFailedAttemptState,
  resolveCodOtpCode,
} from "./cod-otp.js";

test("COD OTP is six digits", () => {
  for (let i = 0; i < 20; i += 1) {
    assert.match(generateCodOtp(), /^\d{6}$/);
  }
});

test("COD OTP falls back to 123456 only when no live WhatsApp/SMS channel is active", () => {
  assert.equal(resolveCodOtpCode({ hasLiveChannel: false }), DEFAULT_FALLBACK_COD_OTP);
  assert.equal(resolveCodOtpCode({ hasLiveChannel: false }), "123456");
  const liveSamples = new Set(Array.from({ length: 15 }, () => resolveCodOtpCode({ hasLiveChannel: true })));
  for (const code of liveSamples) {
    assert.match(code, /^\d{6}$/);
  }
  assert.ok(liveSamples.size > 1, "live mode should generate random OTPs rather than a fixed code");
});

test("COD verification token is a 32-byte random base64url token", () => {
  const token = generateCodVerificationToken();
  assert.ok(token.length >= 40);
  assert.doesNotMatch(token, /[^A-Za-z0-9_-]/);
});

test("five failed attempts in an hour lock the phone", () => {
  const now = new Date("2026-01-01T00:00:00Z");
  let control = null;
  let state;
  for (let i = 0; i < 5; i += 1) {
    state = nextFailedAttemptState(control, now);
    control = {
      failed_window_started_at: state.failedWindowStartedAt,
      failed_attempts: state.failedAttempts,
    };
  }
  assert.equal(state.failedAttempts, 5);
  assert.ok(state.lockedUntil);
});
