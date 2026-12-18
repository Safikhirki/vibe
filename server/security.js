import crypto from "node:crypto";
import * as Sentry from "@sentry/node";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";

export class AppError extends Error {
  constructor(status, publicMessage) {
    super(publicMessage);
    this.name = "AppError";
    this.status = status;
    this.publicMessage = publicMessage;
  }
}

export function requestIdMiddleware(req, res, next) {
  const incoming = req.headers["x-request-id"];
  const safeIncoming =
    typeof incoming === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(incoming)
      ? incoming
      : null;
  const requestId = safeIncoming || crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader("X-Request-Id", requestId);
  next();
}

export function redactSensitivePath(rawPath) {
  const str = String(rawPath || "");
  if (!str) return "";
  return str
    .replace(
      /(\/(?:api\/confirmations|confirm-order|api\/auth\/verify-email|api\/auth\/reset-password)\/)([^/?#]+)/gi,
      "$1[REDACTED]"
    )
    .replace(
      /([?&](?:token|secret|key|password|code|hub\.verify_token)=)([^&#]*)/gi,
      "$1[REDACTED]"
    );
}

export function logServerError(req, context, err) {
  const entry = {
    level: "error",
    timestamp: new Date().toISOString(),
    requestId: req?.requestId || "unknown",
    context,
    method: req?.method,
    path: redactSensitivePath(req?.originalUrl),
    errorName: err?.name || "Error",
    errorCode: err?.code || undefined,
    message: err?.message || String(err),
    stack: err?.stack,
  };
  console.error(JSON.stringify(entry));
  if (process.env.SENTRY_DSN) {
    Sentry.captureException(err, {
      tags: { context, requestId: req?.requestId || "unknown" },
    });
  }
}

// ================= HELMET + CONTENT SECURITY POLICY =================
export function createHelmetMiddleware() {
  const isProd = process.env.NODE_ENV === "production";
  const baseUrl = (
    process.env.APP_BASE_URL ||
    process.env.PUBLIC_URL ||
    process.env.APP_URL ||
    ""
  ).trim().toLowerCase();
  const useHttpsSecurity = isProd && baseUrl.startsWith("https://");

  return helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
        imgSrc: ["'self'", "data:", "https:"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        frameAncestors: ["'none'"],
        formAction: ["'self'"],
        upgradeInsecureRequests: useHttpsSecurity ? [] : null,
      },
    },
    hsts: useHttpsSecurity ? undefined : false,
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
  });
}

// ================= STRICT CORS ALLOW-LIST =================
function normalizeOrigin(origin) {
  return String(origin || "").trim().replace(/\/+$/, "").toLowerCase();
}

export function getAllowedCorsOrigins() {
  const raw = (process.env.CORS_ORIGINS || "").trim();
  if (raw) {
    return new Set(
      raw
        .split(",")
        .map(normalizeOrigin)
        .filter(Boolean)
    );
  }
  if (process.env.NODE_ENV === "production") {
    return new Set();
  }
  return new Set([
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
    "http://localhost:3001",
    "http://127.0.0.1:3001",
  ]);
}

export function corsMiddleware(req, res, next) {
  const allowedOrigins = getAllowedCorsOrigins();
  const originHeader = req.headers.origin;
  res.append("Vary", "Origin");

  if (!originHeader) {
    return next();
  }

  const normalized = normalizeOrigin(originHeader);
  if (!allowedOrigins.has(normalized)) {
    return res.status(403).json({
      error: "Origin not allowed by CORS policy.",
      requestId: req.requestId,
    });
  }

  res.setHeader("Access-Control-Allow-Origin", originHeader);
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET, POST, PUT, PATCH, DELETE, OPTIONS"
  );
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, X-CSRF-Token, X-Request-Id, Idempotency-Key"
  );
  res.setHeader(
    "Access-Control-Expose-Headers",
    "X-Request-Id, RateLimit-Limit, RateLimit-Remaining, RateLimit-Reset, Retry-After"
  );
  res.setHeader("Access-Control-Max-Age", "600");

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  next();
}

// ================= RATE LIMITING =================
const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

function makeIpLimiter({ windowMs = FIFTEEN_MINUTES_MS, max, message }) {
  return rateLimit({
    windowMs,
    limit: max,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    handler: (req, res) => {
      res.status(429).json({
        error: message,
        requestId: req.requestId,
      });
    },
  });
}

function extractBodyEmail(req) {
  const raw = req.body && typeof req.body.email === "string" ? req.body.email : "";
  const clean = raw.trim().toLowerCase();
  return clean && clean.includes("@") ? clean.slice(0, 254) : "";
}

function makeEmailLimiter({ windowMs = FIFTEEN_MINUTES_MS, max, message }) {
  return rateLimit({
    windowMs,
    limit: max,
    standardHeaders: false,
    legacyHeaders: false,
    skip: (req) => !extractBodyEmail(req),
    keyGenerator: (req) => `email:${extractBodyEmail(req)}`,
    handler: (req, res) => {
      res.status(429).json({
        error: message,
        requestId: req.requestId,
      });
    },
  });
}

export const apiBaselineLimiter = makeIpLimiter({
  max: Number(process.env.RATE_LIMIT_API_MAX || 300),
  message: "Too many requests from this IP. Please slow down and try again shortly.",
});

export const loginIpLimiter = makeIpLimiter({
  max: Number(process.env.RATE_LIMIT_LOGIN_MAX || 10),
  message: "Too many sign-in attempts from this IP. Please wait 15 minutes before trying again.",
});

export const registerIpLimiter = makeIpLimiter({
  max: Number(process.env.RATE_LIMIT_REGISTER_MAX || 5),
  message: "Too many account registration attempts. Please try again later.",
});

export const registerEmailLimiter = makeEmailLimiter({
  max: 3,
  message: "Too many registration attempts for this email address. Please try again later.",
});

export const orderIpLimiter = makeIpLimiter({
  max: Number(process.env.RATE_LIMIT_ORDER_MAX || 10),
  message: "Too many order attempts from this IP. Please wait before placing another order.",
});

export const orderEmailLimiter = makeEmailLimiter({
  max: 5,
  message: "Too many recent orders placed with this email address. Please wait before trying again.",
});

export const reviewIpLimiter = makeIpLimiter({
  max: Number(process.env.RATE_LIMIT_REVIEW_MAX || 5),
  message: "Too many review submissions. Please wait before posting another review.",
});

export const newsletterIpLimiter = makeIpLimiter({
  max: Number(process.env.RATE_LIMIT_NEWSLETTER_MAX || 5),
  message: "Too many newsletter signup attempts. Please try again later.",
});

export const newsletterEmailLimiter = makeEmailLimiter({
  max: 3,
  message: "This email was submitted recently. Please wait before trying again.",
});

export const trackIpLimiter = makeIpLimiter({
  max: Number(process.env.RATE_LIMIT_TRACK_MAX || 15),
  message: "Too many order tracking lookups. Please wait a few minutes and try again.",
});

export const promoValidateIpLimiter = makeIpLimiter({
  max: Number(process.env.RATE_LIMIT_PROMO_MAX || 20),
  message: "Too many promo code validation attempts. Please wait a few minutes.",
});

export const passwordResetIpLimiter = makeIpLimiter({
  max: Number(process.env.RATE_LIMIT_PASSWORD_RESET_MAX || 5),
  message: "Too many password reset requests from this IP. Please wait 15 minutes.",
});

export const passwordResetEmailLimiter = makeEmailLimiter({
  max: 3,
  message: "Too many password reset requests for this email. Please check your inbox or wait 15 minutes.",
});

export const verifyEmailIpLimiter = makeIpLimiter({
  max: Number(process.env.RATE_LIMIT_VERIFY_EMAIL_MAX || 10),
  message: "Too many email verification attempts. Please wait a few minutes.",
});

export const twoFactorIpLimiter = makeIpLimiter({
  max: Number(process.env.RATE_LIMIT_2FA_MAX || 10),
  message: "Too many two-factor authentication attempts. Please wait 15 minutes.",
});

// ================= FAILED LOGIN TEMPORARY LOCKOUT =================
const LOCKOUT_WINDOW_MS = Number(process.env.LOGIN_LOCKOUT_MINUTES || 15) * 60 * 1000;
const MAX_FAILED_PER_IP_EMAIL = Number(process.env.LOGIN_MAX_ATTEMPTS || 5);
const MAX_FAILED_PER_EMAIL = Math.max(MAX_FAILED_PER_IP_EMAIL, 8);
const MAX_LOCKOUT_BUCKETS = 10_000;

const failedLoginBuckets = new Map();

function pruneFailedLoginBuckets(now = Date.now()) {
  for (const [key, entry] of failedLoginBuckets.entries()) {
    const expiredWindow = now - entry.firstFailedAt > LOCKOUT_WINDOW_MS;
    const expiredLock = !entry.lockedUntil || now >= entry.lockedUntil;
    if (expiredWindow && expiredLock) {
      failedLoginBuckets.delete(key);
    }
  }
  if (failedLoginBuckets.size > MAX_LOCKOUT_BUCKETS) {
    const firstKey = failedLoginBuckets.keys().next().value;
    if (firstKey) failedLoginBuckets.delete(firstKey);
  }
}

function getBucketRemainingLockMs(key, now) {
  const entry = failedLoginBuckets.get(key);
  if (!entry) return 0;
  if (entry.lockedUntil && entry.lockedUntil > now) {
    return entry.lockedUntil - now;
  }
  if (now - entry.firstFailedAt > LOCKOUT_WINDOW_MS) {
    failedLoginBuckets.delete(key);
  }
  return 0;
}

function incrementFailedBucket(key, threshold, now) {
  let entry = failedLoginBuckets.get(key);
  if (!entry || now - entry.firstFailedAt > LOCKOUT_WINDOW_MS) {
    entry = { count: 0, firstFailedAt: now, lockedUntil: 0 };
  }
  entry.count += 1;
  if (entry.count >= threshold) {
    entry.lockedUntil = now + LOCKOUT_WINDOW_MS;
  }
  failedLoginBuckets.set(key, entry);
  return entry.lockedUntil > now ? entry.lockedUntil - now : 0;
}

export function getLoginLockoutRemainingMs(ip, email) {
  const now = Date.now();
  const normEmail = String(email || "").trim().toLowerCase();
  const ipEmailKey = `ip_email:${ip || "unknown"}:${normEmail}`;
  const emailKey = `email:${normEmail}`;
  return Math.max(
    getBucketRemainingLockMs(ipEmailKey, now),
    getBucketRemainingLockMs(emailKey, now)
  );
}

export function recordFailedLoginAttempt(ip, email) {
  const now = Date.now();
  pruneFailedLoginBuckets(now);
  const normEmail = String(email || "").trim().toLowerCase();
  const ipEmailKey = `ip_email:${ip || "unknown"}:${normEmail}`;
  const emailKey = `email:${normEmail}`;
  const lock1 = incrementFailedBucket(ipEmailKey, MAX_FAILED_PER_IP_EMAIL, now);
  const lock2 = incrementFailedBucket(emailKey, MAX_FAILED_PER_EMAIL, now);
  return Math.max(lock1, lock2);
}

export function clearFailedLoginAttempts(ip, email) {
  const normEmail = String(email || "").trim().toLowerCase();
  failedLoginBuckets.delete(`ip_email:${ip || "unknown"}:${normEmail}`);
  failedLoginBuckets.delete(`email:${normEmail}`);
}

// ================= PHONE NORMALIZATION FOR ORDER TRACKING =================
export function normalizePhone(raw) {
  if (!raw || typeof raw !== "string") return "";
  let cleaned = raw.replace(/[^\d+]/g, "");
  if (cleaned.startsWith("+92")) {
    cleaned = "92" + cleaned.slice(3);
  } else if (cleaned.startsWith("0092")) {
    cleaned = "92" + cleaned.slice(4);
  } else if (cleaned.startsWith("0") && cleaned.length === 11) {
    cleaned = "92" + cleaned.slice(1);
  } else if (cleaned.startsWith("+")) {
    cleaned = cleaned.slice(1);
  }
  return cleaned.length >= 7 ? cleaned : "";
}

// ================= SAFE ERROR HANDLER =================
export function sendRouteError(req, res, context, err, fallbackMessage = "An unexpected server error occurred.") {
  if (err instanceof AppError) {
    return res.status(err.status).json({
      error: err.publicMessage,
      requestId: req.requestId,
    });
  }

  logServerError(req, context, err);
  return res.status(500).json({
    error: fallbackMessage,
    requestId: req.requestId,
  });
}

export function globalErrorHandler(err, req, res, _next) {
  if (res.headersSent) return;

  if (err?.type === "entity.too.large" || err?.status === 413) {
    return res.status(413).json({
      error: "Request payload exceeds the 100kb limit.",
      requestId: req.requestId,
    });
  }

  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({
      error: "Malformed JSON in request body.",
      requestId: req.requestId,
    });
  }

  if (err instanceof AppError) {
    return res.status(err.status).json({
      error: err.publicMessage,
      requestId: req.requestId,
    });
  }

  logServerError(req, "unhandled_error", err);
  return res.status(500).json({
    error: "An unexpected server error occurred.",
    requestId: req.requestId,
  });
}

export const wishlistWriteLimiter = makeIpLimiter({
  max: Number(process.env.RATE_LIMIT_WISHLIST_MAX || 120),
  message: "Too many wishlist updates. Please slow down.",
});
