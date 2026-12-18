export {
  classifyCustomerMessage,
  detectCustomerReplyIntent,
  detectCancelIntent,
  INTENT_RULE_CATALOG,
  NEGATION_GUARDS,
} from "./whatsapp-intents.js";
import crypto from "crypto";

// Central catalog of Pakistan Payment Gateways, COD Couriers & Communication APIs.
// Fields marked `secret: true` are encrypted at rest with AES-256-GCM and masked in API responses.
export const INTEGRATION_CATALOG = [
  // ================= PAYMENT GATEWAYS =================
  {
    provider_key: "jazzcash",
    category: "payment",
    display_name: "JazzCash",
    description: "Mobile wallet & card checkout for Pakistan (MWALLET / MPAY).",
    fields: [
      { key: "merchant_id", label: "Merchant ID", placeholder: "MC12345" },
      { key: "return_url", label: "Return URL", placeholder: "/api/payments/jazzcash/return" },
      { key: "password", label: "Password", secret: true },
      { key: "integrity_salt", label: "Integrity Salt", secret: true },
    ],
  },
  {
    provider_key: "easypaisa",
    category: "payment",
    display_name: "EasyPaisa",
    description: "EasyPaisa MA / OTC & digital wallet payments.",
    fields: [
      { key: "store_id", label: "Store ID", placeholder: "12345" },
      { key: "account_num", label: "Account Number", placeholder: "0300XXXXXXX" },
      { key: "hash_key", label: "Hash / Secret Key", secret: true },
    ],
  },
  {
    provider_key: "safepay",
    category: "payment",
    display_name: "Safepay",
    description: "Local & international debit/credit card checkout.",
    fields: [
      { key: "public_key", label: "API Key (Public)", placeholder: "sec_..." },
      { key: "secret_key", label: "Secret Key", secret: true },
      { key: "webhook_secret", label: "Webhook Secret", secret: true },
    ],
  },
  {
    provider_key: "fastpay",
    category: "payment",
    display_name: "FastPay / PayFast PK",
    description: "PayFast Pakistan bank transfer, cards & wallet aggregator.",
    fields: [
      { key: "merchant_id", label: "Merchant ID", placeholder: "102" },
      { key: "secured_key", label: "Secured Key", secret: true },
      { key: "api_key", label: "API Key", secret: true },
    ],
  },

  // ================= COURIERS & COD LOGISTICS =================
  {
    provider_key: "postex",
    category: "courier",
    display_name: "PostEx",
    description: "Nationwide COD parcels with instant upfront payout & tracking API.",
    fields: [
      { key: "pickup_address_code", label: "Pickup Address Code", placeholder: "001" },
      { key: "pickup_city", label: "Pickup City", placeholder: "Lahore" },
      { key: "api_token", label: "API Token", secret: true },
    ],
  },
  {
    provider_key: "leopards",
    category: "courier",
    display_name: "Leopards Courier",
    description: "Leopards COD booking, CN generation & tracking webhook.",
    fields: [
      { key: "origin_city", label: "Origin City Code", placeholder: "789 (Lahore)" },
      { key: "api_key", label: "API Key", secret: true },
      { key: "api_password", label: "API Password", secret: true },
    ],
  },
  {
    provider_key: "tcs",
    category: "courier",
    display_name: "TCS Express",
    description: "TCS COD Express booking, airway bill & status sync.",
    fields: [
      { key: "cost_center_code", label: "Cost Center Code", placeholder: "CC01" },
      { key: "username", label: "Account Username", placeholder: "vibeit" },
      { key: "client_id", label: "X-IBM-Client-Id", secret: true },
      { key: "password", label: "Account Password", secret: true },
    ],
  },
  {
    provider_key: "dex",
    category: "courier",
    display_name: "Daraz Express (DEX)",
    description: "DEX nationwide COD pickup & last-mile delivery integration.",
    fields: [
      { key: "merchant_code", label: "Merchant / Seller Code", placeholder: "DEX-PK-001" },
      { key: "pickup_city", label: "Pickup City", placeholder: "Lahore" },
      { key: "api_key", label: "API Key", secret: true },
      { key: "api_secret", label: "API Secret", secret: true },
    ],
  },
  {
    provider_key: "trax",
    category: "courier",
    display_name: "Trax Logistics",
    description: "Trax COD booking & real-time shipment status updates.",
    fields: [
      { key: "pickup_address_id", label: "Pickup Address ID", placeholder: "1234" },
      { key: "api_key", label: "Authorization Token", secret: true },
    ],
  },
  {
    provider_key: "mnp",
    category: "courier",
    display_name: "M&P Courier",
    description: "Muller & Phipps Express COD booking & tracking.",
    fields: [
      { key: "account_no", label: "Account Number", placeholder: "MP-001" },
      { key: "origin_city", label: "Origin City", placeholder: "Lahore" },
      { key: "username", label: "API Username", placeholder: "vibeit" },
      { key: "password", label: "API Password", secret: true },
    ],
  },

  // ================= COMMUNICATION (META WHATSAPP) =================
  {
    provider_key: "meta_whatsapp",
    category: "communication",
    display_name: "Meta WhatsApp Cloud API",
    description: "Automated order confirmation messages with Confirm / Cancel dispatch buttons.",
    fields: [
      { key: "phone_number_id", label: "Phone Number ID", placeholder: "100000000000000" },
      { key: "business_account_id", label: "WABA ID", placeholder: "200000000000000" },
      { key: "template_name", label: "Template Name", placeholder: "order_confirm_dispatch" },
      { key: "template_language", label: "Template Language", placeholder: "en_US", optional: true },
      { key: "access_token", label: "Permanent Access Token", secret: true },
      { key: "webhook_verify_token", label: "Webhook Verify Token", secret: true },
      { key: "app_secret", label: "Meta App Secret (Webhook Signature)", secret: true, optional: true },
    ],
  },
];

export const INTEGRATION_MAP = new Map(
  INTEGRATION_CATALOG.map((item) => [item.provider_key, item])
);

function getEncryptionKey() {
  const envKey =
    process.env.INTEGRATIONS_ENCRYPTION_KEY ||
    process.env.VIBE_JWT_SECRET ||
    process.env.JWT_SECRET;
  if (!envKey && process.env.NODE_ENV === "production") {
    throw new Error(
      "INTEGRATIONS_ENCRYPTION_KEY or VIBE_JWT_SECRET must be set in production."
    );
  }
  const raw = envKey || "vibe-it-dev-local-integrations-key";
  return crypto.createHash("sha256").update(String(raw)).digest();
}

export function validateIntegrationsEnv() {
  if (process.env.NODE_ENV === "production") {
    getEncryptionKey();
  }
  return true;
}

export function encryptSecretsObject(obj) {
  const clean = obj && typeof obj === "object" ? obj : {};
  if (Object.keys(clean).length === 0) return "";
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(clean), "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptSecretsObject(encoded) {
  if (!encoded || typeof encoded !== "string") return {};
  try {
    const parts = encoded.split(".");
    if (parts.length !== 3) return {};
    const [ivB64, tagB64, dataB64] = parts;
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      getEncryptionKey(),
      Buffer.from(ivB64, "base64url")
    );
    decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
    const dec = Buffer.concat([
      decipher.update(Buffer.from(dataB64, "base64url")),
      decipher.final(),
    ]);
    const parsed = JSON.parse(dec.toString("utf8"));
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function isProviderEnvConfigured(providerKey) {
  switch (providerKey) {
    case "safepay":
      return Boolean(
        String(process.env.SAFEPAY_API_KEY || "").trim() &&
          String(process.env.SAFEPAY_WEBHOOK_SECRET || "").trim()
      );
    case "jazzcash":
      return Boolean(
        String(process.env.JAZZCASH_MERCHANT_ID || "").trim() &&
          String(process.env.JAZZCASH_INTEGRITY_SALT || "").trim()
      );
    case "easypaisa":
      return Boolean(
        String(process.env.EASYPAISA_STORE_ID || "").trim() &&
          String(process.env.EASYPAISA_HASH_KEY || "").trim()
      );
    default:
      return false;
  }
}

export function verifyWhatsAppWebhookToken(loaded, incomingToken) {
  const expected = String(loaded?.secrets?.webhook_verify_token || "").trim();
  const actual = String(incomingToken || "").trim();
  if (!expected || !actual) return false;
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(actual, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function verifyWhatsAppWebhookSignature(loaded, rawBody, signatureHeader) {
  const appSecret = String(
    loaded?.secrets?.app_secret || process.env.META_APP_SECRET || ""
  ).trim();
  if (!appSecret) {
    return { valid: false, configured: false, reason: "Meta App Secret not configured." };
  }
  const header = String(signatureHeader || "").trim();
  if (!header.startsWith("sha256=")) {
    return { valid: false, configured: true, reason: "Missing or malformed X-Hub-Signature-256 header." };
  }
  const expected = `sha256=${crypto
    .createHmac("sha256", appSecret)
    .update(String(rawBody || ""), "utf8")
    .digest("hex")}`;
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(header, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, configured: true, reason: "Invalid X-Hub-Signature-256 signature." };
  }
  return { valid: true, configured: true };
}

export function formatIntegrationForAdmin(spec, row) {
  const configJson = row?.config_json && typeof row.config_json === "object" ? row.config_json : {};
  const secrets = decryptSecretsObject(row?.secrets_encrypted || "");
  const secretFlags = {};
  for (const field of spec.fields) {
    if (field.secret) {
      secretFlags[field.key] = Boolean(secrets[field.key]);
    }
  }
  const hasAnySecret = Object.values(secretFlags).some(Boolean);
  const requiredFields = spec.fields.filter((f) => !f.optional);
  const envConfigured = isProviderEnvConfigured(spec.provider_key);
  return {
    provider_key: spec.provider_key,
    category: spec.category,
    display_name: spec.display_name,
    description: spec.description,
    fields: spec.fields,
    enabled: Boolean(row?.enabled),
    mode: row?.mode === "live" ? "live" : "simulation",
    config: configJson,
    secret_flags: secretFlags,
    env_configured: envConfigured,
    configured:
      requiredFields.every((f) => (f.secret ? Boolean(secrets[f.key]) : Boolean(configJson[f.key]))) ||
      envConfigured ||
      (row?.mode !== "live" && (Boolean(row?.enabled) || hasAnySecret)),
    updated_at: row?.updated_at || null,
  };
}

export async function loadIntegrationConfig(pool, providerKey) {
  const spec = INTEGRATION_MAP.get(providerKey);
  if (!spec) return null;
  const { rows } = await pool.query(
    "SELECT * FROM api_configurations WHERE provider_key = $1",
    [providerKey]
  );
  const row = rows[0] || null;
  return {
    spec,
    enabled: Boolean(row?.enabled),
    mode: row?.mode === "live" ? "live" : "simulation",
    config: row?.config_json && typeof row.config_json === "object" ? row.config_json : {},
    secrets: decryptSecretsObject(row?.secrets_encrypted || ""),
  };
}

export function testIntegrationReadiness(loaded) {
  if (!loaded) return { ok: false, message: "Unknown integration provider." };
  const missing = loaded.spec.fields
    .filter((f) => !f.optional)
    .filter((f) => (f.secret ? !loaded.secrets[f.key] : !loaded.config[f.key]))
    .map((f) => f.label);

  if (loaded.mode === "simulation") {
    return {
      ok: true,
      mode: "simulation",
      message: `${loaded.spec.display_name} is ready in Simulation mode.${
        missing.length ? ` Missing for Live mode: ${missing.join(", ")}.` : " All live fields are populated!"
      }`,
      missing,
    };
  }

  if (missing.length > 0) {
    return {
      ok: false,
      mode: "live",
      message: `Live mode requires: ${missing.join(", ")}.`,
      missing,
    };
  }

  return {
    ok: true,
    mode: "live",
    message: `${loaded.spec.display_name} live configuration has all required credentials.`,
    missing: [],
  };
}

/**
 * Adapter for sending WhatsApp order confirmation messages with Confirm / Cancel buttons.
 * Runs in safe simulation mode until Meta WhatsApp Cloud API is configured and switched to live.
 */
export function formatShippingAddressText(rawAddress, fallbackCity = "") {
  if (!rawAddress) return fallbackCity || "Pakistan";
  if (typeof rawAddress === "string") return rawAddress.trim() || fallbackCity || "Pakistan";
  if (typeof rawAddress === "object") {
    const parts = [
      rawAddress.street_address,
      rawAddress.city || fallbackCity,
      rawAddress.postal_code,
    ]
      .map((p) => String(p || "").trim())
      .filter(Boolean);
    return parts.join(", ") || "Pakistan";
  }
  return fallbackCity || "Pakistan";
}

export async function sendWhatsAppOrderConfirmation(pool, { order, confirmUrl, address }) {
  const loaded = await loadIntegrationConfig(pool, "meta_whatsapp");
  const addrObj =
    order?.shipping_address && typeof order.shipping_address === "object"
      ? order.shipping_address
      : null;
  const customerName =
    order?.customer_name ||
    [addrObj?.first_name, addrObj?.last_name].filter(Boolean).join(" ").trim() ||
    "Customer";
  const amount = Number(order?.total_amount ?? order?.total ?? 0);
  const phone = order?.phone || addrObj?.phone || "";
  const formattedAddress = formatShippingAddressText(
    address ?? addrObj,
    order?.city || addrObj?.city || ""
  );

  const messagePreview = [
    `Hi ${customerName},`,
    `Your Vibe It order ${order.order_number} (Rs. ${amount.toLocaleString("en-US")}) is ready for dispatch.`,
    `Delivery address: ${formattedAddress}`,
    `Please confirm or cancel dispatch:`,
    confirmUrl,
  ].join("\n");

  const canSendLive =
    loaded &&
    loaded.enabled &&
    loaded.mode === "live" &&
    loaded.config.phone_number_id &&
    loaded.secrets.access_token &&
    phone;

  if (!canSendLive) {
    return {
      mode: "simulation",
      sent: true,
      messagePreview,
    };
  }

  const normalizedPhone = String(phone || "").replace(/[^\d]/g, "");
  const to = normalizedPhone.startsWith("0") ? `92${normalizedPhone.slice(1)}` : normalizedPhone;
  const endpoint = ["https:", "", "graph.facebook.com", "v21.0", encodeURIComponent(loaded.config.phone_number_id), "messages"].join("/");
  const templateName = String(loaded.config.template_name || "").trim();
  const templateLang = String(loaded.config.template_language || "en_US").trim() || "en_US";

  const payload = templateName
    ? {
        messaging_product: "whatsapp",
        to,
        type: "template",
        template: {
          name: templateName,
          language: { code: templateLang },
          components: [
            {
              type: "body",
              parameters: [
                { type: "text", text: customerName },
                { type: "text", text: String(order.order_number || "") },
                { type: "text", text: `Rs. ${amount.toLocaleString("en-US")}` },
                { type: "text", text: formattedAddress },
                { type: "text", text: String(confirmUrl || "") },
              ],
            },
          ],
        },
      }
    : {
        messaging_product: "whatsapp",
        to,
        type: "text",
        text: { body: messagePreview, preview_url: true },
      };

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${loaded.secrets.access_token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`Meta WhatsApp API error (${response.status}): ${errText.slice(0, 200)}`);
  }

  return {
    mode: "live",
    sent: true,
    messagePreview,
  };
}

export function buildCancelIntentReply({ orderNumber, orderStatus, confirmUrl = "" }) {
  const status = String(orderStatus || "").toLowerCase();
  if (status === "shipped") {
    return {
      action: "already_dispatched",
      message: `Your order ${orderNumber} is already dispatched and on its way to you.`,
      buttons: [],
    };
  }
  if (status === "delivered") {
    return {
      action: "already_delivered",
      message: `Your order ${orderNumber} has already been delivered.`,
      buttons: [],
    };
  }
  if (status === "cancelled") {
    return {
      action: "already_cancelled",
      message: `Your order ${orderNumber} is already cancelled.`,
      buttons: [],
    };
  }
  return {
    action: "confirm_cancel_prompt",
    message: confirmUrl
      ? `Do you want to cancel your order ${orderNumber}? Choose Cancel Order or Keep Order:
${confirmUrl}`
      : `Do you want to cancel your order ${orderNumber}?`,
    buttons: [
      { id: "cancel", title: "Cancel Order" },
      { id: "keep", title: "Keep Order" },
    ],
  };
}

export async function sendWhatsAppTextReply(pool, { phone, message }) {
  const loaded = await loadIntegrationConfig(pool, "meta_whatsapp");
  const canSendLive =
    loaded &&
    loaded.enabled &&
    loaded.mode === "live" &&
    loaded.config.phone_number_id &&
    loaded.secrets.access_token &&
    phone;

  if (!canSendLive) {
    return { mode: "simulation", sent: true, message };
  }

  const normalizedPhone = String(phone || "").replace(/[^\d]/g, "");
  const to = normalizedPhone.startsWith("0") ? `92${normalizedPhone.slice(1)}` : normalizedPhone;
  const endpoint = ["https:", "", "graph.facebook.com", "v21.0", encodeURIComponent(loaded.config.phone_number_id), "messages"].join("/");

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${loaded.secrets.access_token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "text",
      text: { body: message, preview_url: true },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`Meta WhatsApp API error (${response.status}): ${errText.slice(0, 200)}`);
  }
  return { mode: "live", sent: true, message };
}

export function buildCustomerReply({
  intent,
  orderNumber,
  orderStatus,
  confirmUrl = "",
  courierName = "",
  trackingNumber = "",
}) {
  const status = String(orderStatus || "").toLowerCase();
  const trackingSuffix =
    courierName || trackingNumber
      ? ` (${[courierName, trackingNumber ? `Tracking: ${trackingNumber}` : ""].filter(Boolean).join(" · ")})`
      : "";

  if (intent === "cancel") {
    if (status === "shipped") {
      return {
        action: "already_dispatched",
        message: `Your order ${orderNumber} is already dispatched and on its way to you${trackingSuffix}.`,
        buttons: [],
      };
    }
    return buildCancelIntentReply({ orderNumber, orderStatus: status, confirmUrl });
  }

  if (intent === "address_change") {
    if (["shipped", "delivered"].includes(status)) {
      return {
        action: "already_dispatched",
        message: `Your order ${orderNumber} is already ${status}${trackingSuffix}, so the delivery address can no longer be changed.`,
        buttons: [],
      };
    }
    if (status === "cancelled") {
      return {
        action: "already_cancelled",
        message: `Your order ${orderNumber} is cancelled. Please place a new order with your updated address.`,
        buttons: [],
      };
    }
    return {
      action: "update_address_prompt",
      message: confirmUrl
        ? `Update your delivery address for order ${orderNumber} before dispatch:
${confirmUrl}`
        : `Please reply with your complete updated address for order ${orderNumber}.`,
      buttons: [{ id: "update_address", title: "Update Address" }],
    };
  }

  if (intent === "phone_change") {
    if (["delivered", "cancelled"].includes(status)) {
      return {
        action: "already_closed",
        message: `Your order ${orderNumber} is already ${status}.`,
        buttons: [],
      };
    }
    return {
      action: "phone_change_ack",
      message: `Got it! Please reply with your new mobile number for order ${orderNumber}. Our team has been alerted to update the rider contact${trackingSuffix}.`,
      buttons: [],
    };
  }

  if (intent === "reschedule") {
    if (["delivered", "cancelled"].includes(status)) {
      return {
        action: "already_closed",
        message: `Your order ${orderNumber} is already ${status}.`,
        buttons: [],
      };
    }
    return {
      action: "reschedule_ack",
      message: `Thanks for letting us know! We have notified our dispatch team about your preferred delivery timing for order ${orderNumber}${trackingSuffix}.`,
      buttons: [],
    };
  }

  if (intent === "status") {
    if (status === "shipped") {
      return {
        action: "status_reply",
        message: `Your order ${orderNumber} has been dispatched${trackingSuffix}.`,
        buttons: [],
      };
    }
    return {
      action: "status_reply",
      message: `Current status of your order ${orderNumber}: ${status.toUpperCase() || "PENDING"}.${trackingSuffix}`,
      buttons: [],
    };
  }

  if (intent === "confirm") {
    if (status === "shipped") {
      return {
        action: "already_dispatched",
        message: `Your order ${orderNumber} is already dispatched${trackingSuffix}.`,
        buttons: [],
      };
    }
    if (status === "cancelled") {
      return {
        action: "already_cancelled",
        message: `Your order ${orderNumber} is already cancelled.`,
        buttons: [],
      };
    }
    return {
      action: "order_confirmed",
      message: `Thank you! Your order ${orderNumber} is confirmed for courier dispatch.`,
      buttons: [],
    };
  }

  // Safe fallback when automated intent validation cannot classify the customer's message.
  if (["shipped", "delivered"].includes(status)) {
    return {
      action: "fallback_dispatched",
      message: `Thanks for messaging about order ${orderNumber}. Your order is already ${status}${trackingSuffix}. Please wait for delivery or reply if you need team support.`,
      buttons: [],
    };
  }
  if (status === "cancelled") {
    return {
      action: "already_cancelled",
      message: `Your order ${orderNumber} is already cancelled. Feel free to place a new order anytime.`,
      buttons: [],
    };
  }
  return {
    action: "fallback_concern_prompt",
    message: confirmUrl
      ? `Do you have some concern with your order ${orderNumber}? Choose an option below:
1. Change Shipping Address
2. Cancel My Order
${confirmUrl}`
      : `Do you have some concern with your order ${orderNumber}? Choose Change Shipping Address or Cancel My Order.`,
    buttons: [
      { id: "address_change", title: "Change Shipping Address" },
      { id: "cancel", title: "Cancel My Order" },
    ],
  };
}
