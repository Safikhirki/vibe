import "./env.js";
import crypto from "node:crypto";

// Supported Pakistan online payment gateways.
// All online methods remain gated behind ENABLE_ONLINE_PAYMENTS=true AND
// gateway-specific merchant credentials in environment variables.
export const GATEWAY_METHODS = new Set(["safepay", "jazzcash", "easypaisa"]);

const SAFEPAY_TIMESTAMP_TOLERANCE_MS = 5 * 60 * 1000;

function getAppBaseUrl() {
  return String(process.env.APP_BASE_URL || "http://localhost:5173")
    .trim()
    .replace(/\/+$/, "");
}

function formatKarachiTimestamp(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hour = map.hour === "24" ? "00" : map.hour;
  return `${map.year}${map.month}${map.day}${hour}${map.minute}${map.second}`;
}

export function resolveGatewayConfig(gateway, loadedConfig = null, { allowDisabledDb = false } = {}) {
  const gw = String(gateway || "").trim().toLowerCase();
  const useDb = Boolean(loadedConfig && (loadedConfig.enabled || allowDisabledDb));
  const dbCfg = useDb && loadedConfig.config && typeof loadedConfig.config === "object" ? loadedConfig.config : {};
  const dbSec = useDb && loadedConfig.secrets && typeof loadedConfig.secrets === "object" ? loadedConfig.secrets : {};
  const dbLive = Boolean(loadedConfig?.enabled) && loadedConfig?.mode === "live";

  if (gw === "safepay") {
    return {
      source: useDb && (dbSec.secret_key || dbCfg.public_key || dbSec.webhook_secret) ? "db" : "env",
      apiKey: String(dbSec.secret_key || dbCfg.public_key || process.env.SAFEPAY_API_KEY || "").trim(),
      webhookSecret: String(dbSec.webhook_secret || process.env.SAFEPAY_WEBHOOK_SECRET || "").trim(),
      isProd: loadedConfig?.enabled ? dbLive : process.env.SAFEPAY_ENV === "production",
    };
  }
  if (gw === "jazzcash") {
    return {
      source: useDb && (dbCfg.merchant_id || dbSec.integrity_salt) ? "db" : "env",
      merchantId: String(dbCfg.merchant_id || process.env.JAZZCASH_MERCHANT_ID || "").trim(),
      password: String(dbSec.password || process.env.JAZZCASH_PASSWORD || "").trim(),
      integritySalt: String(dbSec.integrity_salt || process.env.JAZZCASH_INTEGRITY_SALT || "").trim(),
      returnUrl: String(dbCfg.return_url || "").trim(),
      isProd: loadedConfig?.enabled ? dbLive : process.env.JAZZCASH_ENV === "production",
    };
  }
  if (gw === "easypaisa") {
    return {
      source: useDb && (dbCfg.store_id || dbSec.hash_key) ? "db" : "env",
      storeId: String(dbCfg.store_id || process.env.EASYPAISA_STORE_ID || "").trim(),
      hashKey: String(dbSec.hash_key || process.env.EASYPAISA_HASH_KEY || "").trim(),
      isProd: loadedConfig?.enabled ? dbLive : process.env.EASYPAISA_ENV === "production",
    };
  }
  return null;
}

export function isGatewayConfigured(gateway, loadedConfig = null) {
  const gw = String(gateway || "").trim().toLowerCase();
  if (!GATEWAY_METHODS.has(gw)) return false;
  const cfg = resolveGatewayConfig(gw, loadedConfig);
  if (!cfg) return false;
  if (gw === "safepay") return Boolean(cfg.apiKey && cfg.webhookSecret);
  if (gw === "jazzcash") return Boolean(cfg.merchantId && cfg.integritySalt);
  if (gw === "easypaisa") return Boolean(cfg.storeId && cfg.hashKey);
  return false;
}

export function getGatewayWebhookSecret(gateway, loadedConfig = null) {
  const gw = String(gateway || "").trim().toLowerCase();
  const cfg = resolveGatewayConfig(gw, loadedConfig, { allowDisabledDb: true });
  if (!cfg) return "";
  if (gw === "safepay") return cfg.webhookSecret;
  if (gw === "jazzcash") return cfg.integritySalt;
  if (gw === "easypaisa") return cfg.hashKey;
  return "";
}

export function computeHmacHex(secret, payloadString, algorithm = "sha256") {
  return crypto
    .createHmac(algorithm, secret)
    .update(payloadString)
    .digest("hex");
}

export function timingSafeEqualString(a, b) {
  const cleanA = String(a || "").trim();
  const cleanB = String(b || "").trim();
  if (!cleanA || !cleanB) return false;
  const bufA = Buffer.from(cleanA, "utf8");
  const bufB = Buffer.from(cleanB, "utf8");
  if (bufA.length !== bufB.length) return false;
  try {
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

export function timingSafeHexEqual(a, b) {
  return timingSafeEqualString(
    String(a || "").trim().toLowerCase(),
    String(b || "").trim().toLowerCase()
  );
}

export function paymentWebhookMatchesOrder({ amount, currency, orderTotal }) {
  return (
    Number.isFinite(Number(amount)) &&
    String(currency || "").trim().toUpperCase() === "PKR" &&
    Number(amount) === Number(orderTotal)
  );
}

/**
 * JazzCash official pp_SecureHash calculation:
 * - Include all non-empty pp_* and ppmpf_* fields except pp_SecureHash
 * - Sort field names in ascending ASCII order
 * - Join values with "&" and prepend "<integritySalt>&"
 * - Compute HMAC-SHA256 using integritySalt as key, uppercase hex
 */
export function computeJazzCashSecureHash(params, integritySalt) {
  const salt = String(integritySalt || "").trim();
  if (!salt) {
    throw new Error("JAZZCASH_INTEGRITY_SALT is required to compute pp_SecureHash.");
  }
  const source = params && typeof params === "object" ? params : {};
  const keys = Object.keys(source)
    .filter((key) => {
      const lower = key.toLowerCase();
      if (lower === "pp_securehash") return false;
      if (!lower.startsWith("pp_") && !lower.startsWith("ppmpf_")) return false;
      const val = source[key];
      return val !== null && val !== undefined && String(val) !== "";
    })
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  const message = [salt, ...keys.map((key) => String(source[key]))].join("&");
  return crypto
    .createHmac("sha256", Buffer.from(salt, "utf8"))
    .update(Buffer.from(message, "utf8"))
    .digest("hex")
    .toUpperCase();
}

/**
 * Easypaisa Hosted Checkout hash builder:
 * - Sort non-empty fields alphabetically as "key=value" joined with "&"
 * - When EASYPAISA_HASH_KEY is 16 bytes, encrypt with AES-128-ECB (base64)
 * - Otherwise fall back to HMAC-SHA256 hex digest
 */
export function computeEasypaisaHash(params, hashKey) {
  const key = String(hashKey || "").trim();
  if (!key) {
    throw new Error("EASYPAISA_HASH_KEY is required to compute Easypaisa hash.");
  }
  const source = params && typeof params === "object" ? params : {};
  const canonical = Object.keys(source)
    .filter((k) => {
      const lower = k.toLowerCase();
      if (
        lower === "merchanthashedreq" ||
        lower === "merchanthashedresp" ||
        lower === "encryptedhashrequest" ||
        lower === "signature"
      ) {
        return false;
      }
      const val = source[k];
      return val !== null && val !== undefined && String(val) !== "";
    })
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
    .map((k) => `${k}=${String(source[k])}`)
    .join("&");

  const keyBuf = Buffer.from(key, "utf8");
  if (keyBuf.length === 16) {
    const cipher = crypto.createCipheriv("aes-128-ecb", keyBuf, null);
    cipher.setAutoPadding(true);
    return Buffer.concat([cipher.update(canonical, "utf8"), cipher.final()]).toString("base64");
  }
  return computeHmacHex(key, canonical, "sha256");
}

function getHeader(headers, name) {
  if (!headers || typeof headers !== "object") return "";
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) {
      return Array.isArray(v) ? String(v[0] || "").trim() : String(v || "").trim();
    }
  }
  return "";
}

function verifySafepayWebhook({ rawBody, headers, body, secret }) {
  const headerSig = getHeader(headers, "x-sfpy-signature");
  if (!headerSig) {
    return { valid: false, reason: "Missing X-SFPY-SIGNATURE header." };
  }

  const payloadStr =
    typeof rawBody === "string" && rawBody.length > 0
      ? rawBody
      : JSON.stringify(body || {});

  const timestamp = getHeader(headers, "x-sfpy-timestamp");
  if (timestamp) {
    const parsedTs = Date.parse(timestamp);
    if (!Number.isFinite(parsedTs)) {
      return { valid: false, reason: "Invalid X-SFPY-TIMESTAMP header." };
    }
    if (Math.abs(Date.now() - parsedTs) > SAFEPAY_TIMESTAMP_TOLERANCE_MS) {
      return { valid: false, reason: "Webhook timestamp outside allowed tolerance." };
    }

    const secretKey = (() => {
      try {
        const decoded = Buffer.from(secret, "base64");
        if (decoded.length > 0 && decoded.toString("base64") === secret) {
          return decoded;
        }
      } catch {
        // fall through to raw UTF-8 secret
      }
      return Buffer.from(secret, "utf8");
    })();

    const expected = `sha256=${crypto
      .createHmac("sha256", secretKey)
      .update(`${timestamp}.${payloadStr}`)
      .digest("hex")}`;

    if (!timingSafeEqualString(headerSig.toLowerCase(), expected.toLowerCase())) {
      return { valid: false, reason: "Invalid Safepay timestamped webhook signature." };
    }
    return { valid: true };
  }

  // Standard Safepay Express Checkout webhook: HMAC-SHA512 hex in X-SFPY-SIGNATURE
  const providedHex = headerSig.replace(/^sha512=/i, "");
  const expectedHex = computeHmacHex(secret, payloadStr, "sha512");
  if (!timingSafeHexEqual(providedHex, expectedHex)) {
    return { valid: false, reason: "Invalid Safepay webhook signature." };
  }
  return { valid: true };
}

function verifyJazzCashWebhook({ body, secret }) {
  const providedHash = String(body?.pp_SecureHash || "").trim();
  if (!providedHash) {
    return { valid: false, reason: "Missing pp_SecureHash field." };
  }
  const expectedHash = computeJazzCashSecureHash(body, secret);
  if (!timingSafeHexEqual(providedHash, expectedHash)) {
    return { valid: false, reason: "Invalid JazzCash pp_SecureHash." };
  }
  return { valid: true };
}

function verifyEasypaisaWebhook({ rawBody, headers, body, secret }) {
  const headerSig = getHeader(headers, "x-easypaisa-signature");
  if (headerSig) {
    const payloadStr =
      typeof rawBody === "string" && rawBody.length > 0
        ? rawBody
        : JSON.stringify(body || {});
    const expected = computeHmacHex(secret, payloadStr, "sha256");
    if (!timingSafeHexEqual(headerSig, expected)) {
      return { valid: false, reason: "Invalid Easypaisa webhook signature." };
    }
    return { valid: true };
  }

  const bodyHash = String(
    body?.merchantHashedResp || body?.encryptedHashRequest || ""
  ).trim();
  if (!bodyHash) {
    return { valid: false, reason: "Missing Easypaisa webhook signature." };
  }

  const expectedBodyHash = computeEasypaisaHash(body, secret);
  if (!timingSafeEqualString(bodyHash, expectedBodyHash)) {
    return { valid: false, reason: "Invalid Easypaisa hashed response." };
  }
  return { valid: true };
}

export function verifyGatewayWebhook({ gateway, rawBody, headers, body, loadedConfig = null }) {
  const gw = String(gateway || "").trim().toLowerCase();
  if (!GATEWAY_METHODS.has(gw)) {
    return { valid: false, reason: "Unsupported payment gateway." };
  }

  const secret = getGatewayWebhookSecret(gw, loadedConfig);
  if (!secret) {
    return { valid: false, reason: "Webhook secret not configured." };
  }

  // Strictly gated dev-only sandbox simulator header
  const vibeSandboxSig = getHeader(headers, "x-vibe-signature");
  if (
    vibeSandboxSig &&
    process.env.NODE_ENV === "development" &&
    process.env.ENABLE_PAYMENT_SANDBOX === "true" &&
    !isGatewayConfigured(gw, loadedConfig)
  ) {
    const payloadStr =
      typeof rawBody === "string" && rawBody.length > 0
        ? rawBody
        : JSON.stringify(body || {});
    const expected = computeHmacHex(secret, payloadStr, "sha256");
    if (!timingSafeHexEqual(vibeSandboxSig, expected)) {
      return { valid: false, reason: "Invalid sandbox webhook signature." };
    }
    return { valid: true };
  }

  if (gw === "safepay") {
    return verifySafepayWebhook({ rawBody, headers, body, secret });
  }
  if (gw === "jazzcash") {
    return verifyJazzCashWebhook({ body, secret });
  }
  if (gw === "easypaisa") {
    return verifyEasypaisaWebhook({ rawBody, headers, body, secret });
  }
  return { valid: false, reason: "Unsupported payment gateway." };
}

export async function createGatewayCheckoutSession({ order, method, loadedConfig = null }) {
  const gateway = String(method || "").toLowerCase();
  if (!GATEWAY_METHODS.has(gateway)) {
    throw new Error(`Unsupported payment gateway: ${gateway}`);
  }

  const cfg = resolveGatewayConfig(gateway, loadedConfig);
  const appBase = getAppBaseUrl();
  const redirectUrl = `${appBase}/account?payment_return=1&order=${encodeURIComponent(
    order.order_number
  )}`;
  const sessionId = `${gateway}_${order.order_number}_${crypto
    .randomBytes(6)
    .toString("hex")}`;

  // 1. Safepay Order Tracker API
  if (gateway === "safepay" && isGatewayConfigured("safepay", loadedConfig)) {
    const isProd = cfg.isProd;
    const baseUrl = isProd
      ? "https://api.getsafepay.com"
      : "https://sandbox.api.getsafepay.com";

    const initRes = await fetch(`${baseUrl}/order/v1/init`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-SFPY-MERCHANT-SECRET": cfg.apiKey,
      },
      body: JSON.stringify({
        client: cfg.apiKey,
        amount: Number(order.total_amount),
        currency: "PKR",
        environment: isProd ? "production" : "sandbox",
      }),
    });

    if (!initRes.ok) {
      const msg = await initRes.text().catch(() => "");
      throw new Error(`Safepay init failed (${initRes.status}): ${msg.slice(0, 160)}`);
    }

    const initData = await initRes.json();
    const tracker = initData?.data?.token || sessionId;
    const checkoutBase = isProd
      ? "https://getsafepay.com/checkout/pay"
      : "https://sandbox.api.getsafepay.com/checkout/pay";

    return {
      gateway,
      mode: isProd ? "live" : "sandbox",
      sessionId: tracker,
      checkoutUrl: `${checkoutBase}?tracker=${encodeURIComponent(
        tracker
      )}&redirect_url=${encodeURIComponent(redirectUrl)}`,
    };
  }

  // 2. JazzCash Hosted Checkout (signed POST form payload, amount in paisa)
  if (gateway === "jazzcash" && isGatewayConfigured("jazzcash", loadedConfig)) {
    const isProd = cfg.isProd;
    const now = new Date();
    const expiry = new Date(now.getTime() + 60 * 60 * 1000);
    const txnRefNo = `T${formatKarachiTimestamp(now)}${crypto
      .randomBytes(2)
      .toString("hex")
      .toUpperCase()}`.slice(0, 20);
    const amountPaisa = String(Math.round(Number(order.total_amount) * 100));
    const jcReturnUrl = cfg.returnUrl
      ? /^https?:\/\//i.test(cfg.returnUrl)
        ? cfg.returnUrl
        : `${appBase}${cfg.returnUrl.startsWith("/") ? "" : "/"}${cfg.returnUrl}`
      : redirectUrl;

    const fields = {
      pp_Version: "1.1",
      pp_TxnType: "",
      pp_Language: "EN",
      pp_MerchantID: cfg.merchantId,
      pp_Password: cfg.password,
      pp_TxnRefNo: txnRefNo,
      pp_Amount: amountPaisa,
      pp_TxnCurrency: "PKR",
      pp_TxnDateTime: formatKarachiTimestamp(now),
      pp_TxnExpiryDateTime: formatKarachiTimestamp(expiry),
      pp_BillReference: String(order.order_number).replace(/[^A-Za-z0-9]/g, "").slice(0, 20),
      pp_Description: `Vibe It order ${order.order_number}`.slice(0, 200),
      pp_ReturnURL: jcReturnUrl,
    };

    fields.pp_SecureHash = computeJazzCashSecureHash(fields, cfg.integritySalt);

    const checkoutUrl = isProd
      ? "https://payments.jazzcash.com.pk/CustomerPortal/transactionmanagement/merchantform/"
      : "https://sandbox.jazzcash.com.pk/CustomerPortal/transactionmanagement/merchantform/";

    return {
      gateway,
      mode: isProd ? "live" : "sandbox",
      sessionId: txnRefNo,
      checkoutUrl,
      method: "POST",
      fields,
    };
  }

  // 3. Easypaisa Hosted Checkout (signed POST form payload)
  if (gateway === "easypaisa" && isGatewayConfigured("easypaisa", loadedConfig)) {
    const isProd = cfg.isProd;
    const expiry = new Date(Date.now() + 60 * 60 * 1000);
    const orderRefNum = String(order.order_number);

    const fields = {
      storeId: cfg.storeId,
      amount: Number(order.total_amount).toFixed(2),
      postBackURL: redirectUrl,
      orderRefNum,
      expiryDate: formatKarachiTimestamp(expiry),
      autoRedirect: "1",
    };

    fields.merchantHashedReq = computeEasypaisaHash(fields, cfg.hashKey);

    const checkoutUrl = isProd
      ? "https://easypay.easypaisa.com.pk/easypay/Index.jsf"
      : "https://easypaystg.easypaisa.com.pk/easypay/Index.jsf";

    return {
      gateway,
      mode: isProd ? "live" : "sandbox",
      sessionId: orderRefNum,
      checkoutUrl,
      method: "POST",
      fields,
    };
  }

  // In production, require configured merchant credentials
  if (process.env.NODE_ENV === "production" && !isGatewayConfigured(gateway, loadedConfig)) {
    throw new Error(
      `Payment gateway "${gateway}" is not configured for production.`
    );
  }

  // Local development sandbox session (payment is ONLY marked paid via signed webhook)
  const checkoutUrl = `${appBase}/checkout/gateway?gateway=${encodeURIComponent(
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
