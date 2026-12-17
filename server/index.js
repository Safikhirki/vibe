import "./env.js";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import {
  pool,
  initDatabase,
  queryProducts,
  getProductById,
  listProductsForAdmin,
  evaluatePromo,
  redeemPromo,
  formatPromoRow,
  invalidateCatalogCache,
  formatProductRow,
  formatUserRow,
  formatOrderRow,
  formatTrackedOrderRow,
  createUserSession,
  rotateRefreshSession,
  revokeSessionFamily,
  revokeAllUserSessions,
  issueOneTimeAuthToken,
} from "./db.js";
import {
  REFRESH_COOKIE_NAME,
  getMasterKeyMaterial,
  validatePasswordStrength,
  hashPassword,
  verifyPassword,
  sha256Hex,
  signAccessToken,
  signTwoFactorChallengeToken,
  verifySignedPayload,
  setAuthSessionCookies,
  clearAuthSessionCookies,
  csrfMiddleware,
  attachUser,
  resolveAuthenticatedUser,
  requireAuth,
  requireAdmin,
} from "./auth.js";
import {
  generateTotpSecret,
  verifyTotpCode,
  encryptTotpSecret,
  decryptTotpSecret,
  buildOtpAuthUri,
  generateTotpQrDataUrl,
  generateBackupCodes,
  consumeBackupCode,
} from "./totp.js";
import {
  sendVerificationEmail,
  sendPasswordResetEmail,
} from "./mailer.js";
import {
  recordAuditLog,
  listAuditLogs,
} from "./audit.js";
import {
  AppError,
  requestIdMiddleware,
  logServerError,
  createHelmetMiddleware,
  corsMiddleware,
  apiBaselineLimiter,
  loginIpLimiter,
  registerIpLimiter,
  registerEmailLimiter,
  orderIpLimiter,
  orderEmailLimiter,
  reviewIpLimiter,
  newsletterIpLimiter,
  newsletterEmailLimiter,
  trackIpLimiter,
  wishlistWriteLimiter,
  promoValidateIpLimiter,
  passwordResetIpLimiter,
  passwordResetEmailLimiter,
  verifyEmailIpLimiter,
  twoFactorIpLimiter,
  getLoginLockoutRemainingMs,
  recordFailedLoginAttempt,
  clearFailedLoginAttempts,
  normalizePhone,
  sendRouteError,
  globalErrorHandler,
} from "./security.js";
import {
  validate,
  emptyQuerySchema,
  emptyBodySchema,
  idParamSchema,
  wishlistProductParamSchema,
  wishlistMergeBodySchema,
  adminReviewsQuerySchema,
  moderateReviewBodySchema,
  idempotencyKeySchema,
  registerBodySchema,
  loginBodySchema,
  updateProfileBodySchema,
  verifyEmailBodySchema,
  forgotPasswordBodySchema,
  resetPasswordBodySchema,
  twoFactorLoginVerifyBodySchema,
  twoFactorBootstrapInitBodySchema,
  twoFactorBootstrapConfirmBodySchema,
  twoFactorEnableBodySchema,
  twoFactorDisableBodySchema,
  productsQuerySchema,
  createReviewBodySchema,
  validatePromoBodySchema,
  newsletterBodySchema,
  createOrderBodySchema,
  trackOrderParamsSchema,
  trackOrderQuerySchema,
  createProductBodySchema,
  updateProductBodySchema,
  updateStockBodySchema,
  adminOrdersQuerySchema,
  updateOrderBodySchema,
  createPromoBodySchema,
  updatePromoBodySchema,
  adminAuditLogsQuerySchema,
} from "./validation.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, "..", "dist");
const PORT = Number(process.env.PORT || 3001);

const EMAIL_VERIFY_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000; // 30 minutes

// Precomputed dummy scrypt hash to equalize login timing when email does not exist
const DUMMY_PASSWORD_HASH = hashPassword("DummyTimingEqualizer_2026!#");

const app = express();
app.disable("x-powered-by");

if (process.env.TRUST_PROXY) {
  const hops = Number(process.env.TRUST_PROXY);
  app.set("trust proxy", Number.isInteger(hops) && hops > 0 ? hops : 1);
}

app.use(requestIdMiddleware);
app.use(createHelmetMiddleware());
app.use("/api", corsMiddleware);
app.use("/api", apiBaselineLimiter);
app.use(express.json({ limit: "100kb" }));
app.use("/api", csrfMiddleware);
app.use(attachUser);

async function establishBrowserSession(req, res, user, clientOrPool = pool) {
  const { sessionId, refreshToken } = await createUserSession(clientOrPool, {
    userId: user.id,
    ip: req.ip,
    userAgent: req.headers["user-agent"] || "",
  });
  const accessToken = signAccessToken(user, sessionId);
  setAuthSessionCookies(res, { accessToken, refreshToken });
}

// Reusable single-query hydrated order SELECT (eliminates N+1 order_items & payments reads)
const HYDRATED_ORDERS_BASE_SQL = `
  SELECT
    o.*,
    pay.method AS payment_method,
    pay.status AS payment_status,
    pay.transaction_ref,
    COALESCE(
      json_agg(
        json_build_object(
          'id', oi.id,
          'product_id', oi.product_id,
          'quantity', oi.quantity,
          'unit_price', oi.unit_price,
          'line_total', oi.line_total,
          'product_snapshot', oi.product_snapshot
        ) ORDER BY oi.id
      ) FILTER (WHERE oi.id IS NOT NULL),
      '[]'::json
    ) AS items
  FROM orders o
  LEFT JOIN payments pay ON pay.order_id = o.id
  LEFT JOIN order_items oi ON oi.order_id = o.id
`;

async function resolveCategoryId(clientOrPool, categoryName) {
  const cleanName = String(categoryName || "Home Decor").trim();
  const slug = cleanName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const existing = await clientOrPool.query(
    "SELECT id FROM categories WHERE LOWER(name) = LOWER($1) LIMIT 1",
    [cleanName]
  );
  if (existing.rows.length > 0) return existing.rows[0].id;
  const created = await clientOrPool.query(
    "INSERT INTO categories (name, slug) VALUES ($1, $2) RETURNING id",
    [cleanName, slug || `cat-${Date.now()}`]
  );
  return created.rows[0].id;
}

// Health check (never leaks internal DB error messages)
app.get(
  "/api/health",
  validate({ query: emptyQuerySchema }),
  async (req, res) => {
    try {
      await pool.query("SELECT 1");
      res.json({
        ok: true,
        database: "postgresql",
        service: "vibe-pk-api",
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      logServerError(req, "health_check", err);
      res.status(500).json({
        ok: false,
        error: "Service temporarily unavailable.",
        requestId: req.requestId,
      });
    }
  }
);

// ================= AUTH, SESSIONS, EMAIL VERIFICATION, PASSWORD RESET & 2FA =================
app.get(
  "/api/auth/csrf",
  validate({ query: emptyQuerySchema }),
  (req, res) => {
    res.json({ csrfToken: req.csrfToken });
  }
);

app.post(
  "/api/auth/register",
  registerIpLimiter,
  validate({ body: registerBodySchema }),
  registerEmailLimiter,
  async (req, res) => {
    try {
      const { name, email, password, phone, city, address } = req.validated.body;

      const existing = await pool.query(
        "SELECT id FROM users WHERE LOWER(email) = LOWER($1)",
        [email]
      );
      if (existing.rows.length > 0) {
        return res
          .status(409)
          .json({ error: "An account with this email already exists." });
      }

      const snapshot = { phone, city, address };
      const { rows } = await pool.query(
        `INSERT INTO users (name, email, password_hash, role, email_verified, address_snapshot)
         VALUES ($1, $2, $3, 'customer', FALSE, $4::jsonb)
         RETURNING *`,
        [name, email, hashPassword(password), JSON.stringify(snapshot)]
      );
      const user = formatUserRow(rows[0]);

      // Note: Guest orders are intentionally NOT linked here; they link ONLY after email verification!
      const verifyToken = await issueOneTimeAuthToken(pool, {
        userId: user.id,
        purpose: "email_verify",
        ttlMs: EMAIL_VERIFY_TTL_MS,
      });

      try {
        await sendVerificationEmail({ to: email, name, token: verifyToken });
      } catch (mailErr) {
        logServerError(req, "register_verification_email", mailErr);
      }

      await establishBrowserSession(req, res, user);
      res.status(201).json({
        user,
        verificationSent: true,
      });
    } catch (err) {
      if (err?.code === "23505") {
        return res
          .status(409)
          .json({ error: "An account with this email already exists." });
      }
      sendRouteError(
        req,
        res,
        "auth_register",
        err,
        "Registration failed. Please try again later."
      );
    }
  }
);

app.post(
  "/api/auth/login",
  loginIpLimiter,
  validate({ body: loginBodySchema }),
  async (req, res) => {
    try {
      const { email, password } = req.validated.body;

      const existingLockMs = getLoginLockoutRemainingMs(req.ip, email);
      if (existingLockMs > 0) {
        const retrySecs = Math.ceil(existingLockMs / 1000);
        const retryMins = Math.max(1, Math.ceil(retrySecs / 60));
        res.setHeader("Retry-After", String(retrySecs));
        return res.status(429).json({
          error: `Account temporarily locked after repeated failed sign-in attempts. Please try again in ${retryMins} minute(s).`,
          requestId: req.requestId,
        });
      }

      const { rows } = await pool.query(
        "SELECT * FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1",
        [email]
      );
      const row = rows[0];
      const passwordOk = row
        ? verifyPassword(password, row.password_hash)
        : verifyPassword(password, DUMMY_PASSWORD_HASH) && false;

      if (!row || !passwordOk) {
        const newLockMs = recordFailedLoginAttempt(req.ip, email);
        if (newLockMs > 0) {
          const retrySecs = Math.ceil(newLockMs / 1000);
          const retryMins = Math.max(1, Math.ceil(retrySecs / 60));
          res.setHeader("Retry-After", String(retrySecs));
          return res.status(429).json({
            error: `Too many failed sign-in attempts. Please wait ${retryMins} minute(s) before trying again.`,
            requestId: req.requestId,
          });
        }
        return res.status(401).json({ error: "Invalid email or password." });
      }

      clearFailedLoginAttempts(req.ip, email);

      // Admin TOTP 2FA gates
      if (row.role === "admin" && row.totp_enabled) {
        const challengeToken = signTwoFactorChallengeToken(row.id, "2fa_login");
        return res.json({
          requires2fa: true,
          challengeToken,
        });
      }

      if (
        row.role === "admin" &&
        !row.totp_enabled &&
        process.env.NODE_ENV === "production"
      ) {
        const setupToken = signTwoFactorChallengeToken(
          row.id,
          "2fa_setup_bootstrap"
        );
        return res.json({
          requires2faSetup: true,
          setupToken,
        });
      }

      const user = formatUserRow(row);
      await establishBrowserSession(req, res, user);
      res.json({ user });
    } catch (err) {
      sendRouteError(
        req,
        res,
        "auth_login",
        err,
        "Sign-in failed. Please try again later."
      );
    }
  }
);

app.post(
  "/api/auth/refresh",
  validate({ body: emptyBodySchema }),
  async (req, res) => {
    try {
      const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME] || "";
      if (!rawRefresh) {
        clearAuthSessionCookies(res);
        return res.status(401).json({ error: "No active session to refresh." });
      }

      const rotated = await rotateRefreshSession(rawRefresh, {
        ip: req.ip,
        userAgent: req.headers["user-agent"] || "",
      });

      if (!rotated.ok) {
        clearAuthSessionCookies(res);
        return res
          .status(401)
          .json({ error: "Session expired or revoked. Please sign in again." });
      }

      if (
        process.env.NODE_ENV === "production" &&
        rotated.user.role === "admin" &&
        !rotated.user.totp_enabled
      ) {
        await revokeSessionFamily({ sessionId: rotated.sessionId });
        clearAuthSessionCookies(res);
        return res.status(403).json({
          error:
            "Two-factor authentication is required for administrators in production.",
          code: "ADMIN_2FA_REQUIRED",
        });
      }

      const accessToken = signAccessToken(rotated.user, rotated.sessionId);
      setAuthSessionCookies(res, {
        accessToken,
        refreshToken: rotated.refreshToken,
      });
      res.json({ user: rotated.user });
    } catch (err) {
      sendRouteError(req, res, "auth_refresh", err, "Failed to refresh session.");
    }
  }
);

app.post(
  "/api/auth/logout",
  validate({ body: emptyBodySchema }),
  async (req, res) => {
    try {
      await revokeSessionFamily({
        sessionId: req.tokenPayload?.sid || "",
        rawRefreshToken: req.cookies?.[REFRESH_COOKIE_NAME] || "",
      });
      clearAuthSessionCookies(res);
      res.json({ ok: true });
    } catch (err) {
      clearAuthSessionCookies(res);
      sendRouteError(req, res, "auth_logout", err, "Failed to complete sign-out.");
    }
  }
);

app.post(
  "/api/auth/verify-email",
  verifyEmailIpLimiter,
  validate({ body: verifyEmailBodySchema }),
  async (req, res) => {
    const { token } = req.validated.body;
    const tokenHash = sha256Hex(token);
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      const tokRes = await client.query(
        `SELECT *
         FROM auth_tokens
         WHERE token_hash = $1
           AND purpose = 'email_verify'
         FOR UPDATE`,
        [tokenHash]
      );

      if (
        !tokRes.rows.length ||
        tokRes.rows[0].used_at ||
        new Date(tokRes.rows[0].expires_at).getTime() <= Date.now()
      ) {
        await client.query("ROLLBACK");
        return res
          .status(400)
          .json({ error: "This verification link is invalid or has expired." });
      }

      const tokRow = tokRes.rows[0];
      await client.query(
        "UPDATE auth_tokens SET used_at = NOW() WHERE id = $1",
        [tokRow.id]
      );

      const userRes = await client.query(
        `UPDATE users
         SET email_verified = TRUE,
             email_verified_at = COALESCE(email_verified_at, NOW())
         WHERE id = $1
         RETURNING *`,
        [tokRow.user_id]
      );

      if (!userRes.rows.length) {
        await client.query("ROLLBACK");
        return res.status(404).json({ error: "Account not found." });
      }

      const verifiedUser = formatUserRow(userRes.rows[0]);

      // Link any previous guest orders matching this email ONLY AFTER email verification succeeds!
      const linkedRes = await client.query(
        `UPDATE orders
         SET user_id = $1
         WHERE user_id IS NULL
           AND LOWER(shipping_address->>'email') = LOWER($2)
         RETURNING id`,
        [verifiedUser.id, verifiedUser.email]
      );

      await client.query("COMMIT");
      res.json({
        ok: true,
        user: verifiedUser,
        linkedOrdersCount: linkedRes.rows.length,
        message: "Email address verified! Your account and order history are now linked.",
      });
    } catch (err) {
      await client.query("ROLLBACK");
      sendRouteError(req, res, "auth_verify_email", err, "Could not verify email.");
    } finally {
      client.release();
    }
  }
);

app.post(
  "/api/auth/resend-verification",
  requireAuth,
  verifyEmailIpLimiter,
  validate({ body: emptyBodySchema }),
  async (req, res) => {
    try {
      if (req.user.email_verified) {
        return res.json({
          ok: true,
          message: "Your email address is already verified.",
        });
      }

      const verifyToken = await issueOneTimeAuthToken(pool, {
        userId: req.user.id,
        purpose: "email_verify",
        ttlMs: EMAIL_VERIFY_TTL_MS,
      });

      await sendVerificationEmail({
        to: req.user.email,
        name: req.user.name,
        token: verifyToken,
      });

      res.json({
        ok: true,
        message: "A fresh verification link has been sent to your email.",
      });
    } catch (err) {
      sendRouteError(
        req,
        res,
        "auth_resend_verification",
        err,
        "Could not send verification email right now."
      );
    }
  }
);

app.post(
  "/api/auth/forgot-password",
  passwordResetIpLimiter,
  validate({ body: forgotPasswordBodySchema }),
  passwordResetEmailLimiter,
  async (req, res) => {
    try {
      const { email } = req.validated.body;
      const genericMsg =
        "If an account exists for that email address, a password reset link has been sent.";

      const { rows } = await pool.query(
        "SELECT id, name, email FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1",
        [email]
      );

      if (rows.length > 0) {
        const target = rows[0];
        const resetToken = await issueOneTimeAuthToken(pool, {
          userId: target.id,
          purpose: "password_reset",
          ttlMs: PASSWORD_RESET_TTL_MS,
        });

        try {
          await sendPasswordResetEmail({
            to: target.email,
            name: target.name,
            token: resetToken,
          });
        } catch (mailErr) {
          logServerError(req, "forgot_password_email", mailErr);
        }
      }

      res.json({ ok: true, message: genericMsg });
    } catch (err) {
      sendRouteError(
        req,
        res,
        "auth_forgot_password",
        err,
        "Could not process password reset request."
      );
    }
  }
);

app.post(
  "/api/auth/reset-password",
  passwordResetIpLimiter,
  validate({ body: resetPasswordBodySchema }),
  async (req, res) => {
    const { token, password } = req.validated.body;
    const tokenHash = sha256Hex(token);
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      const tokRes = await client.query(
        `SELECT t.*, u.email
         FROM auth_tokens t
         JOIN users u ON u.id = t.user_id
         WHERE t.token_hash = $1
           AND t.purpose = 'password_reset'
         FOR UPDATE OF t`,
        [tokenHash]
      );

      if (
        !tokRes.rows.length ||
        tokRes.rows[0].used_at ||
        new Date(tokRes.rows[0].expires_at).getTime() <= Date.now()
      ) {
        await client.query("ROLLBACK");
        return res
          .status(400)
          .json({ error: "This password reset link is invalid or has expired." });
      }

      const row = tokRes.rows[0];
      const strength = validatePasswordStrength(password, row.email);
      if (!strength.ok) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: strength.error });
      }

      await client.query(
        "UPDATE auth_tokens SET used_at = NOW() WHERE id = $1",
        [row.id]
      );
      await client.query(
        "UPDATE users SET password_hash = $1 WHERE id = $2",
        [hashPassword(password), row.user_id]
      );

      // Revoke every active refresh/access session for this account upon password reset
      await revokeAllUserSessions(client, row.user_id);

      await client.query("COMMIT");
      clearAuthSessionCookies(res);
      clearFailedLoginAttempts(req.ip, row.email);

      res.json({
        ok: true,
        message:
          "Password updated successfully. Please sign in with your new password.",
      });
    } catch (err) {
      await client.query("ROLLBACK");
      sendRouteError(
        req,
        res,
        "auth_reset_password",
        err,
        "Could not reset password."
      );
    } finally {
      client.release();
    }
  }
);

// ================= ADMIN TWO-FACTOR AUTHENTICATION (TOTP) =================
app.post(
  "/api/auth/2fa/verify-login",
  twoFactorIpLimiter,
  validate({ body: twoFactorLoginVerifyBodySchema }),
  async (req, res) => {
    try {
      const { challengeToken, code } = req.validated.body;
      const challenge = verifySignedPayload(challengeToken, "2fa_login");
      if (!challenge?.sub) {
        return res
          .status(401)
          .json({ error: "Two-factor sign-in challenge expired. Please sign in again." });
      }

      const { rows } = await pool.query(
        "SELECT * FROM users WHERE id = $1 LIMIT 1",
        [challenge.sub]
      );
      const row = rows[0];
      if (!row || row.role !== "admin" || !row.totp_enabled || !row.totp_secret_encrypted) {
        return res.status(401).json({ error: "Invalid two-factor authentication state." });
      }

      const existingLockMs = getLoginLockoutRemainingMs(req.ip, row.email);
      if (existingLockMs > 0) {
        const retrySecs = Math.ceil(existingLockMs / 1000);
        res.setHeader("Retry-After", String(retrySecs));
        return res.status(429).json({
          error: "Too many failed verification attempts. Please wait before trying again.",
        });
      }

      const secret = decryptTotpSecret(
        row.totp_secret_encrypted,
        getMasterKeyMaterial()
      );
      if (!secret) {
        throw new Error("Failed to decrypt stored TOTP secret.");
      }

      let codeOk = verifyTotpCode(secret, code);
      let usedBackup = false;

      if (!codeOk) {
        const backupCheck = consumeBackupCode(code, row.totp_backup_codes || []);
        if (backupCheck.matched) {
          codeOk = true;
          usedBackup = true;
          await pool.query(
            "UPDATE users SET totp_backup_codes = $1::jsonb WHERE id = $2",
            [JSON.stringify(backupCheck.remainingHashes), row.id]
          );
        }
      }

      if (!codeOk) {
        recordFailedLoginAttempt(req.ip, row.email);
        return res
          .status(401)
          .json({ error: "Invalid two-factor authenticator code." });
      }

      clearFailedLoginAttempts(req.ip, row.email);
      const user = formatUserRow(row);
      await establishBrowserSession(req, res, user);
      res.json({ user, usedBackupCode: usedBackup });
    } catch (err) {
      sendRouteError(req, res, "auth_2fa_verify_login", err, "2FA verification failed.");
    }
  }
);

app.post(
  "/api/auth/2fa/bootstrap-init",
  twoFactorIpLimiter,
  validate({ body: twoFactorBootstrapInitBodySchema }),
  async (req, res) => {
    try {
      const { setupToken } = req.validated.body;
      const payload = verifySignedPayload(setupToken, "2fa_setup_bootstrap");
      if (!payload?.sub) {
        return res
          .status(401)
          .json({ error: "2FA setup session expired. Please sign in again." });
      }

      const { rows } = await pool.query(
        "SELECT * FROM users WHERE id = $1 LIMIT 1",
        [payload.sub]
      );
      const row = rows[0];
      if (!row || row.role !== "admin") {
        return res.status(403).json({ error: "Admin account required." });
      }
      if (row.totp_enabled) {
        return res.status(400).json({ error: "Two-factor authentication is already enabled." });
      }

      let secret = row.totp_secret_encrypted
        ? decryptTotpSecret(row.totp_secret_encrypted, getMasterKeyMaterial())
        : null;

      if (!secret) {
        secret = generateTotpSecret();
        const encrypted = encryptTotpSecret(secret, getMasterKeyMaterial());
        await pool.query(
          "UPDATE users SET totp_secret_encrypted = $1 WHERE id = $2",
          [encrypted, row.id]
        );
      }

      const otpauthUrl = buildOtpAuthUri({ secret, email: row.email });
      const qrDataUrl = await generateTotpQrDataUrl(otpauthUrl);

      res.json({
        email: row.email,
        manualKey: secret,
        otpauthUrl,
        qrDataUrl,
      });
    } catch (err) {
      sendRouteError(req, res, "auth_2fa_bootstrap_init", err, "Could not initialize 2FA setup.");
    }
  }
);

app.post(
  "/api/auth/2fa/bootstrap-confirm",
  twoFactorIpLimiter,
  validate({ body: twoFactorBootstrapConfirmBodySchema }),
  async (req, res) => {
    try {
      const { setupToken, code } = req.validated.body;
      const payload = verifySignedPayload(setupToken, "2fa_setup_bootstrap");
      if (!payload?.sub) {
        return res
          .status(401)
          .json({ error: "2FA setup session expired. Please sign in again." });
      }

      const { rows } = await pool.query(
        "SELECT * FROM users WHERE id = $1 LIMIT 1",
        [payload.sub]
      );
      const row = rows[0];
      if (!row || row.role !== "admin" || row.totp_enabled || !row.totp_secret_encrypted) {
        return res.status(400).json({ error: "Invalid 2FA setup state." });
      }

      const secret = decryptTotpSecret(
        row.totp_secret_encrypted,
        getMasterKeyMaterial()
      );
      if (!secret || !verifyTotpCode(secret, code)) {
        return res
          .status(400)
          .json({ error: "Invalid 6-digit code. Check your authenticator app and try again." });
      }

      const { plainCodes, hashedCodes } = generateBackupCodes(8);
      const updated = await pool.query(
        `UPDATE users
         SET totp_enabled = TRUE,
             totp_backup_codes = $1::jsonb
         WHERE id = $2
         RETURNING *`,
        [JSON.stringify(hashedCodes), row.id]
      );
      const user = formatUserRow(updated.rows[0]);

      await recordAuditLog(pool, {
        admin: user,
        ip: req.ip,
        action: "admin.2fa_enabled",
        entityType: "account",
        entityId: String(user.id),
        summary: `Enabled TOTP two-factor authentication for ${user.email}`,
        changes: { totp_enabled: { from: false, to: true } },
      });

      await establishBrowserSession(req, res, user);
      res.json({ user, backupCodes: plainCodes });
    } catch (err) {
      sendRouteError(req, res, "auth_2fa_bootstrap_confirm", err, "Could not complete 2FA setup.");
    }
  }
);

app.post(
  "/api/auth/2fa/setup",
  requireAuth,
  twoFactorIpLimiter,
  validate({ body: emptyBodySchema }),
  async (req, res) => {
    try {
      if (req.user.role !== "admin") {
        return res.status(403).json({ error: "Two-factor setup is restricted to administrators." });
      }
      if (req.user.totp_enabled) {
        return res.status(400).json({ error: "Two-factor authentication is already active." });
      }

      const secret = generateTotpSecret();
      const encrypted = encryptTotpSecret(secret, getMasterKeyMaterial());
      await pool.query(
        "UPDATE users SET totp_secret_encrypted = $1 WHERE id = $2",
        [encrypted, req.user.id]
      );

      const otpauthUrl = buildOtpAuthUri({ secret, email: req.user.email });
      const qrDataUrl = await generateTotpQrDataUrl(otpauthUrl);

      res.json({
        manualKey: secret,
        otpauthUrl,
        qrDataUrl,
      });
    } catch (err) {
      sendRouteError(req, res, "auth_2fa_setup", err, "Could not start 2FA enrollment.");
    }
  }
);

app.post(
  "/api/auth/2fa/enable",
  requireAuth,
  twoFactorIpLimiter,
  validate({ body: twoFactorEnableBodySchema }),
  async (req, res) => {
    try {
      if (req.user.role !== "admin") {
        return res.status(403).json({ error: "Admin access required." });
      }

      const { rows } = await pool.query(
        "SELECT * FROM users WHERE id = $1 LIMIT 1",
        [req.user.id]
      );
      const row = rows[0];
      if (!row || row.totp_enabled || !row.totp_secret_encrypted) {
        return res.status(400).json({ error: "Start 2FA setup first before confirming a code." });
      }

      const secret = decryptTotpSecret(
        row.totp_secret_encrypted,
        getMasterKeyMaterial()
      );
      if (!secret || !verifyTotpCode(secret, req.validated.body.code)) {
        return res
          .status(400)
          .json({ error: "Invalid 6-digit authenticator code. Please try again." });
      }

      const { plainCodes, hashedCodes } = generateBackupCodes(8);
      const updated = await pool.query(
        `UPDATE users
         SET totp_enabled = TRUE,
             totp_backup_codes = $1::jsonb
         WHERE id = $2
         RETURNING *`,
        [JSON.stringify(hashedCodes), row.id]
      );
      const user = formatUserRow(updated.rows[0]);

      await recordAuditLog(pool, {
        admin: user,
        ip: req.ip,
        action: "admin.2fa_enabled",
        entityType: "account",
        entityId: String(user.id),
        summary: `Enabled TOTP two-factor authentication for ${user.email}`,
        changes: { totp_enabled: { from: false, to: true } },
      });

      res.json({ user, backupCodes: plainCodes });
    } catch (err) {
      sendRouteError(req, res, "auth_2fa_enable", err, "Could not enable 2FA.");
    }
  }
);

app.post(
  "/api/auth/2fa/disable",
  requireAdmin,
  twoFactorIpLimiter,
  validate({ body: twoFactorDisableBodySchema }),
  async (req, res) => {
    try {
      if (process.env.NODE_ENV === "production") {
        return res.status(403).json({
          error:
            "Two-factor authentication is mandatory for administrators in production and cannot be disabled.",
        });
      }

      const { password, code } = req.validated.body;
      const { rows } = await pool.query(
        "SELECT * FROM users WHERE id = $1 LIMIT 1",
        [req.user.id]
      );
      const row = rows[0];
      if (!row || !row.totp_enabled || !row.totp_secret_encrypted) {
        return res.status(400).json({ error: "Two-factor authentication is not currently enabled." });
      }

      if (!verifyPassword(password, row.password_hash)) {
        return res.status(401).json({ error: "Current password is incorrect." });
      }

      const secret = decryptTotpSecret(
        row.totp_secret_encrypted,
        getMasterKeyMaterial()
      );
      const totpOk = secret && verifyTotpCode(secret, code);
      const backupOk =
        !totpOk && consumeBackupCode(code, row.totp_backup_codes || []).matched;

      if (!totpOk && !backupOk) {
        return res.status(401).json({ error: "Invalid two-factor authentication code." });
      }

      const updated = await pool.query(
        `UPDATE users
         SET totp_enabled = FALSE,
             totp_secret_encrypted = NULL,
             totp_backup_codes = '[]'::jsonb
         WHERE id = $1
         RETURNING *`,
        [row.id]
      );
      const user = formatUserRow(updated.rows[0]);

      await recordAuditLog(pool, {
        admin: user,
        ip: req.ip,
        action: "admin.2fa_disabled",
        entityType: "account",
        entityId: String(user.id),
        summary: `Disabled TOTP two-factor authentication for ${user.email}`,
        changes: { totp_enabled: { from: true, to: false } },
      });

      res.json({ user });
    } catch (err) {
      sendRouteError(req, res, "auth_2fa_disable", err, "Could not disable 2FA.");
    }
  }
);

app.get(
  "/api/auth/me",
  validate({ query: emptyQuerySchema }),
  async (req, res) => {
    try {
      const freshUser = await resolveAuthenticatedUser(req);
      res.json({ user: freshUser || null });
    } catch (err) {
      sendRouteError(req, res, "auth_me_get", err, "Failed to load profile.");
    }
  }
);

app.patch(
  "/api/auth/me",
  requireAuth,
  validate({ body: updateProfileBodySchema }),
  async (req, res) => {
    try {
      const b = req.validated.body;
      const name = String(b.name ?? req.user.name).trim();
      if (!name) {
        return res.status(400).json({ error: "Name cannot be empty." });
      }

      const snapshot = {
        phone: String(b.phone ?? req.user.phone ?? "").trim(),
        city: String(b.city ?? req.user.city ?? "").trim(),
        address: String(b.address ?? req.user.address ?? "").trim(),
      };

      const { rows } = await pool.query(
        `UPDATE users
         SET name = $1, address_snapshot = $2::jsonb
         WHERE id = $3
         RETURNING *`,
        [name, JSON.stringify(snapshot), req.user.id]
      );
      res.json({ user: formatUserRow(rows[0]) });
    } catch (err) {
      sendRouteError(req, res, "auth_me_patch", err, "Could not update profile.");
    }
  }
);

// ================= CATEGORIES & PRODUCTS (CACHED FOR ZERO REPETITIVE DB READS) =================
app.get(
  "/api/categories",
  validate({ query: emptyQuerySchema }),
  async (req, res) => {
    try {
      const { rows } = await pool.query("SELECT * FROM categories ORDER BY id ASC");
      res.json({ categories: rows });
    } catch (err) {
      sendRouteError(req, res, "categories_list", err, "Failed to load categories.");
    }
  }
);

app.get(
  "/api/products",
  validate({ query: productsQuerySchema }),
  async (req, res) => {
    try {
      const { category, search, sort, featured, page, limit } = req.validated.query;
      const result = await queryProducts({
        category: category || "",
        search: search || "",
        sort: sort || "featured",
        featured: featured || "",
        page: page || 1,
        limit: limit || 12,
      });
      res.json(result);
    } catch (err) {
      sendRouteError(req, res, "products_list", err, "Failed to load products.");
    }
  }
);

async function loadApprovedReviews(clientOrPool, productId) {
  const { rows } = await clientOrPool.query(
    `SELECT id, user_name, city, rating, comment, verified_purchase, created_at
     FROM reviews
     WHERE product_id = $1 AND status = 'approved'
     ORDER BY created_at DESC, id DESC
     LIMIT 100`,
    [productId]
  );
  return rows.map((r) => ({
    id: r.id,
    user_name: r.user_name,
    city: r.city,
    rating: r.rating,
    comment: r.comment,
    verified_purchase: r.verified_purchase,
    created_at: new Date(r.created_at).toISOString().slice(0, 10),
  }));
}

app.get(
  "/api/products/:id",
  validate({ params: idParamSchema, query: emptyQuerySchema }),
  async (req, res) => {
    try {
      const { id } = req.validated.params;
      const product = await getProductById(pool, id);
      if (!product) {
        return res.status(404).json({ error: "Product not found." });
      }
      if (product.status !== "active") {
        const freshUser = await resolveAuthenticatedUser(req);
        const isAllowedAdmin =
          freshUser?.role === "admin" &&
          (process.env.NODE_ENV !== "production" || freshUser.totp_enabled);
        if (!isAllowedAdmin) {
          return res.status(404).json({ error: "Product not found." });
        }
      }
      res.json({ product, reviews: await loadApprovedReviews(pool, id) });
    } catch (err) {
      sendRouteError(req, res, "product_detail", err, "Failed to load product.");
    }
  }
);

// Returns the delivered order id that entitles this user to review the product (or null).
async function findReviewEligibility(clientOrPool, user, productId) {
  const { rows } = await clientOrPool.query(
    `SELECT o.id
     FROM orders o
     JOIN order_items oi ON oi.order_id = o.id
     WHERE o.status = 'delivered'
       AND oi.product_id = $2
       AND (o.user_id = $1
            OR ($4::boolean = TRUE AND o.user_id IS NULL
                AND LOWER(o.shipping_address->>'email') = LOWER($3)))
     ORDER BY o.id DESC
     LIMIT 1`,
    [user.id, productId, user.email, Boolean(user.email_verified)]
  );
  return rows[0]?.id || null;
}

app.get(
  "/api/products/:id/review-eligibility",
  requireAuth,
  validate({ params: idParamSchema, query: emptyQuerySchema }),
  async (req, res) => {
    try {
      const { id } = req.validated.params;
      const orderId = await findReviewEligibility(pool, req.user, id);
      const existing = await pool.query(
        "SELECT 1 FROM reviews WHERE product_id = $1 AND user_id = $2",
        [id, req.user.id]
      );
      res.json({
        can_review: Boolean(orderId) && existing.rows.length === 0,
        already_reviewed: existing.rows.length > 0,
        purchased: Boolean(orderId),
      });
    } catch (err) {
      sendRouteError(req, res, "review_eligibility", err, "Could not check review eligibility.");
    }
  }
);

app.post(
  "/api/products/:id/reviews",
  reviewIpLimiter,
  requireAuth,
  validate({ params: idParamSchema, body: createReviewBodySchema }),
  async (req, res) => {
    try {
      const { id } = req.validated.params;
      const { rating, comment } = req.validated.body;

      const product = await getProductById(pool, id);
      if (!product || product.status !== "active") {
        return res.status(404).json({ error: "Product not found." });
      }

      const orderId = await findReviewEligibility(pool, req.user, id);
      if (!orderId) {
        return res.status(403).json({
          error: "Only customers with a delivered order for this product can review it.",
        });
      }

      const status =
        String(process.env.REVIEWS_REQUIRE_MODERATION || "").toLowerCase() === "true"
          ? "pending"
          : "approved";
      const nameParts = String(req.user.name || "Customer").trim().split(/\s+/);
      const displayName = (
        nameParts[1] ? `${nameParts[0]} ${nameParts[1][0]}.` : nameParts[0]
      ).slice(0, 80);
      const addr = await pool.query("SELECT address_snapshot FROM users WHERE id = $1", [
        req.user.id,
      ]);
      const city =
        String(addr.rows[0]?.address_snapshot?.city || "Pakistan").trim().slice(0, 80) ||
        "Pakistan";

      try {
        await pool.query(
          `INSERT INTO reviews
             (product_id, user_id, order_id, user_name, city, rating, comment, status, verified_purchase)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE)`,
          [id, req.user.id, orderId, displayName, city, rating, comment, status]
        );
      } catch (err) {
        if (err?.code === "23505") {
          return res.status(409).json({ error: "You have already reviewed this product." });
        }
        throw err;
      }

      invalidateCatalogCache();
      res.status(201).json({
        pending: status === "pending",
        product: await getProductById(pool, id),
        reviews: await loadApprovedReviews(pool, id),
      });
    } catch (err) {
      sendRouteError(req, res, "product_review_create", err, "Failed to post review.");
    }
  }
);

// ================= WISHLIST (server-synced) =================
async function loadWishlistIds(clientOrPool, userId) {
  const { rows } = await clientOrPool.query(
    `SELECT product_id FROM wishlist_items WHERE user_id = $1 ORDER BY created_at DESC`,
    [userId]
  );
  return rows.map((r) => r.product_id);
}

app.get(
  "/api/wishlist",
  requireAuth,
  validate({ query: emptyQuerySchema }),
  async (req, res) => {
    try {
      res.json({ product_ids: await loadWishlistIds(pool, req.user.id) });
    } catch (err) {
      sendRouteError(req, res, "wishlist_list", err, "Failed to load wishlist.");
    }
  }
);

app.post(
  "/api/wishlist/merge",
  wishlistWriteLimiter,
  requireAuth,
  validate({ body: wishlistMergeBodySchema }),
  async (req, res) => {
    try {
      const ids = Array.from(new Set(req.validated.body.product_ids));
      if (ids.length) {
        await pool.query(
          `INSERT INTO wishlist_items (user_id, product_id)
           SELECT $1, p.id FROM products p
           WHERE p.id = ANY($2::int[]) AND p.status = 'active'
           ON CONFLICT DO NOTHING`,
          [req.user.id, ids]
        );
      }
      res.json({ product_ids: await loadWishlistIds(pool, req.user.id) });
    } catch (err) {
      sendRouteError(req, res, "wishlist_merge", err, "Could not sync wishlist.");
    }
  }
);

app.put(
  "/api/wishlist/:productId",
  wishlistWriteLimiter,
  requireAuth,
  validate({ params: wishlistProductParamSchema }),
  async (req, res) => {
    try {
      const { productId } = req.validated.params;
      const found = await pool.query(
        "SELECT 1 FROM products WHERE id = $1 AND status = 'active'",
        [productId]
      );
      if (!found.rows.length) {
        return res.status(404).json({ error: "Product not found." });
      }
      await pool.query(
        `INSERT INTO wishlist_items (user_id, product_id) VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [req.user.id, productId]
      );
      res.json({ product_ids: await loadWishlistIds(pool, req.user.id) });
    } catch (err) {
      sendRouteError(req, res, "wishlist_add", err, "Could not update wishlist.");
    }
  }
);

app.delete(
  "/api/wishlist/:productId",
  wishlistWriteLimiter,
  requireAuth,
  validate({ params: wishlistProductParamSchema }),
  async (req, res) => {
    try {
      const { productId } = req.validated.params;
      await pool.query(
        "DELETE FROM wishlist_items WHERE user_id = $1 AND product_id = $2",
        [req.user.id, productId]
      );
      res.json({ product_ids: await loadWishlistIds(pool, req.user.id) });
    } catch (err) {
      sendRouteError(req, res, "wishlist_remove", err, "Could not update wishlist.");
    }
  }
);

// ================= PROMOS & NEWSLETTER =================
app.post(
  "/api/promos/validate",
  promoValidateIpLimiter,
  validate({ body: validatePromoBodySchema }),
  async (req, res) => {
    try {
      const { code, subtotal } = req.validated.body;
      const freshUser = await resolveAuthenticatedUser(req);
      const { promo, discount } = await evaluatePromo(pool, code, subtotal, {
        userId: freshUser?.id || null,
        email: freshUser?.email_verified ? freshUser.email : "",
      });
      if (!promo) {
        return res.status(400).json({ error: "Please enter a promo code." });
      }
      res.json({
        promo: {
          code: promo.code,
          type: promo.type,
          value: promo.value,
          min_order: promo.min_order,
        },
        discount,
      });
    } catch (err) {
      sendRouteError(req, res, "promo_validate", err, "Could not validate promo code.");
    }
  }
);

app.post(
  "/api/newsletter",
  newsletterIpLimiter,
  validate({ body: newsletterBodySchema }),
  newsletterEmailLimiter,
  async (req, res) => {
    try {
      const { email } = req.validated.body;
      await pool.query(
        "INSERT INTO newsletter_subscribers (email) VALUES ($1) ON CONFLICT (email) DO NOTHING",
        [email]
      );
      res.json({
        ok: true,
        message: "You're on the VIBE list! Watch your inbox for fresh drops.",
      });
    } catch (err) {
      sendRouteError(req, res, "newsletter_subscribe", err, "Could not subscribe right now.");
    }
  }
);

// ================= ORDERS (ATOMIC TRANSACTION: CREATE ORDER + SAVE PURCHASE PRICE + REDUCE STOCK) =================
app.post(
  "/api/orders",
  orderIpLimiter,
  validate({ body: createOrderBodySchema }),
  orderEmailLimiter,
  async (req, res) => {
    const {
      first_name,
      last_name,
      email,
      phone,
      street_address,
      city,
      postal_code,
      notes,
      payment_method,
      payment_reference,
      promo_code,
      items,
    } = req.validated.body;

    // Merge quantities by product_id
    const qtyByProduct = new Map();
    for (const raw of items) {
      const pid = Number(raw.id ?? raw.product_id);
      const qty = Math.floor(Number(raw.qty ?? raw.quantity));
      if (!Number.isInteger(pid) || pid <= 0 || !Number.isInteger(qty) || qty <= 0) {
        return res.status(400).json({ error: "Invalid product or quantity in cart." });
      }
      const nextTotalQty = (qtyByProduct.get(pid) || 0) + qty;
      if (nextTotalQty > 99) {
        return res.status(400).json({ error: "Quantity cannot exceed 99 units per product." });
      }
      qtyByProduct.set(pid, nextTotalQty);
    }

    // Idempotency: same key + same payload => original order, never a duplicate.
    const rawIdemKey = req.get("idempotency-key");
    let idemKey = null;
    if (rawIdemKey !== undefined) {
      const parsedKey = idempotencyKeySchema.safeParse(rawIdemKey);
      if (!parsedKey.success) {
        return res.status(400).json({ error: "Invalid Idempotency-Key header." });
      }
      idemKey = parsedKey.data;
    }

    const productIds = Array.from(qtyByProduct.keys());
    const quantities = productIds.map((pid) => qtyByProduct.get(pid));

    let verifiedUser = null;
    try {
      verifiedUser = await resolveAuthenticatedUser(req);
    } catch (err) {
      return sendRouteError(req, res, "order_user_verify", err, "Could not place order.");
    }

    const idemScope = idemKey
      ? verifiedUser?.id
        ? `u:${verifiedUser.id}`
        : `e:${email}`
      : null;
    const idemHash = idemKey
      ? sha256Hex(
          JSON.stringify([
            email, phone, first_name, last_name, street_address, city, postal_code,
            notes, payment_method, payment_reference, String(promo_code || "").toUpperCase(),
            [...qtyByProduct.entries()].sort((x, y) => x[0] - y[0]),
          ])
        )
      : null;

    const replayExistingOrder = async () => {
      const found = await pool.query(
        `${HYDRATED_ORDERS_BASE_SQL}
         WHERE o.idempotency_scope = $1 AND o.idempotency_key = $2
         GROUP BY o.id, pay.id`,
        [idemScope, idemKey]
      );
      if (!found.rows.length) return false;
      if (found.rows[0].idempotency_payload_hash !== idemHash) {
        res.status(422).json({
          error: "This Idempotency-Key was already used with a different order.",
        });
        return true;
      }
      res.status(200).json({ order: formatOrderRow(found.rows[0]), idempotent_replay: true });
      return true;
    };

    if (idemKey) {
      try {
        if (await replayExistingOrder()) return;
      } catch (err) {
        return sendRouteError(req, res, "order_idempotency", err, "Could not place order.");
      }
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      // 1. Atomically lock & decrement stock in ONE bulk parameterized query.
      // Guarded by BOTH `p.stock >= req.qty` AND DB constraint `CHECK (stock >= 0)`.
      const stockRes = await client.query(
        `UPDATE products p
         SET stock = p.stock - req.qty,
             updated_at = NOW()
         FROM UNNEST($1::int[], $2::int[]) AS req(product_id, qty)
         WHERE p.id = req.product_id
           AND p.status = 'active'
           AND p.stock >= req.qty
         RETURNING p.id, p.sku, p.name, p.price, p.stock, p.attributes`,
        [productIds, quantities]
      );

      if (stockRes.rows.length !== productIds.length) {
        const checkRes = await client.query(
          "SELECT id, name, stock, status FROM products WHERE id = ANY($1::int[])",
          [productIds]
        );
        const byId = new Map(checkRes.rows.map((r) => [r.id, r]));
        for (const pid of productIds) {
          const row = byId.get(pid);
          const wanted = qtyByProduct.get(pid);
          if (!row || row.status !== "active") {
            throw new AppError(400, "One of the items in your bag is no longer available.");
          }
          if (row.stock < wanted) {
            throw new AppError(
              400,
              row.stock === 0
                ? `"${row.name}" is out of stock.`
                : `Only ${row.stock} unit(s) of "${row.name}" left in stock.`
            );
          }
        }
        throw new AppError(400, "Insufficient stock for one or more items.");
      }

      // Build purchase-time line items using authoritative integer DB prices
      let subtotal = 0;
      const itemIds = [];
      const itemQtys = [];
      const itemUnitPrices = [];
      const itemLineTotals = [];
      const itemSnapshots = [];

      for (const prod of stockRes.rows) {
        const qty = qtyByProduct.get(prod.id);
        const unitPrice = Number(prod.price); // Integer PKR at purchase time
        const lineTotal = unitPrice * qty;
        subtotal += lineTotal;

        const attrs = prod.attributes || {};
        itemIds.push(prod.id);
        itemQtys.push(qty);
        itemUnitPrices.push(unitPrice);
        itemLineTotals.push(lineTotal);
        itemSnapshots.push(
          JSON.stringify({
            name: prod.name,
            sku: prod.sku,
            emoji: attrs.emoji || "✨",
            image_url: attrs.image_url || "",
            color: attrs.color || "bg-[#F1E7FF]",
          })
        );
      }

      const { promo, discount } = await evaluatePromo(client, promo_code, subtotal, {
        userId: verifiedUser?.id || null,
        email,
        lock: true,
      });
      const deliveryFee = subtotal >= 3000 ? 0 : 250;
      const totalAmount = Math.max(0, subtotal - discount) + deliveryFee;

      const shippingSnapshot = {
        first_name,
        last_name,
        email,
        phone,
        street_address,
        city,
        postal_code,
        notes,
      };

      // 2. Insert order row with generated VIBE-XXXX order_number in ONE query
      const orderRes = await client.query(
        `WITH next_id AS (SELECT nextval(pg_get_serial_sequence('orders', 'id')) AS id)
         INSERT INTO orders (
           id, order_number, user_id, status,
           subtotal_amount, discount_amount, delivery_fee, total_amount,
           promo_code, shipping_address,
           idempotency_scope, idempotency_key, idempotency_payload_hash
         )
         SELECT
           next_id.id,
           'VIBE-' || (1000 + next_id.id),
           $1,
           'pending',
           $2, $3, $4, $5,
           $6,
           $7::jsonb,
           $8, $9, $10
         FROM next_id
         RETURNING *`,
        [
          verifiedUser?.id || null,
          subtotal,
          discount,
          deliveryFee,
          totalAmount,
          promo ? promo.code : "",
          JSON.stringify(shippingSnapshot),
          idemScope,
          idemKey,
          idemHash,
        ]
      );
      const createdOrder = orderRes.rows[0];

      // 3. Bulk-insert all order_items (saving purchase-time unit_price) in ONE query
      const insertedItemsRes = await client.query(
        `INSERT INTO order_items (
           order_id, product_id, quantity, unit_price, line_total, product_snapshot
         )
         SELECT $1, u.product_id, u.qty, u.unit_price, u.line_total, u.snap::jsonb
         FROM UNNEST($2::int[], $3::int[], $4::int[], $5::int[], $6::text[])
           AS u(product_id, qty, unit_price, line_total, snap)
         RETURNING *`,
        [
          createdOrder.id,
          itemIds,
          itemQtys,
          itemUnitPrices,
          itemLineTotals,
          itemSnapshots,
        ]
      );

      // 4. Insert payment record into normalized payments table
      const paymentRes = await client.query(
        `INSERT INTO payments (order_id, method, status, amount, transaction_ref)
         VALUES ($1, $2, 'pending', $3, $4)
         RETURNING *`,
        [
          createdOrder.id,
          payment_method,
          totalAmount,
          payment_reference,
        ]
      );

      if (promo) {
        await redeemPromo(client, {
          promoId: promo.id,
          orderId: createdOrder.id,
          userId: verifiedUser?.id || null,
          email,
        });
      }

      await client.query("COMMIT");
      invalidateCatalogCache();

      const formatted = formatOrderRow({
        ...createdOrder,
        payment_method: paymentRes.rows[0].method,
        payment_status: paymentRes.rows[0].status,
        transaction_ref: paymentRes.rows[0].transaction_ref,
        items: insertedItemsRes.rows,
      });

      res.status(201).json({ order: formatted });
    } catch (err) {
      await client.query("ROLLBACK");
      if (
        idemKey &&
        err?.code === "23505" &&
        String(err.constraint || "").includes("idempotency")
      ) {
        try {
          if (await replayExistingOrder()) return;
        } catch (replayErr) {
          return sendRouteError(req, res, "order_idempotency", replayErr, "Could not place order.");
        }
      }
      sendRouteError(req, res, "order_create", err, "Could not place order. Please try again.");
    } finally {
      client.release();
    }
  }
);

app.get(
  "/api/orders/mine",
  requireAuth,
  validate({ query: emptyQuerySchema }),
  async (req, res) => {
    try {
      // Guest orders by email are ONLY exposed when the account's email is verified!
      const { rows } = await pool.query(
        `${HYDRATED_ORDERS_BASE_SQL}
         WHERE o.user_id = $1
            OR ($3::boolean = TRUE AND o.user_id IS NULL AND LOWER(o.shipping_address->>'email') = LOWER($2))
         GROUP BY o.id, pay.id
         ORDER BY o.id DESC`,
        [req.user.id, req.user.email, Boolean(req.user.email_verified)]
      );
      res.json({ orders: rows.map(formatOrderRow) });
    } catch (err) {
      sendRouteError(req, res, "orders_mine", err, "Failed to load order history.");
    }
  }
);

app.get(
  "/api/orders/track/:orderNumber",
  trackIpLimiter,
  validate({ params: trackOrderParamsSchema, query: trackOrderQuerySchema }),
  async (req, res) => {
    try {
      const { orderNumber } = req.validated.params;
      const { email, phone } = req.validated.query;

      const { rows } = await pool.query(
        `${HYDRATED_ORDERS_BASE_SQL}
         WHERE UPPER(o.order_number) = $1
         GROUP BY o.id, pay.id
         LIMIT 1`,
        [orderNumber]
      );

      const notFoundMsg =
        "No order found matching that order number and checkout contact.";

      if (!rows.length) {
        return res.status(404).json({ error: notFoundMsg });
      }

      const row = rows[0];
      const addr = row.shipping_address || {};
      const storedEmail = String(addr.email || "").trim().toLowerCase();
      const storedPhoneNorm = normalizePhone(String(addr.phone || ""));

      let verified = false;
      if (email && storedEmail && email === storedEmail) {
        verified = true;
      }
      if (phone && storedPhoneNorm) {
        const inputPhoneNorm = normalizePhone(phone);
        if (inputPhoneNorm && inputPhoneNorm === storedPhoneNorm) {
          verified = true;
        }
      }

      if (!verified) {
        return res.status(404).json({ error: notFoundMsg });
      }

      res.json({ order: formatTrackedOrderRow(row) });
    } catch (err) {
      sendRouteError(req, res, "orders_track", err, "Could not look up order status.");
    }
  }
);

// ================= ADMIN DASHBOARD ENDPOINTS & AUDIT LOGS =================
app.get(
  "/api/admin/audit-logs",
  requireAdmin,
  validate({ query: adminAuditLogsQuerySchema }),
  async (req, res) => {
    try {
      const { limit, entity_type, action } = req.validated.query;
      const logs = await listAuditLogs(pool, {
        limit,
        entityType: entity_type,
        action,
      });
      res.json({ logs });
    } catch (err) {
      sendRouteError(req, res, "admin_audit_logs", err, "Failed to load audit logs.");
    }
  }
);

app.get(
  "/api/admin/stats",
  requireAdmin,
  validate({ query: emptyQuerySchema }),
  async (req, res) => {
    try {
      const [catalog, ordersRes, usersCountRes, recentAuditLogs] = await Promise.all([
        listProductsForAdmin(),
        pool.query(
          `${HYDRATED_ORDERS_BASE_SQL}
           GROUP BY o.id, pay.id
           ORDER BY o.id DESC`
        ),
        pool.query(
          "SELECT COUNT(*)::int AS count FROM users WHERE role = 'customer'"
        ),
        listAuditLogs(pool, { limit: 10 }),
      ]);

      const orders = ordersRes.rows.map(formatOrderRow);
      const nonCancelled = orders.filter((o) => o.status !== "cancelled");
      const totalRevenue = nonCancelled.reduce((s, o) => s + o.total, 0);
      const paidRevenue = nonCancelled
        .filter((o) => o.payment_status === "paid")
        .reduce((s, o) => s + o.total, 0);
      const activeOrders = orders.filter((o) =>
        ["pending", "confirmed", "processing"].includes(o.status)
      ).length;
      const deliveredOrders = orders.filter((o) => o.status === "delivered").length;

      const lowStockProducts = catalog
        .filter((p) => p.stock <= 5)
        .sort((a, b) => a.stock - b.stock);

      const soldByProduct = new Map();
      const revByProduct = new Map();
      for (const o of nonCancelled) {
        for (const it of o.items) {
          if (!it.product_id) continue;
          soldByProduct.set(
            it.product_id,
            (soldByProduct.get(it.product_id) || 0) + it.qty
          );
          revByProduct.set(
            it.product_id,
            (revByProduct.get(it.product_id) || 0) + it.line_total
          );
        }
      }

      const catMap = new Map();
      for (const p of catalog) {
        const entry = catMap.get(p.category) || {
          category: p.category,
          products: 0,
          unitsInStock: 0,
          revenue: 0,
        };
        entry.products += 1;
        entry.unitsInStock += p.stock;
        entry.revenue += revByProduct.get(p.id) || 0;
        catMap.set(p.category, entry);
      }

      const categoryBreakdown = Array.from(catMap.values()).sort(
        (a, b) => b.revenue - a.revenue
      );

      const topProducts = catalog
        .map((p) => ({
          ...p,
          unitsSold: soldByProduct.get(p.id) || 0,
          revenue: revByProduct.get(p.id) || 0,
        }))
        .sort((a, b) => b.unitsSold - a.unitsSold || b.rating - a.rating)
        .slice(0, 5);

      const subsRes = await pool.query(
        "SELECT COUNT(*)::int AS count FROM newsletter_subscribers"
      );

      res.json({
        kpis: {
          totalOrders: orders.length,
          totalRevenue,
          paidRevenue,
          activeOrders,
          deliveredOrders,
          avgOrderValue: nonCancelled.length
            ? Math.round(totalRevenue / nonCancelled.length)
            : 0,
          totalProducts: catalog.length,
          lowStockCount: catalog.filter((p) => p.stock > 0 && p.stock <= 5).length,
          outOfStockCount: catalog.filter((p) => p.stock === 0).length,
          inventoryValue: catalog.reduce((s, p) => s + p.stock * p.price, 0),
          customersCount: usersCountRes.rows[0].count,
          subscribersCount: subsRes.rows[0].count,
        },
        categoryBreakdown,
        topProducts,
        lowStockProducts,
        recentOrders: orders.slice(0, 6),
        recentAuditLogs,
      });
    } catch (err) {
      sendRouteError(req, res, "admin_stats", err, "Failed to load dashboard stats.");
    }
  }
);

app.get(
  "/api/admin/products",
  requireAdmin,
  validate({ query: emptyQuerySchema }),
  async (req, res) => {
    try {
      res.json({ products: await listProductsForAdmin() });
    } catch (err) {
      sendRouteError(req, res, "admin_products_list", err, "Failed to load products.");
    }
  }
);

app.post(
  "/api/admin/products",
  requireAdmin,
  validate({ body: createProductBodySchema }),
  async (req, res) => {
    try {
      const b = req.validated.body;
      const categoryName = b.category;
      const price = b.price;
      const was = Math.max(price, b.was ?? price);
      const stock = b.stock;
      const status = b.active === false ? "archived" : "active";
      const cleanCatPrefix =
        categoryName.replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase() || "PR";
      const sku =
        b.sku.toUpperCase() ||
        `VB-${cleanCatPrefix}-${Date.now().toString().slice(-4)}`;

      const categoryId = await resolveCategoryId(pool, categoryName);
      const attributes = {
        emoji: b.emoji || "✨",
        image_url: b.image_url || "",
        tag: (b.tag || "NEW DROP").toUpperCase(),
        color: b.color || "bg-[#F1E7FF]",
        featured: Boolean(b.featured),
        rating: 5.0,
      };

      const { rows } = await pool.query(
        `INSERT INTO products (
           category_id, sku, name, description, price, compare_at_price, stock, status, attributes
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
         RETURNING *`,
        [
          categoryId,
          sku,
          b.name,
          b.description,
          price,
          was,
          stock,
          status,
          JSON.stringify(attributes),
        ]
      );

      const created = formatProductRow({ ...rows[0], category_name: categoryName });

      await recordAuditLog(pool, {
        admin: req.user,
        ip: req.ip,
        action: "product.create",
        entityType: "product",
        entityId: String(created.id),
        summary: `Created product "${created.name}" (${created.sku}) at Rs. ${created.price} with stock ${created.stock}`,
        changes: {
          sku: created.sku,
          name: created.name,
          price: created.price,
          stock: created.stock,
          status: created.status,
        },
      });

      invalidateCatalogCache();
      res.status(201).json({ product: created });
    } catch (err) {
      if (err?.code === "23505") {
        return res.status(409).json({ error: "A product with this SKU already exists." });
      }
      sendRouteError(req, res, "admin_product_create", err, "Could not create product.");
    }
  }
);

app.put(
  "/api/admin/products/:id",
  requireAdmin,
  validate({ params: idParamSchema, body: updateProductBodySchema }),
  async (req, res) => {
    try {
      const { id } = req.validated.params;
      const b = req.validated.body;

      const existingRes = await pool.query("SELECT * FROM products WHERE id = $1", [id]);
      if (!existingRes.rows.length) {
        return res.status(404).json({ error: "Product not found." });
      }
      const existing = existingRes.rows[0];
      const prevAttrs = existing.attributes || {};

      const categoryName = String(b.category || prevAttrs.category || "Home Decor").trim();
      const categoryId = b.category
        ? await resolveCategoryId(pool, categoryName)
        : existing.category_id;

      const price = b.price ?? Number(existing.price);
      const was = Math.max(
        price,
        b.was ?? Number(existing.compare_at_price)
      );
      const stock = b.stock ?? Number(existing.stock);
      const status =
        b.active === undefined
          ? existing.status
          : b.active
          ? "active"
          : "archived";

      const nextSku = String(b.sku ?? existing.sku).trim().toUpperCase();
      const nextName = String(b.name ?? existing.name).trim();
      const nextDesc = String(b.description ?? existing.description).trim();

      const nextAttrs = {
        ...prevAttrs,
        emoji: String(b.emoji ?? prevAttrs.emoji ?? "✨").trim() || "✨",
        image_url: String(b.image_url ?? prevAttrs.image_url ?? "").trim(),
        tag: String(b.tag ?? prevAttrs.tag ?? "NEW").trim().toUpperCase(),
        color: String(b.color ?? prevAttrs.color ?? "bg-[#F1E7FF]").trim(),
        featured:
          b.featured === undefined ? Boolean(prevAttrs.featured) : Boolean(b.featured),
      };

      const { rows } = await pool.query(
        `UPDATE products
         SET category_id = $1,
             sku = $2,
             name = $3,
             description = $4,
             price = $5,
             compare_at_price = $6,
             stock = $7,
             status = $8,
             attributes = $9::jsonb,
             updated_at = NOW()
         WHERE id = $10
         RETURNING *`,
        [
          categoryId,
          nextSku,
          nextName,
          nextDesc,
          price,
          was,
          stock,
          status,
          JSON.stringify(nextAttrs),
          id,
        ]
      );

      const changes = {};
      if (Number(existing.price) !== price) {
        changes.price = { from: Number(existing.price), to: price };
      }
      if (Number(existing.compare_at_price) !== was) {
        changes.compare_at_price = {
          from: Number(existing.compare_at_price),
          to: was,
        };
      }
      if (Number(existing.stock) !== stock) {
        changes.stock = { from: Number(existing.stock), to: stock };
      }
      if (existing.status !== status) {
        changes.status = { from: existing.status, to: status };
      }
      if (existing.name !== nextName) {
        changes.name = { from: existing.name, to: nextName };
      }
      if (existing.sku !== nextSku) {
        changes.sku = { from: existing.sku, to: nextSku };
      }

      const actionName =
        changes.price && !changes.stock
          ? "product.price_change"
          : changes.stock && !changes.price
          ? "product.stock_change"
          : "product.update";

      await recordAuditLog(pool, {
        admin: req.user,
        ip: req.ip,
        action: actionName,
        entityType: "product",
        entityId: String(id),
        summary: `Updated product "${nextName}" (${nextSku})`,
        changes,
      });

      invalidateCatalogCache();
      const catRow = await pool.query("SELECT name FROM categories WHERE id = $1", [
        categoryId,
      ]);
      res.json({
        product: formatProductRow({
          ...rows[0],
          category_name: catRow.rows[0]?.name || categoryName,
        }),
      });
    } catch (err) {
      if (err?.code === "23505") {
        return res.status(409).json({ error: "A product with this SKU already exists." });
      }
      sendRouteError(req, res, "admin_product_update", err, "Could not update product.");
    }
  }
);

app.patch(
  "/api/admin/products/:id/stock",
  requireAdmin,
  validate({ params: idParamSchema, body: updateStockBodySchema }),
  async (req, res) => {
    const { id } = req.validated.params;
    const { stock, delta } = req.validated.body;
    const client = await pool.connect();

    try {
      await client.query("BEGIN");
      const prevRes = await client.query(
        "SELECT id, name, sku, stock FROM products WHERE id = $1 FOR UPDATE",
        [id]
      );
      if (!prevRes.rows.length) {
        await client.query("ROLLBACK");
        return res.status(404).json({ error: "Product not found." });
      }
      const prev = prevRes.rows[0];
      const prevStock = Number(prev.stock);
      const nextStock =
        stock !== undefined ? stock : Math.max(0, prevStock + Number(delta));

      await client.query(
        "UPDATE products SET stock = $1, updated_at = NOW() WHERE id = $2",
        [nextStock, id]
      );

      await recordAuditLog(client, {
        admin: req.user,
        ip: req.ip,
        action: "product.stock_change",
        entityType: "product",
        entityId: String(id),
        summary: `Changed stock for "${prev.name}" (${prev.sku}) from ${prevStock} to ${nextStock}`,
        changes: {
          sku: prev.sku,
          stock: { from: prevStock, to: nextStock },
          ...(delta !== undefined ? { delta } : {}),
        },
      });

      await client.query("COMMIT");
      invalidateCatalogCache();
      res.json({ product: await getProductById(pool, id) });
    } catch (err) {
      await client.query("ROLLBACK");
      sendRouteError(req, res, "admin_product_stock", err, "Could not update stock.");
    } finally {
      client.release();
    }
  }
);

app.delete(
  "/api/admin/products/:id",
  requireAdmin,
  validate({ params: idParamSchema, query: emptyQuerySchema }),
  async (req, res) => {
    const { id } = req.validated.params;
    let existingProd = null;
    try {
      const prev = await pool.query(
        "SELECT id, sku, name, status FROM products WHERE id = $1",
        [id]
      );
      existingProd = prev.rows[0] || null;

      await pool.query("DELETE FROM products WHERE id = $1", [id]);
      if (existingProd) {
        await recordAuditLog(pool, {
          admin: req.user,
          ip: req.ip,
          action: "product.delete",
          entityType: "product",
          entityId: String(id),
          summary: `Deleted product "${existingProd.name}" (${existingProd.sku})`,
          changes: { sku: existingProd.sku, name: existingProd.name },
        });
      }
      invalidateCatalogCache();
      res.json({ ok: true });
    } catch (err) {
      if (err?.code === "23503") {
        try {
          await pool.query(
            "UPDATE products SET status = 'archived', updated_at = NOW() WHERE id = $1",
            [id]
          );
          if (existingProd) {
            await recordAuditLog(pool, {
              admin: req.user,
              ip: req.ip,
              action: "product.archive",
              entityType: "product",
              entityId: String(id),
              summary: `Archived product "${existingProd.name}" (${existingProd.sku}) (referenced by historical orders)`,
              changes: {
                sku: existingProd.sku,
                status: { from: existingProd.status, to: "archived" },
              },
            });
          }
          invalidateCatalogCache();
          return res.json({ ok: true, archived: true });
        } catch (archiveErr) {
          return sendRouteError(
            req,
            res,
            "admin_product_archive",
            archiveErr,
            "Could not remove product."
          );
        }
      }
      sendRouteError(req, res, "admin_product_delete", err, "Could not delete product.");
    }
  }
);

app.get(
  "/api/admin/orders",
  requireAdmin,
  validate({ query: adminOrdersQuerySchema }),
  async (req, res) => {
    try {
      const { status, search } = req.validated.query;
      const conditions = [];
      const params = [];

      if (status && status !== "all") {
        params.push(status);
        conditions.push(`o.status = $${params.length}`);
      }
      if (search && String(search).trim()) {
        params.push(`%${String(search).trim().toLowerCase()}%`);
        const idx = params.length;
        conditions.push(
          `(LOWER(o.order_number) LIKE $${idx}
            OR LOWER(COALESCE(o.shipping_address->>'first_name','') || ' ' || COALESCE(o.shipping_address->>'last_name','')) LIKE $${idx}
            OR LOWER(COALESCE(o.shipping_address->>'email','')) LIKE $${idx}
            OR LOWER(COALESCE(o.shipping_address->>'city','')) LIKE $${idx}
            OR LOWER(COALESCE(o.shipping_address->>'phone','')) LIKE $${idx})`
        );
      }

      const whereSql = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
      const { rows } = await pool.query(
        `${HYDRATED_ORDERS_BASE_SQL}
         ${whereSql}
         GROUP BY o.id, pay.id
         ORDER BY o.id DESC`,
        params
      );
      res.json({ orders: rows.map(formatOrderRow) });
    } catch (err) {
      sendRouteError(req, res, "admin_orders_list", err, "Failed to load orders.");
    }
  }
);

app.patch(
  "/api/admin/orders/:id",
  requireAdmin,
  validate({ params: idParamSchema, body: updateOrderBodySchema }),
  async (req, res) => {
    const { id } = req.validated.params;
    const body = req.validated.body;

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const curRes = await client.query(
        `SELECT o.*, pay.status AS payment_status
         FROM orders o
         LEFT JOIN payments pay ON pay.order_id = o.id
         WHERE o.id = $1
         FOR UPDATE OF o`,
        [id]
      );
      if (!curRes.rows.length) {
        await client.query("ROLLBACK");
        return res.status(404).json({ error: "Order not found." });
      }

      const order = curRes.rows[0];
      const prevStatus = order.status;
      const prevPayment = order.payment_status || "pending";
      const nextStatus = body.status || prevStatus;
      const nextPayment = body.payment_status || prevPayment;

      let stockRestored = Boolean(order.stock_restored);

      if (nextStatus === "cancelled" && !stockRestored) {
        await client.query(
          `UPDATE products p
           SET stock = p.stock + oi.quantity, updated_at = NOW()
           FROM order_items oi
           WHERE oi.order_id = $1 AND p.id = oi.product_id`,
          [id]
        );
        stockRestored = true;
      } else if (nextStatus !== "cancelled" && stockRestored) {
        const itemsRes = await client.query(
          "SELECT COUNT(*)::int AS c FROM order_items WHERE order_id = $1",
          [id]
        );
        const deductRes = await client.query(
          `UPDATE products p
           SET stock = p.stock - oi.quantity, updated_at = NOW()
           FROM order_items oi
           WHERE oi.order_id = $1 AND p.id = oi.product_id AND p.stock >= oi.quantity
           RETURNING p.id`,
          [id]
        );
        if (deductRes.rows.length !== itemsRes.rows[0].c) {
          throw new AppError(
            400,
            "Cannot un-cancel order: one or more items do not have sufficient stock."
          );
        }
        stockRestored = false;
      }

      await client.query(
        `UPDATE orders
         SET status = $1, stock_restored = $2, updated_at = NOW()
         WHERE id = $3`,
        [nextStatus, stockRestored, id]
      );

      await client.query(
        `UPDATE payments
         SET status = $1,
             paid_at = CASE WHEN $1 = 'paid' THEN COALESCE(paid_at, NOW()) ELSE paid_at END,
             updated_at = NOW()
         WHERE order_id = $2`,
        [nextPayment, id]
      );

      const changes = { order_number: order.order_number };
      if (prevStatus !== nextStatus) {
        changes.status = { from: prevStatus, to: nextStatus };
      }
      if (prevPayment !== nextPayment) {
        changes.payment_status = { from: prevPayment, to: nextPayment };
      }

      await recordAuditLog(client, {
        admin: req.user,
        ip: req.ip,
        action:
          prevStatus !== nextStatus
            ? "order.status_change"
            : "order.payment_status_change",
        entityType: "order",
        entityId: String(id),
        summary: `Updated ${order.order_number}: status ${prevStatus} → ${nextStatus}, payment ${prevPayment} → ${nextPayment}`,
        changes,
      });

      await client.query("COMMIT");
      invalidateCatalogCache();

      const refreshed = await pool.query(
        `${HYDRATED_ORDERS_BASE_SQL} WHERE o.id = $1 GROUP BY o.id, pay.id`,
        [id]
      );
      res.json({ order: formatOrderRow(refreshed.rows[0]) });
    } catch (err) {
      await client.query("ROLLBACK");
      sendRouteError(req, res, "admin_order_update", err, "Failed to update order.");
    } finally {
      client.release();
    }
  }
);

app.get(
  "/api/admin/customers",
  requireAdmin,
  validate({ query: emptyQuerySchema }),
  async (req, res) => {
    try {
      const { rows } = await pool.query(
        `SELECT
           u.*,
           COUNT(o.id)::int AS orders_count,
           COALESCE(SUM(CASE WHEN o.status != 'cancelled' THEN o.total_amount ELSE 0 END), 0)::int AS total_spent
         FROM users u
         LEFT JOIN orders o
           ON (o.user_id = u.id OR (u.email_verified = TRUE AND o.user_id IS NULL AND LOWER(o.shipping_address->>'email') = LOWER(u.email)))
         GROUP BY u.id
         ORDER BY total_spent DESC, u.id DESC`
      );
      res.json({
        customers: rows.map((r) => ({
          ...formatUserRow(r),
          orders_count: r.orders_count,
          total_spent: r.total_spent,
        })),
      });
    } catch (err) {
      sendRouteError(req, res, "admin_customers_list", err, "Failed to load customers.");
    }
  }
);

app.get(
  "/api/admin/promos",
  requireAdmin,
  validate({ query: emptyQuerySchema }),
  async (req, res) => {
    try {
      const { rows } = await pool.query("SELECT * FROM promos ORDER BY id DESC");
      res.json({ promos: rows.map(formatPromoRow) });
    } catch (err) {
      sendRouteError(req, res, "admin_promos_list", err, "Failed to load promo codes.");
    }
  }
);

app.post(
  "/api/admin/promos",
  requireAdmin,
  validate({ body: createPromoBodySchema }),
  async (req, res) => {
    try {
      const { code, type, value, min_order, usage_limit, per_user_limit } = req.validated.body;
      if (type === "percent" && value > 90) {
        return res.status(400).json({ error: "Percent discount cannot exceed 90." });
      }
      let row;
      try {
        const ins = await pool.query(
          `INSERT INTO promos (code, type, value, min_order, usage_limit, per_user_limit)
           VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
          [code, type, value, min_order, usage_limit ?? null, per_user_limit ?? 1]
        );
        row = ins.rows[0];
      } catch (err) {
        if (err?.code === "23505") {
          return res.status(409).json({ error: "Promo code already exists." });
        }
        throw err;
      }
      const promo = formatPromoRow(row);

      await recordAuditLog(pool, {
        admin: req.user,
        ip: req.ip,
        action: "promo.create",
        entityType: "promo",
        entityId: String(promo.id),
        summary: `Created promo ${promo.code} (${promo.type === "percent" ? `${promo.value}%` : `Rs. ${promo.value}`} off, min Rs. ${promo.min_order}, limit ${promo.usage_limit ?? "unlimited"}, ${promo.per_user_limit}/user)`,
        changes: {
          code,
          type,
          value,
          min_order,
          usage_limit: promo.usage_limit,
          per_user_limit: promo.per_user_limit,
          active: true,
        },
      });

      res.status(201).json({ promo });
    } catch (err) {
      sendRouteError(req, res, "admin_promo_create", err, "Could not create promo code.");
    }
  }
);

app.patch(
  "/api/admin/promos/:id",
  requireAdmin,
  validate({ params: idParamSchema, body: updatePromoBodySchema }),
  async (req, res) => {
    try {
      const { id } = req.validated.params;
      const { active } = req.validated.body;
      const prev = await pool.query("SELECT active FROM promos WHERE id = $1", [id]);
      if (!prev.rows.length) {
        return res.status(404).json({ error: "Promo code not found." });
      }
      const { rows } = await pool.query(
        "UPDATE promos SET active = $2, updated_at = NOW() WHERE id = $1 RETURNING *",
        [id, Boolean(active)]
      );
      const promo = formatPromoRow(rows[0]);

      await recordAuditLog(pool, {
        admin: req.user,
        ip: req.ip,
        action: "promo.toggle",
        entityType: "promo",
        entityId: String(promo.id),
        summary: `${active ? "Activated" : "Paused"} promo code ${promo.code}`,
        changes: {
          code: promo.code,
          active: { from: Boolean(prev.rows[0].active), to: Boolean(active) },
        },
      });

      res.json({ promo });
    } catch (err) {
      sendRouteError(req, res, "admin_promo_toggle", err, "Could not update promo code.");
    }
  }
);

app.delete(
  "/api/admin/promos/:id",
  requireAdmin,
  validate({ params: idParamSchema, query: emptyQuerySchema }),
  async (req, res) => {
    try {
      const { id } = req.validated.params;
      const del = await pool.query("DELETE FROM promos WHERE id = $1 RETURNING *", [id]);
      const target = del.rows[0];

      if (target) {
        await recordAuditLog(pool, {
          admin: req.user,
          ip: req.ip,
          action: "promo.delete",
          entityType: "promo",
          entityId: String(id),
          summary: `Deleted promo code ${target.code}`,
          changes: {
            code: target.code,
            type: target.type,
            value: Number(target.value),
          },
        });
      }

      res.json({ ok: true });
    } catch (err) {
      sendRouteError(req, res, "admin_promo_delete", err, "Could not delete promo code.");
    }
  }
);

app.get(
  "/api/admin/subscribers",
  requireAdmin,
  validate({ query: emptyQuerySchema }),
  async (req, res) => {
    try {
      const { rows } = await pool.query(
        "SELECT id, email, created_at FROM newsletter_subscribers ORDER BY id DESC LIMIT 5000"
      );
      res.json({
        subscribers: rows.map((r) => ({
          id: r.id,
          email: r.email,
          created_at: new Date(r.created_at).toISOString().slice(0, 10),
        })),
      });
    } catch (err) {
      sendRouteError(req, res, "admin_subscribers_list", err, "Failed to load subscribers.");
    }
  }
);

// ================= ADMIN REVIEW MODERATION =================
app.get(
  "/api/admin/reviews",
  requireAdmin,
  validate({ query: adminReviewsQuerySchema }),
  async (req, res) => {
    try {
      const status = req.validated.query.status || "";
      const { rows } = await pool.query(
        `SELECT r.id, r.product_id, p.name AS product_name, r.user_name, r.city,
                r.rating, r.comment, r.status, r.verified_purchase, r.created_at
         FROM reviews r JOIN products p ON p.id = r.product_id
         WHERE ($1 = '' OR r.status = $1)
         ORDER BY (r.status = 'pending') DESC, r.created_at DESC, r.id DESC
         LIMIT 500`,
        [status]
      );
      res.json({ reviews: rows });
    } catch (err) {
      sendRouteError(req, res, "admin_reviews_list", err, "Failed to load reviews.");
    }
  }
);

app.patch(
  "/api/admin/reviews/:id",
  requireAdmin,
  validate({ params: idParamSchema, body: moderateReviewBodySchema }),
  async (req, res) => {
    try {
      const { id } = req.validated.params;
      const { status } = req.validated.body;
      const prev = await pool.query("SELECT status, product_id FROM reviews WHERE id = $1", [id]);
      if (!prev.rows.length) {
        return res.status(404).json({ error: "Review not found." });
      }
      const { rows } = await pool.query(
        "UPDATE reviews SET status = $2, updated_at = NOW() WHERE id = $1 RETURNING *",
        [id, status]
      );
      invalidateCatalogCache();
      await recordAuditLog(pool, {
        admin: req.user,
        ip: req.ip,
        action: "review.moderate",
        entityType: "review",
        entityId: String(id),
        summary: `Set review #${id} to ${status}`,
        changes: {
          status: { from: prev.rows[0].status, to: status },
          product_id: prev.rows[0].product_id,
        },
      });
      res.json({ review: rows[0] });
    } catch (err) {
      sendRouteError(req, res, "admin_review_moderate", err, "Could not update review.");
    }
  }
);

app.use("/api", (req, res) => {
  res.status(404).json({
    error: "API endpoint not found.",
    requestId: req.requestId,
  });
});

if (fs.existsSync(path.join(DIST_DIR, "index.html"))) {
  app.use(express.static(DIST_DIR));
  app.get("/{*splat}", (req, res, next) => {
    if (req.path.startsWith("/api")) return next();
    res.sendFile(path.join(DIST_DIR, "index.html"));
  });
}

app.use(globalErrorHandler);

await initDatabase();
app.listen(PORT, "0.0.0.0", () => {
  console.log(`VIBE.pk PostgreSQL API server running on http://0.0.0.0:${PORT}`);
});
