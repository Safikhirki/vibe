import "./env.js";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const LOCAL_UPLOADS_DIR = path.join(__dirname, "..", "data", "uploads");
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

export function detectImageType(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpeg";
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return "png";
  }
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }
  // GIF: GIF87a / GIF89a
  const hdr6 = buf.subarray(0, 6).toString("ascii");
  if (hdr6 === "GIF87a" || hdr6 === "GIF89a") return "gif";
  return null;
}

function isS3Configured() {
  return Boolean(
    (process.env.S3_ENDPOINT || "").trim() &&
      (process.env.S3_BUCKET || "").trim() &&
      (process.env.S3_ACCESS_KEY_ID || "").trim() &&
      (process.env.S3_SECRET_ACCESS_KEY || "").trim()
  );
}

function isCloudinaryConfigured() {
  return Boolean(
    (process.env.CLOUDINARY_CLOUD_NAME || "").trim() &&
      (process.env.CLOUDINARY_API_KEY || "").trim() &&
      (process.env.CLOUDINARY_API_SECRET || "").trim()
  );
}

function hmacSha256(key, data, encoding) {
  return crypto.createHmac("sha256", key).update(data).digest(encoding);
}

async function uploadToS3Compatible(buffer, key, contentType) {
  const endpoint = process.env.S3_ENDPOINT.trim().replace(/\/+$/, "");
  const bucket = process.env.S3_BUCKET.trim();
  const region = (process.env.S3_REGION || "auto").trim();
  const accessKeyId = process.env.S3_ACCESS_KEY_ID.trim();
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY.trim();

  const targetUrl = new URL(`${endpoint}/${bucket}/${key}`);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = crypto.createHash("sha256").update(buffer).digest("hex");

  const canonicalHeaders =
    `content-type:${contentType}\n` +
    `host:${targetUrl.host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = "content-type;host;x-amz-content-sha256;x-amz-date";

  const canonicalRequest = [
    "PUT",
    targetUrl.pathname,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    crypto.createHash("sha256").update(canonicalRequest).digest("hex"),
  ].join("\n");

  const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, "s3");
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = hmacSha256(kSigning, stringToSign, "hex");

  const authHeader = `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const res = await fetch(targetUrl.toString(), {
    method: "PUT",
    headers: {
      "Content-Type": contentType,
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": amzDate,
      Authorization: authHeader,
    },
    body: buffer,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Object storage upload failed (${res.status}): ${errText.slice(0, 160)}`);
  }

  const publicBase = (process.env.S3_PUBLIC_BASE_URL || "").trim().replace(/\/+$/, "");
  const url = publicBase ? `${publicBase}/${key}` : targetUrl.toString();
  return { url, storage_key: key, provider: "s3" };
}

async function uploadToCloudinary(buffer, publicId) {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET.trim();
  const timestamp = Math.floor(Date.now() / 1000);

  const paramsToSign = `public_id=${publicId}&timestamp=${timestamp}${apiSecret}`;
  const signature = crypto.createHash("sha1").update(paramsToSign).digest("hex");

  const form = new FormData();
  form.append("file", new Blob([buffer], { type: "image/webp" }), `${publicId}.webp`);
  form.append("public_id", publicId);
  form.append("timestamp", String(timestamp));
  form.append("api_key", apiKey);
  form.append("signature", signature);

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
    { method: "POST", body: form }
  );
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Cloudinary upload failed (${res.status}): ${errText.slice(0, 160)}`);
  }
  const data = await res.json();
  return {
    url: data.secure_url,
    storage_key: data.public_id,
    provider: "cloudinary",
  };
}

export async function processAndUploadProductImage(rawBuffer) {
  if (!Buffer.isBuffer(rawBuffer) || rawBuffer.length === 0) {
    const err = new Error("No image file received.");
    err.status = 400;
    throw err;
  }
  if (rawBuffer.length > MAX_IMAGE_BYTES) {
    const err = new Error("Image file cannot exceed 5 MB.");
    err.status = 413;
    throw err;
  }

  const detected = detectImageType(rawBuffer);
  if (!detected) {
    const err = new Error("Invalid image content. Only JPEG, PNG, WebP, or GIF are allowed.");
    err.status = 400;
    throw err;
  }

  const processed = await sharp(rawBuffer)
    .rotate()
    .resize(1200, 1200, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });

  const id = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}`;
  const key = `products/${id}.webp`;

  if (isS3Configured()) {
    const uploaded = await uploadToS3Compatible(
      processed.data,
      key,
      "image/webp"
    );
    return {
      ...uploaded,
      width: processed.info.width,
      height: processed.info.height,
      bytes: processed.data.length,
    };
  }

  if (isCloudinaryConfigured()) {
    const uploaded = await uploadToCloudinary(processed.data, `vibe/${id}`);
    return {
      ...uploaded,
      width: processed.info.width,
      height: processed.info.height,
      bytes: processed.data.length,
    };
  }

  if (process.env.NODE_ENV === "production") {
    const err = new Error(
      "Object storage (S3/R2 or Cloudinary) is not configured in production."
    );
    err.status = 500;
    throw err;
  }

  fs.mkdirSync(LOCAL_UPLOADS_DIR, { recursive: true });
  const filename = `${id}.webp`;
  fs.writeFileSync(path.join(LOCAL_UPLOADS_DIR, filename), processed.data);
  return {
    url: `/uploads/${filename}`,
    storage_key: filename,
    provider: "local_dev",
    width: processed.info.width,
    height: processed.info.height,
    bytes: processed.data.length,
  };
}
