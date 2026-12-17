import "./env.js";
import crypto from "node:crypto";

// No gateway is enabled until an official, reviewed signature implementation
// can be confirmed for the merchant account/API in use.
export const GATEWAY_METHODS = new Set();

function getAppBaseUrl() {
  return String(process.env.APP_BASE_URL || "http://localhost:5173")
    .trim()
    .replace(/\/+$/, "");
}

export function isGatewayConfigured(gateway) {
  if (!GATEWAY_METHODS.has(gateway)) return false;
  if (gateway === "safepay") {
    return Boolean(
      (process.env.SAFEPAY_API_KEY || "").trim() &&
        (process.env.SAFEPAY_WEBHOOK_SECRET || "").trim()
    );
  }
  if (gateway === "jazzcash") {
    return Boolean(
      (process.env.JAZZCASH_MERCHANT_ID || "").trim() &&
        (process.env.JAZZCASH_INTEGRITY_SALT || "").trim()
    );
  }
  if (gateway === "easypaisa") {
    return Boolean(
      (process.env.EASYPAISA_STORE_ID || "").trim() &&
        (process.env.EASYPAISA_HASH_KEY || "").trim()
    );
  }
  return false;
}

export function getGatewayWebhookSecret(gateway) {
  if (gateway === "safepay" && process.env.SAFEPAY_WEBHOOK_SECRET) {
    return process.env.SAFEPAY_WEBHOOK_SECRET.trim();
  }
  if (gateway === "jazzcash" && process.env.JAZZCASH_INTEGRITY_SALT) {
    return process.env.JAZZCASH_INTEGRITY_SALT.trim();
  }
  if (gateway === "easypaisa" && process.env.EASYPAISA_HASH_KEY) {
    return process.env.EASYPAISA_HASH_KEY.trim();
  }
  return "";
}

export function computeHmacHex(secret, payloadString) {
  return crypto
    .createHmac("sha256", secret)
    .update(payloadString)
    .digest("hex");
}

export function timingSafeHexEqual(a, b) {
  const cleanA = String(a || "").trim().toLowerCase();
  const cleanB = String(b || "").trim().toLowerCase();
  if (!cleanA || !cleanB || cleanA.length !== cleanB.length) return false;
  try {
    return crypto.timingSafeEqual(
      Buffer.from(cleanA, "utf8"),
      Buffer.from(cleanB, "utf8")
    );
  } catch {
    return false;
  }
}

export function paymentWebhookMatchesOrder({ amount, currency, orderTotal }) {
  return (
    Number.isFinite(Number(amount)) &&
    String(currency || "").trim().toUpperCase() === "PKR" &&
    Number(amount) === Number(orderTotal)
  );
}

export function verifyGatewayWebhook({ gateway, rawBody, headers, body }) {
  const secret = getGatewayWebhookSecret(gateway);
  if (!secret) {
    return { valid: false, reason: "Webhook secret not configured." };
  }

  const headerSig = String(
    headers["x-sfpy-signature"] ||
      headers["x-easypaisa-signature"] ||
      headers["x-vibe-signature"] ||
      body?.pp_SecureHash ||
      body?.signature ||
      ""
  ).trim();

  if (!headerSig) {
    return { valid: false, reason: "Missing webhook signature." };
  }

  const payloadStr =
    typeof rawBody === "string" && rawBody.length > 0
      ? rawBody
      : JSON.stringify(body || {});
  const expected = computeHmacHex(secret, payloadStr);

  if (!timingSafeHexEqual(headerSig, expected)) {
    return { valid: false, reason: "Invalid webhook signature." };
  }

  return { valid: true };
}

export async function createGatewayCheckoutSession({ order, method }) {
  const gateway = String(method || "").toLowerCase();
  if (!GATEWAY_METHODS.has(gateway)) {
    throw new Error(`Unsupported payment gateway: ${gateway}`);
  }

  const sessionId = `${gateway}_${order.order_number}_${crypto
    .randomBytes(6)
    .toString("hex")}`;

  // Production Safepay integration via Safepay Order Tracker API
  if (gateway === "safepay" && isGatewayConfigured("safepay")) {
    const baseUrl =
      process.env.SAFEPAY_ENV === "production"
        ? "https://api.getsafepay.com"
        : "https://sandbox.api.getsafepay.com";

    const initRes = await fetch(`${baseUrl}/order/v1/init`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-SFPY-MERCHANT-SECRET": process.env.SAFEPAY_API_KEY.trim(),
      },
      body: JSON.stringify({
        client: process.env.SAFEPAY_API_KEY.trim(),
        amount: Number(order.total_amount),
        currency: "PKR",
        environment:
          process.env.SAFEPAY_ENV === "production" ? "production" : "sandbox",
      }),
    });

    if (!initRes.ok) {
      const msg = await initRes.text().catch(() => "");
      throw new Error(`Safepay init failed (${initRes.status}): ${msg.slice(0, 160)}`);
    }

    const initData = await initRes.json();
    const tracker = initData?.data?.token || sessionId;
    const checkoutBase =
      process.env.SAFEPAY_ENV === "production"
        ? "https://getsafepay.com/checkout/pay"
        : "https://sandbox.api.getsafepay.com/checkout/pay";

    const redirectUrl = `${getAppBaseUrl()}/account?payment_return=1&order=${encodeURIComponent(
      order.order_number
    )}`;
    const checkoutUrl = `${checkoutBase}?tracker=${encodeURIComponent(
      tracker
    )}&redirect_url=${encodeURIComponent(redirectUrl)}`;

    return {
      gateway,
      mode: process.env.SAFEPAY_ENV === "production" ? "live" : "sandbox",
      sessionId: tracker,
      checkoutUrl,
    };
  }

  // In production, require configured merchant credentials
  if (process.env.NODE_ENV === "production" && !isGatewayConfigured(gateway)) {
    throw new Error(
      `Payment gateway "${gateway}" is not configured for production.`
    );
  }

  // Local development sandbox session (payment is ONLY marked paid via signed webhook)
  const checkoutUrl = `${getAppBaseUrl()}/checkout/gateway?gateway=${encodeURIComponent(
    gateway
  )}&order=${encodeURIComponent(order.order_number)}&session=${encodeURIComponent(
    sessionId
  )}&amount=${encodeURIComponent(String(order.total_amount))}`;

  return {
    gateway,
    mode: "dev_sandbox",
    sessionId,
    checkoutUrl,
  };
}
