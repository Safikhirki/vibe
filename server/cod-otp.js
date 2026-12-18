import crypto from "node:crypto";

export const DEFAULT_FALLBACK_COD_OTP = "123456";

export function generateCodOtp() {
  return String(crypto.randomInt(100000, 1000000)).padStart(6, "0");
}

export function resolveCodOtpCode({ hasLiveChannel = false } = {}) {
  return hasLiveChannel ? generateCodOtp() : DEFAULT_FALLBACK_COD_OTP;
}

export function generateCodVerificationToken() {
  return crypto.randomBytes(32).toString("base64url");
}

export function nextFailedAttemptState(control, now = new Date(), failedLimit = 5) {
  const hourMs = 60 * 60_000;
  const reset =
    !control ||
    now.getTime() - new Date(control.failed_window_started_at).getTime() > hourMs;
  const failedAttempts = reset ? 1 : Number(control.failed_attempts) + 1;
  return {
    reset,
    failedAttempts,
    failedWindowStartedAt: reset ? now : new Date(control.failed_window_started_at),
    lockedUntil: failedAttempts >= failedLimit ? new Date(now.getTime() + 15 * 60_000) : null,
  };
}
