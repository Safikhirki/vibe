import crypto from "node:crypto";
import QRCode from "qrcode";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const TOTP_STEP_SECONDS = 30;
const TOTP_DIGITS = 6;

export function base32Encode(buffer) {
  let bits = 0;
  let value = 0;
  let output = "";

  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function base32Decode(input) {
  const cleaned = String(input || "")
    .toUpperCase()
    .replace(/=+$/g, "")
    .replace(/[\s-]/g, "");

  let bits = 0;
  let value = 0;
  const bytes = [];

  for (const ch of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) {
      throw new Error("Invalid Base32 character in TOTP secret.");
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  return Buffer.from(bytes);
}

export function generateTotpSecret(byteLength = 20) {
  return base32Encode(crypto.randomBytes(byteLength));
}

export function computeTotpAtCounter(base32Secret, counter) {
  const key = base32Decode(base32Secret);
  const counterBuf = Buffer.alloc(8);
  const bigCounter = BigInt(counter);
  counterBuf.writeBigUInt64BE(bigCounter, 0);

  const hmac = crypto.createHmac("sha1", key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  const otp = binary % 10 ** TOTP_DIGITS;
  return String(otp).padStart(TOTP_DIGITS, "0");
}

export function generateCurrentTotp(base32Secret, nowMs = Date.now()) {
  const counter = Math.floor(nowMs / 1000 / TOTP_STEP_SECONDS);
  return computeTotpAtCounter(base32Secret, counter);
}

export function verifyTotpCode(base32Secret, rawCode, { window = 1, nowMs = Date.now() } = {}) {
  const code = String(rawCode || "").trim().replace(/\s+/g, "");
  if (!/^\d{6}$/.test(code)) return false;

  const currentCounter = Math.floor(nowMs / 1000 / TOTP_STEP_SECONDS);
  const codeBuf = Buffer.from(code, "utf8");

  let matched = false;
  for (let offset = -window; offset <= window; offset++) {
    const candidate = computeTotpAtCounter(base32Secret, currentCounter + offset);
    const candBuf = Buffer.from(candidate, "utf8");
    if (candBuf.length === codeBuf.length && crypto.timingSafeEqual(candBuf, codeBuf)) {
      matched = true;
    }
  }
  return matched;
}

function deriveEncryptionKey(masterSecret) {
  return Buffer.from(
    crypto.hkdfSync(
      "sha256",
      Buffer.from(String(masterSecret), "utf8"),
      Buffer.from("vibe-pk-totp-salt-v1", "utf8"),
      Buffer.from("vibe-pk-totp-aes-256-gcm", "utf8"),
      32
    )
  );
}

export function encryptTotpSecret(plainBase32Secret, masterSecret) {
  const key = deriveEncryptionKey(masterSecret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plainBase32Secret, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptTotpSecret(storedPayload, masterSecret) {
  if (!storedPayload || typeof storedPayload !== "string") return null;
  const parts = storedPayload.split(".");
  if (parts.length !== 3) return null;
  const [ivB64, tagB64, dataB64] = parts;
  const key = deriveEncryptionKey(masterSecret);
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(ivB64, "base64url")
  );
  decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64url")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function buildOtpAuthUri({ secret, email, issuer = "VIBE.pk" }) {
  const safeIssuer = encodeURIComponent(issuer);
  const safeLabel = encodeURIComponent(`${issuer}:${email}`);
  return `otpauth://totp/${safeLabel}?secret=${encodeURIComponent(secret)}&issuer=${safeIssuer}&algorithm=SHA1&digits=6&period=30`;
}

export async function generateTotpQrDataUrl(otpauthUri) {
  return QRCode.toDataURL(otpauthUri, {
    errorCorrectionLevel: "M",
    margin: 2,
    width: 220,
  });
}

function hashBackupCode(raw) {
  const normalized = String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  return crypto.createHash("sha256").update(`vibe-backup:${normalized}`).digest("hex");
}

export function generateBackupCodes(count = 8) {
  const plainCodes = [];
  const hashedCodes = [];
  for (let i = 0; i < count; i++) {
    const partA = crypto.randomBytes(2).toString("hex").toUpperCase();
    const partB = crypto.randomBytes(2).toString("hex").toUpperCase();
    const formatted = `${partA}-${partB}`;
    plainCodes.push(formatted);
    hashedCodes.push(hashBackupCode(formatted));
  }
  return { plainCodes, hashedCodes };
}

export function consumeBackupCode(inputCode, storedHashes = []) {
  if (!Array.isArray(storedHashes) || storedHashes.length === 0) {
    return { matched: false, remainingHashes: [] };
  }
  const candidateHash = hashBackupCode(inputCode);
  const candidateBuf = Buffer.from(candidateHash, "hex");

  let matchedIndex = -1;
  for (let i = 0; i < storedHashes.length; i++) {
    const h = storedHashes[i];
    if (typeof h !== "string" || h.length !== 64) continue;
    const hBuf = Buffer.from(h, "hex");
    if (hBuf.length === candidateBuf.length && crypto.timingSafeEqual(hBuf, candidateBuf)) {
      matchedIndex = i;
    }
  }

  if (matchedIndex === -1) {
    return { matched: false, remainingHashes: storedHashes };
  }

  const remainingHashes = storedHashes.filter((_, idx) => idx !== matchedIndex);
  return { matched: true, remainingHashes };
}
