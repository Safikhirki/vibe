import "./env.js";
import crypto from "node:crypto";

export const ACCESS_COOKIE_NAME = "vibe_access";
export const REFRESH_COOKIE_NAME = "vibe_refresh";
export const CSRF_COOKIE_NAME = "vibe_csrf";

export const ACCESS_TOKEN_TTL_MS = 15 * 60 * 1000; // 15 minutes
export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
export const CHALLENGE_2FA_TTL_MS = 5 * 60 * 1000; // 5 minutes
export const SETUP_2FA_TTL_MS = 10 * 60 * 1000; // 10 minutes

const MIN_JWT_SECRET_LENGTH = 32;

const PLACEHOLDER_SECRETS = new Set([
  "replace-with-a-strong-random-secret",
  "replace-with-a-strong-random-secret-at-least-32-chars",
  "replace-with-at-least-32-random-characters",
  "vibe-pk-dev-secret-change-in-production-2026",
  "changeme",
  "secret",
  "default",
]);

function resolveJwtSecret() {
  const isProd = process.env.NODE_ENV === "production";
  const raw = (process.env.VIBE_JWT_SECRET || "").trim();

  if (isProd) {
    if (
      !raw ||
      raw.length < MIN_JWT_SECRET_LENGTH ||
      PLACEHOLDER_SECRETS.has(raw.toLowerCase())
    ) {
      throw new Error(
        `[auth] FATAL: VIBE_JWT_SECRET must be set to a strong random secret of at least ${MIN_JWT_SECRET_LENGTH} characters in production.`
      );
    }
    return raw;
  }

  if (raw) {
    if (
      raw.length < MIN_JWT_SECRET_LENGTH ||
      PLACEHOLDER_SECRETS.has(raw.toLowerCase())
    ) {
      throw new Error(
        `[auth] VIBE_JWT_SECRET must be at least ${MIN_JWT_SECRET_LENGTH} characters and must not use a placeholder value.`
      );
    }
    return raw;
  }

  const ephemeral = crypto.randomBytes(32).toString("hex");
  console.warn(
    "[auth] VIBE_JWT_SECRET not set; using an ephemeral random secret for this development session."
  );
  return ephemeral;
}

const JWT_SECRET = resolveJwtSecret();

export function getMasterKeyMaterial() {
  return JWT_SECRET;
}

const COMMON_PASSWORDS = new Set([
  "1234567890",
  "12345678901",
  "123456789012",
  "0123456789",
  "0987654321",
  "9876543210",
  "1111111111",
  "0000000000",
  "1234512345",
  "1231231231",
  "abcdefghij",
  "abcdefghijk",
  "abc1234567",
  "abcd123456",
  "qwertyuiop",
  "qwerty1234",
  "qwerty12345",
  "qwertyuiop1",
  "1q2w3e4r5t",
  "asdfghjkl1",
  "zxcvbnm123",
  "password12",
  "password123",
  "password1234",
  "password123!",
  "password1234!",
  "passwords1",
  "p@ssw0rd12",
  "p@ssw0rd123",
  "passw0rd12",
  "passw0rd123",
  "iloveyou12",
  "iloveyou123",
  "admin12345",
  "admin123456",
  "admin12345!",
  "administrator",
  "welcome123",
  "welcome1234",
  "welcome123!",
  "letmein123",
  "letmein1234",
  "monkey1234",
  "dragon1234",
  "sunshine12",
  "princess12",
  "football12",
  "baseball12",
  "superman12",
  "master1234",
  "shadow1234",
  "trustno123",
  "whatever12",
  "changeme12",
  "changeme123",
  "pakistan12",
  "pakistan123",
  "pakistan786",
  "pakistan1947",
  "karachi123",
  "karachi1234",
  "lahore1234",
  "islamabad1",
  "islamabad123",
  "vibe123456",
  "vibepk1234",
  "vibeadmin123",
  "vibeadmin123!",
  "vibeuser123",
  "vibeuser123!",
]);

const WEAK_STEMS = new Set([
  "password",
  "p@ssw0rd",
  "passw0rd",
  "qwerty",
  "qwertyuiop",
  "asdfgh",
  "admin",
  "administrator",
  "welcome",
  "letmein",
  "iloveyou",
  "changeme",
  "pakistan",
  "karachi",
  "lahore",
  "islamabad",
  "vibe",
  "vibepk",
  "vibeadmin",
  "vibeuser",
]);

export function validatePasswordStrength(password, email = "") {
  if (typeof password !== "string") {
    return { ok: false, error: "Password is required." };
  }
  if (password.length < 10) {
    return { ok: false, error: "Password must be at least 10 characters long." };
  }
  if (password.length > 128) {
    return { ok: false, error: "Password cannot exceed 128 characters." };
  }
  if (password.trim().length < 10) {
    return {
      ok: false,
      error: "Password must be at least 10 non-whitespace characters.",
    };
  }

  const lower = password.toLowerCase();
  if (COMMON_PASSWORDS.has(lower)) {
    return {
      ok: false,
      error: "This password is too common. Please choose a stronger password.",
    };
  }

  if (/^(.)\1+$/.test(lower)) {
    return {
      ok: false,
      error: "Password is too weak. Avoid repeating a single character.",
    };
  }

  const stem = lower.replace(/[\d!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?`~]+$/g, "");
  if (WEAK_STEMS.has(stem)) {
    return {
      ok: false,
      error: "This password is too predictable. Please use a less common phrase.",
    };
  }

  if (email && typeof email === "string") {
    const cleanEmail = email.trim().toLowerCase();
    const localPart = cleanEmail.split("@")[0] || "";
    if (lower === cleanEmail) {
      return {
        ok: false,
        error: "Password cannot be the same as your email address.",
      };
    }
    if (localPart.length >= 4 && stem === localPart) {
      return {
        ok: false,
        error: "Password cannot simply be your email username with numbers or symbols.",
      };
    }
  }

  return { ok: true };
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  if (!stored || !stored.includes(":")) return false;
  const [salt, keyHex] = stored.split(":");
  const keyBuf = Buffer.from(keyHex, "hex");
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

export function sha256Hex(value) {
  return crypto.createHash("sha256").update(String(value), "utf8").digest("hex");
}

export function generateOpaqueToken(byteLength = 32) {
  return crypto.randomBytes(byteLength).toString("base64url");
}

function base64UrlEncode(str) {
  return Buffer.from(str, "utf8").toString("base64url");
}

function base64UrlDecode(str) {
  return Buffer.from(str, "base64url").toString("utf8");
}

function signSignedPayload(payload) {
  const headerB64 = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payloadB64 = base64UrlEncode(JSON.stringify(payload));
  const data = `${headerB64}.${payloadB64}`;
  const sig = crypto.createHmac("sha256", JWT_SECRET).update(data).digest("base64url");
  return `${data}.${sig}`;
}

export function verifySignedPayload(token, expectedPurpose = "access") {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sig] = parts;
  const data = `${headerB64}.${payloadB64}`;
  const expectedSig = crypto
    .createHmac("sha256", JWT_SECRET)
    .update(data)
    .digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(base64UrlDecode(payloadB64));
    if (!payload.exp || Date.now() > payload.exp) return null;
    if (expectedPurpose && payload.purpose !== expectedPurpose) return null;
    return payload;
  } catch {
    return null;
  }
}

export function signAccessToken(user, sessionId) {
  return signSignedPayload({
    purpose: "access",
    sub: user.id,
    sid: sessionId,
    email: user.email,
    role: user.role,
    name: user.name,
    exp: Date.now() + ACCESS_TOKEN_TTL_MS,
  });
}

export function signTwoFactorChallengeToken(userId, purpose = "2fa_login") {
  const ttl = purpose === "2fa_setup_bootstrap" ? SETUP_2FA_TTL_MS : CHALLENGE_2FA_TTL_MS;
  return signSignedPayload({
    purpose,
    sub: userId,
    nonce: crypto.randomBytes(8).toString("hex"),
    exp: Date.now() + ttl,
  });
}

// ================= COOKIE PARSING & COOKIE SETTERS =================
export function parseCookies(cookieHeader = "") {
  const out = {};
  if (!cookieHeader || typeof cookieHeader !== "string") return out;
  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const eq = pair.indexOf("=");
    if (eq === -1) continue;
    const key = pair.slice(0, eq).trim();
    const rawVal = pair.slice(eq + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(rawVal);
    } catch {
      out[key] = rawVal;
    }
  }
  return out;
}

export function shouldUseSecureCookies() {
  if (process.env.COOKIE_SECURE === "true") return true;
  if (process.env.COOKIE_SECURE === "false") return false;
  return process.env.NODE_ENV === "production";
}

export function setAuthSessionCookies(res, { accessToken, refreshToken }) {
  const secure = shouldUseSecureCookies();
  res.cookie(ACCESS_COOKIE_NAME, accessToken, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: ACCESS_TOKEN_TTL_MS,
  });
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/api/auth",
    maxAge: REFRESH_TOKEN_TTL_MS,
  });
}

export function clearAuthSessionCookies(res) {
  const secure = shouldUseSecureCookies();
  res.clearCookie(ACCESS_COOKIE_NAME, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
  });
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/api/auth",
  });
}

export function ensureCsrfCookie(req, res) {
  const secure = shouldUseSecureCookies();
  let token = req.cookies?.[CSRF_COOKIE_NAME];
  if (!token || typeof token !== "string" || !/^[a-f0-9]{64}$/i.test(token)) {
    token = crypto.randomBytes(32).toString("hex");
    res.cookie(CSRF_COOKIE_NAME, token, {
      httpOnly: false,
      secure,
      sameSite: "lax",
      path: "/",
      maxAge: REFRESH_TOKEN_TTL_MS,
    });
  }
  req.csrfToken = token;
  return token;
}

// Double-Submit Cookie CSRF protection middleware
export function csrfMiddleware(req, res, next) {
  req.cookies = parseCookies(req.headers.cookie);

  // Server-to-server payment gateway webhooks authenticate via HMAC signature, not browser CSRF cookies
  if (req.path.startsWith("/payments/webhook/")) {
    return next();
  }

  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    ensureCsrfCookie(req, res);
    return next();
  }

  const cookieToken = req.cookies[CSRF_COOKIE_NAME] || "";
  const headerToken = String(req.headers["x-csrf-token"] || "").trim();

  if (
    !/^[a-f0-9]{64}$/i.test(cookieToken) ||
    !/^[a-f0-9]{64}$/i.test(headerToken)
  ) {
    return res.status(403).json({
      error: "Invalid or missing CSRF token.",
      code: "CSRF_INVALID",
    });
  }

  const bufA = Buffer.from(cookieToken, "utf8");
  const bufB = Buffer.from(headerToken, "utf8");
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return res.status(403).json({
      error: "Invalid or missing CSRF token.",
      code: "CSRF_INVALID",
    });
  }

  req.csrfToken = cookieToken;
  next();
}

// ================= SESSION + USER DB VERIFICATION =================
let sessionUserLookupFn = null;

export function configureSessionUserLookup(fn) {
  sessionUserLookupFn = fn;
}

export function attachUser(req, _res, next) {
  if (!req.cookies) {
    req.cookies = parseCookies(req.headers.cookie);
  }
  const token = req.cookies[ACCESS_COOKIE_NAME] || null;
  if (token) {
    const payload = verifySignedPayload(token, "access");
    if (payload?.sub && payload?.sid) {
      req.tokenPayload = payload;
      req.user = {
        id: payload.sub,
        email: payload.email,
        role: payload.role,
        name: payload.name,
      };
    }
  }
  next();
}

// Re-checks user existence, current role, and active unrevoked auth_sessions row in PostgreSQL
export async function resolveAuthenticatedUser(req) {
  if (!req.tokenPayload?.sub || !req.tokenPayload?.sid) {
    req.user = null;
    return null;
  }
  if (req._verifiedDbUser !== undefined) {
    req.user = req._verifiedDbUser;
    return req._verifiedDbUser;
  }
  if (typeof sessionUserLookupFn !== "function") {
    throw new Error("[auth] Session user lookup function has not been configured.");
  }
  const freshUser = await sessionUserLookupFn(
    req.tokenPayload.sub,
    req.tokenPayload.sid
  );
  req._verifiedDbUser = freshUser || null;
  req.user = req._verifiedDbUser;
  return req._verifiedDbUser;
}

export async function requireAuth(req, res, next) {
  try {
    if (!req.tokenPayload?.sub || !req.tokenPayload?.sid) {
      return res.status(401).json({ error: "Authentication required. Please sign in." });
    }
    const freshUser = await resolveAuthenticatedUser(req);
    if (!freshUser) {
      return res.status(401).json({ error: "Authentication required. Please sign in." });
    }
    next();
  } catch (err) {
    next(err);
  }
}

export async function requireAdmin(req, res, next) {
  try {
    if (!req.tokenPayload?.sub || !req.tokenPayload?.sid) {
      return res.status(401).json({ error: "Authentication required." });
    }
    const freshUser = await resolveAuthenticatedUser(req);
    if (!freshUser) {
      return res.status(401).json({ error: "Authentication required." });
    }
    if (freshUser.role !== "admin") {
      return res.status(403).json({ error: "Admin access required." });
    }
    if (process.env.NODE_ENV === "production" && !freshUser.totp_enabled) {
      return res.status(403).json({
        error:
          "Two-factor authentication (2FA) is required for administrator accounts in production.",
        code: "ADMIN_2FA_REQUIRED",
      });
    }
    next();
  } catch (err) {
    next(err);
  }
}
