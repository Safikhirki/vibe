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
      { key: "access_token", label: "Permanent Access Token", secret: true },
      { key: "webhook_verify_token", label: "Webhook Verify Token", secret: true },
    ],
  },
];

export const INTEGRATION_MAP = new Map(
  INTEGRATION_CATALOG.map((item) => [item.provider_key, item])
);

function getEncryptionKey() {
  const raw =
    process.env.INTEGRATIONS_ENCRYPTION_KEY ||
    process.env.JWT_SECRET ||
    "vibe-it-dev-local-integrations-key";
  return crypto.createHash("sha256").update(String(raw)).digest();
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
    configured:
      spec.fields.every((f) => (f.secret ? Boolean(secrets[f.key]) : Boolean(configJson[f.key]))) ||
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
export async function sendWhatsAppOrderConfirmation(pool, { order, confirmUrl, address }) {
  const loaded = await loadIntegrationConfig(pool, "meta_whatsapp");
  const messagePreview = [
    `Hi ${order.customer_name || "Customer"},`,
    `Your Vibe It order ${order.order_number} (Rs. ${Number(order.total || 0).toLocaleString("en-US")}) is ready for dispatch.`,
    `Delivery address: ${address || order.city || "Pakistan"}`,
    `Please confirm or cancel dispatch:`,
    confirmUrl,
  ].join("\n");

  const canSendLive =
    loaded &&
    loaded.enabled &&
    loaded.mode === "live" &&
    loaded.config.phone_number_id &&
    loaded.secrets.access_token &&
    order.phone;

  if (!canSendLive) {
    return {
      mode: "simulation",
      sent: true,
      messagePreview,
    };
  }

  const normalizedPhone = String(order.phone || "").replace(/[^\d]/g, "");
  const to = normalizedPhone.startsWith("0") ? `92${normalizedPhone.slice(1)}` : normalizedPhone;
  const endpoint = ["https:", "", "graph.facebook.com", "v20.0", encodeURIComponent(loaded.config.phone_number_id), "messages"].join("/");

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
      text: { body: messagePreview, preview_url: true },
    }),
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
