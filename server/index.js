import "./env.js";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as Sentry from "@sentry/node";
import express from "express";
import multer from "multer";
import { createPaymentsRouter } from "./routes/payments.js";
import { createCardsRouter } from "./routes/cards.js";
import { formatCardForAdmin } from "./cards.js";
import { createSeoRouter, createSpaSeoHandler } from "./routes/seo.js";
import { mapGoogleProductCategory, resolveAbsoluteImageUrl } from "./seo.js";
import { adjustOrderStock, restoreOrderStockOnce } from "./stock.js";
import { resolveCodOtpCode, generateCodVerificationToken, nextFailedAttemptState } from "./cod-otp.js";
import { DUMMY_PRODUCTS, DUMMY_SKU_PREFIX } from "./dummy-products.js";
import {
  INTEGRATION_CATALOG,
  INTEGRATION_MAP,
  encryptSecretsObject,
  decryptSecretsObject,
  formatIntegrationForAdmin,
  loadIntegrationConfig,
  testIntegrationReadiness,
  sendWhatsAppOrderConfirmation,
  verifyWhatsAppWebhookToken,
  verifyWhatsAppWebhookSignature,
  validateIntegrationsEnv,
  sendWhatsAppTextReply,
  classifyCustomerMessage,
  detectCustomerReplyIntent,
  buildCustomerReply,
} from "./integrations.js";
import {
  pool,
  initDatabase,
  queryProducts,
  getProductById,
  getRelatedProducts,
  listProductsForAdmin,
  evaluatePromo,
  redeemPromo,
  formatPromoRow,
  loadPromoRestrictions,
  recordOrderStatusEvent,
  loadOrderTimelines,
  recalculateCustomerScore,
  loadCustomerScoresMap,
  invalidateCatalogCache,
  getCachedEndpoint,
  setCachedEndpoint,
  formatProductRow,
  formatUserRow,
  formatOrderRow,
  formatTrackedOrderRow,
  createUserSession,
  rotateRefreshSession,
  revokeSessionFamily,
  revokeAllUserSessions,
  issueOneTimeAuthToken,
  calculateShippingFee,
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
  sendOrderConfirmationEmail,
  sendOrderStatusEmail,
  queueEmailNonBlocking,
} from "./mailer.js";
import {
  processAndUploadProductImage,
  LOCAL_UPLOADS_DIR,
} from "./storage.js";
import {
  GATEWAY_METHODS,
  createGatewayCheckoutSession,
  verifyGatewayWebhook,
  computeHmacHex,
  getGatewayWebhookSecret,
  isGatewayConfigured,
  paymentWebhookMatchesOrder,
} from "./payments.js";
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
  reviewVoteBodySchema,
  reviewReportBodySchema,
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
  codRequestOtpSchema,
  codVerifyOtpSchema,
  paymentSessionBodySchema,
  cancelOrderBodySchema,
  orderRequestBodySchema,
  adminOrderRequestUpdateSchema,
  shippingQuoteQuerySchema,
  invoiceQuerySchema,
  adminShippingRateCreateSchema,
  adminShippingRateUpdateSchema,
  productVariantCreateSchema,
  productVariantUpdateSchema,
  backInStockBodySchema,
} from "./validation.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, "..", "dist");
const PORT = Number(process.env.PORT || 3001);

if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV || "development",
  });
}

const productImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 5 },
});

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

// Health check before rate-limit / CSRF / session middleware so Docker healthchecks never throttle or hang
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

app.use("/api", corsMiddleware);
app.use("/api", apiBaselineLimiter);
app.use(
  express.json({
    limit: "100kb",
    verify: (req, _res, buf) => {
      req.rawBody = buf.toString("utf8");
    },
  })
);
app.use("/api", csrfMiddleware);
app.use(attachUser);
if (process.env.NODE_ENV !== "production") {
  app.use(
    "/uploads",
    express.static(LOCAL_UPLOADS_DIR, {
      setHeaders: (res) => {
        res.setHeader("X-Content-Type-Options", "nosniff");
      },
    })
  );
}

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
    pay.gateway,
    pay.gateway_session_id,
    pay.webhook_verified,
    pay.refund_amount,
    pay.refund_reason,
    pay.refunded_at,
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
      const cached = getCachedEndpoint("categories");
      if (cached) return res.json(cached);
      const { rows } = await pool.query("SELECT * FROM categories ORDER BY id ASC");
      const payload = { categories: rows };
      setCachedEndpoint("categories", payload);
      res.json(payload);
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

function buildRatingBreakdown(reviews) {
  const counts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  for (const r of reviews || []) {
    const k = Math.min(5, Math.max(1, Math.round(Number(r.rating || 0))));
    if (counts[k] !== undefined) counts[k] += 1;
  }
  const total = reviews ? reviews.length : 0;
  return { total, counts };
}

async function loadApprovedReviews(clientOrPool, productId, viewerUserId = null) {
  const { rows } = await clientOrPool.query(
    `SELECT r.id, r.user_name, r.city, r.rating, r.title, r.comment,
            r.verified_purchase, r.helpful_count, r.created_at,
            rv.vote AS user_vote
     FROM reviews r
     LEFT JOIN review_votes rv
       ON rv.review_id = r.id AND rv.user_id = $2
     WHERE r.product_id = $1 AND r.status = 'approved'
     ORDER BY r.created_at DESC, r.id DESC
     LIMIT 100`,
    [productId, viewerUserId]
  );
  return rows.map((r) => ({
    id: r.id,
    user_name: r.user_name,
    city: r.city,
    rating: r.rating,
    title: r.title || "",
    comment: r.comment,
    verified_purchase: r.verified_purchase,
    helpful_count: Number(r.helpful_count || 0),
    user_vote: r.user_vote != null ? Number(r.user_vote) : 0,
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
      const viewer = await resolveAuthenticatedUser(req);
      const approvedReviews = await loadApprovedReviews(pool, id, viewer?.id || null);
      res.json({
        product,
        reviews: approvedReviews,
        rating_breakdown: buildRatingBreakdown(approvedReviews),
        related_products: await getRelatedProducts(pool, product, 4),
      });
    } catch (err) {
      sendRouteError(req, res, "product_detail", err, "Failed to load product.");
    }
  }
);

app.post(
  "/api/products/:id/back-in-stock",
  newsletterIpLimiter,
  validate({ params: idParamSchema, body: backInStockBodySchema }),
  async (req, res) => {
    try {
      const { id } = req.validated.params;
      const { email, variant_id } = req.validated.body;

      const product = await getProductById(pool, id);
      if (!product || product.status !== "active") {
        return res.status(404).json({ error: "Product not found." });
      }

      if (variant_id) {
        const variant = (product.variants || []).find((v) => v.id === variant_id);
        if (!variant) {
          return res.status(404).json({ error: "Product variant not found." });
        }
        if (variant.stock > 0) {
          return res.status(400).json({ error: "This variant is already in stock." });
        }
      } else if (product.stock > 0) {
        return res.status(400).json({ error: "This product is already in stock." });
      }

      await pool.query(
        `INSERT INTO back_in_stock_alerts (product_id, variant_id, email)
         VALUES ($1, $2, $3)
         ON CONFLICT (product_id, COALESCE(variant_id, 0), LOWER(email))
         WHERE notified_at IS NULL
         DO NOTHING`,
        [id, variant_id || null, email]
      );

      res.status(201).json({
        ok: true,
        message: "We'll email you as soon as this item is back in stock!",
      });
    } catch (err) {
      sendRouteError(req, res, "back_in_stock_signup", err, "Could not save back-in-stock alert.");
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
      const { rating, title, comment } = req.validated.body;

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
             (product_id, user_id, order_id, user_name, city, rating, title, comment, status, verified_purchase)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, TRUE)`,
          [id, req.user.id, orderId, displayName, city, rating, String(title || "").trim(), comment, status]
        );
      } catch (err) {
        if (err?.code === "23505") {
          return res.status(409).json({ error: "You have already reviewed this product." });
        }
        throw err;
      }

      invalidateCatalogCache();
      const updatedReviews = await loadApprovedReviews(pool, id, req.user.id);
      res.status(201).json({
        pending: status === "pending",
        product: await getProductById(pool, id),
        reviews: updatedReviews,
        rating_breakdown: buildRatingBreakdown(updatedReviews),
      });
    } catch (err) {
      sendRouteError(req, res, "product_review_create", err, "Failed to post review.");
    }
  }
);

app.post(
  "/api/reviews/:id/vote",
  reviewIpLimiter,
  requireAuth,
  validate({ params: idParamSchema, body: reviewVoteBodySchema }),
  async (req, res) => {
    const client = await pool.connect();
    try {
      const { id } = req.validated.params;
      const { vote } = req.validated.body;
      await client.query("BEGIN");

      const revRes = await client.query(
        "SELECT id, status FROM reviews WHERE id = $1 FOR UPDATE",
        [id]
      );
      if (!revRes.rows.length || revRes.rows[0].status !== "approved") {
        await client.query("ROLLBACK");
        return res.status(404).json({ error: "Review not found." });
      }

      const existing = await client.query(
        "SELECT vote FROM review_votes WHERE review_id = $1 AND user_id = $2",
        [id, req.user.id]
      );

      let userVote = vote;
      if (existing.rows.length && Number(existing.rows[0].vote) === vote) {
        await client.query(
          "DELETE FROM review_votes WHERE review_id = $1 AND user_id = $2",
          [id, req.user.id]
        );
        userVote = 0;
      } else {
        await client.query(
          `INSERT INTO review_votes (review_id, user_id, vote)
           VALUES ($1, $2, $3)
           ON CONFLICT (review_id, user_id)
           DO UPDATE SET vote = EXCLUDED.vote, created_at = NOW()`,
          [id, req.user.id, vote]
        );
      }

      const countRes = await client.query(
        "SELECT COUNT(*)::int AS cnt FROM review_votes WHERE review_id = $1 AND vote = 1",
        [id]
      );
      const helpfulCount = countRes.rows[0]?.cnt || 0;
      await client.query(
        "UPDATE reviews SET helpful_count = $2, updated_at = NOW() WHERE id = $1",
        [id, helpfulCount]
      );

      await client.query("COMMIT");
      res.json({ review_id: id, helpful_count: helpfulCount, user_vote: userVote });
    } catch (err) {
      await client.query("ROLLBACK");
      sendRouteError(req, res, "review_vote", err, "Could not record vote.");
    } finally {
      client.release();
    }
  }
);

app.post(
  "/api/reviews/:id/report",
  reviewIpLimiter,
  requireAuth,
  validate({ params: idParamSchema, body: reviewReportBodySchema }),
  async (req, res) => {
    try {
      const { id } = req.validated.params;
      const { reason } = req.validated.body;

      const revRes = await pool.query(
        "SELECT id, status FROM reviews WHERE id = $1",
        [id]
      );
      if (!revRes.rows.length || revRes.rows[0].status !== "approved") {
        return res.status(404).json({ error: "Review not found." });
      }

      await pool.query(
        `INSERT INTO review_reports (review_id, user_id, reason, status)
         VALUES ($1, $2, $3, 'open')
         ON CONFLICT (review_id, user_id)
         DO UPDATE SET reason = EXCLUDED.reason, status = 'open', created_at = NOW()`,
        [id, req.user.id, reason]
      );

      res.status(201).json({ ok: true, message: "Report submitted for review." });
    } catch (err) {
      sendRouteError(req, res, "review_report", err, "Could not report review.");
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
      const { code, subtotal, items } = req.validated.body;
      const freshUser = await resolveAuthenticatedUser(req);

      let cartItems = null;
      let authoritativeSubtotal = subtotal;
      if (Array.isArray(items) && items.length > 0) {
        const qtyMap = new Map();
        for (const it of items) {
          const pid = Number(it.id ?? it.product_id);
          const qty = Math.max(1, Math.min(99, Math.floor(Number(it.qty ?? it.quantity ?? 1))));
          qtyMap.set(pid, Math.min(99, (qtyMap.get(pid) || 0) + qty));
        }
        const ids = [...qtyMap.keys()];
        const prodRes = await pool.query(
          "SELECT id, category_id, price FROM products WHERE id = ANY($1::int[]) AND status = 'active'",
          [ids]
        );
        cartItems = prodRes.rows.map((p) => ({
          product_id: Number(p.id),
          category_id: Number(p.category_id),
          line_total: Number(p.price) * qtyMap.get(Number(p.id)),
        }));
        authoritativeSubtotal = cartItems.reduce((s, it) => s + it.line_total, 0);
      }

      const { promo, discount, freeShipping } = await evaluatePromo(
        pool,
        code,
        authoritativeSubtotal,
        {
          userId: freshUser?.id || null,
          email: freshUser?.email_verified ? freshUser.email : "",
          cartItems,
        }
      );
      if (!promo) {
        return res.status(400).json({ error: "Please enter a promo code." });
      }
      res.json({
        promo: {
          code: promo.code,
          type: promo.type,
          value: promo.value,
          min_order: promo.min_order,
          max_discount_amount: promo.max_discount_amount,
          first_order_only: promo.first_order_only,
          free_shipping: promo.free_shipping,
          description: promo.description,
          expires_at: promo.expires_at,
          category_ids: promo.category_ids,
          product_ids: promo.product_ids,
        },
        discount,
        free_shipping: freeShipping,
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
      cod_verification_token,
      promo_code,
      items,
      bucket_ids,
    } = req.validated.body;

    const onlinePaymentMethods = new Set(["safepay", "jazzcash", "easypaisa"]);
    if (String(payment_method).toLowerCase() === "bank") {
      if (process.env.ENABLE_BANK_TRANSFER !== "true") {
        return res.status(400).json({ error: "Bank transfer payments are currently disabled." });
      }
    }
    const normalizedPaymentMethod = String(payment_method).toLowerCase();
    const loadedPaymentGateway = GATEWAY_METHODS.has(normalizedPaymentMethod)
      ? await loadIntegrationConfig(pool, normalizedPaymentMethod)
      : null;
    if (onlinePaymentMethods.has(normalizedPaymentMethod)) {
      const dbEnabledGateway =
        Boolean(loadedPaymentGateway?.enabled) &&
        isGatewayConfigured(normalizedPaymentMethod, loadedPaymentGateway);
      const devSandbox =
        process.env.NODE_ENV === "development" &&
        process.env.ENABLE_ONLINE_PAYMENTS === "true" &&
        process.env.ENABLE_PAYMENT_SANDBOX === "true";
      if (!GATEWAY_METHODS.has(normalizedPaymentMethod) || (!dbEnabledGateway && !devSandbox)) {
        return res.status(400).json({ error: "Selected online payment gateway is currently disabled." });
      }
    }

    let verifiedUser;
    try {
      verifiedUser = await resolveAuthenticatedUser(req);
    } catch (err) {
      return sendRouteError(req, res, "order_user_verify", err, "Could not place order.");
    }

    let selectedSavedCardRef = "";
    const requestedSavedCardId = req.validated.body.saved_card_id;
    if (requestedSavedCardId) {
      if (!verifiedUser) {
        return res.status(401).json({ error: "Sign in to use a saved card." });
      }
      const { rows: cardRows } = await pool.query(
        `SELECT id, brand, last4 FROM user_saved_cards WHERE id = $1 AND user_id = $2 LIMIT 1`,
        [requestedSavedCardId, verifiedUser.id]
      );
      if (!cardRows.length) {
        return res.status(400).json({ error: "Selected saved card was not found on your account." });
      }
      selectedSavedCardRef = `${cardRows[0].brand} •••• ${cardRows[0].last4}`;
    }

    // Merge quantities by (product_id, variant_id || 0)
    const qtyByKey = new Map();
    for (const raw of items) {
      const pid = Number(raw.id ?? raw.product_id);
      const vid = raw.variant_id ? Number(raw.variant_id) : 0;
      const qty = Math.floor(Number(raw.qty ?? raw.quantity));
      if (!Number.isInteger(pid) || pid <= 0 || !Number.isInteger(qty) || qty <= 0) {
        return res.status(400).json({ error: "Invalid product or quantity in cart." });
      }
      const key = `${pid}:${vid}`;
      const prevEntry = qtyByKey.get(key) || { product_id: pid, variant_id: vid, qty: 0 };
      const nextTotalQty = prevEntry.qty + qty;
      if (nextTotalQty > 99) {
        return res.status(400).json({ error: "Quantity cannot exceed 99 units per product." });
      }
      qtyByKey.set(key, { product_id: pid, variant_id: vid, qty: nextTotalQty });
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

    const baseEntries = [...qtyByKey.values()].filter((e) => e.variant_id === 0);
    const variantEntries = [...qtyByKey.values()].filter((e) => e.variant_id > 0);
    const productIds = baseEntries.map((e) => e.product_id);
    const quantities = baseEntries.map((e) => e.qty);
    const variantIds = variantEntries.map((e) => e.variant_id);
    const variantProductIds = variantEntries.map((e) => e.product_id);
    const variantQuantities = variantEntries.map((e) => e.qty);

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
            [...qtyByKey.entries()].sort((x, y) => x[0].localeCompare(y[0])),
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

      let codPhoneVerified = false;
      if (payment_method === "cod") {
        const phoneNorm = normalizePhone(phone);
        if (!phoneNorm || !cod_verification_token) {
          throw new AppError(
            400,
            "Please verify your phone number via OTP before placing a Cash on Delivery order."
          );
        }
        const tokenHash = sha256Hex(cod_verification_token);
        const otpRow = await client.query(
          `UPDATE cod_phone_verifications
           SET consumed_at = NOW()
           WHERE phone_normalized = $1
             AND verification_token_hash = $2
             AND verified_at IS NOT NULL
             AND consumed_at IS NULL
             AND expires_at > NOW()
           RETURNING id`,
          [phoneNorm, tokenHash]
        );
        if (!otpRow.rows.length) {
          throw new AppError(
            400,
            "COD phone verification expired or invalid. Please verify your phone number again."
          );
        }
        codPhoneVerified = true;
      }

      // 1a. Atomically lock & decrement base product stock in ONE bulk parameterized query.
      // Guarded by BOTH `p.stock >= req.qty` AND DB constraint `CHECK (stock >= 0)`.
      let baseStockRows = [];
      if (productIds.length > 0) {
        const stockRes = await client.query(
          `UPDATE products p
           SET stock = p.stock - req.qty,
               updated_at = NOW()
           FROM UNNEST($1::int[], $2::int[]) AS req(product_id, qty)
           WHERE p.id = req.product_id
             AND p.status = 'active'
             AND p.stock >= req.qty
           RETURNING p.id, p.category_id, p.sku, p.name, p.price, p.stock, p.weight_grams, p.attributes`,
          [productIds, quantities]
        );
        baseStockRows = stockRes.rows;
        if (baseStockRows.length !== productIds.length) {
          const checkRes = await client.query(
            "SELECT id, name, stock, status FROM products WHERE id = ANY($1::int[])",
            [productIds]
          );
          const byId = new Map(checkRes.rows.map((r) => [r.id, r]));
          for (const entry of baseEntries) {
            const row = byId.get(entry.product_id);
            if (!row || row.status !== "active") {
              throw new AppError(400, "One of the items in your bag is no longer available.");
            }
            if (row.stock < entry.qty) {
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
      }

      // 1b. Atomically lock & decrement variant stock in ONE bulk parameterized query.
      let variantStockRows = [];
      if (variantIds.length > 0) {
        const varStockRes = await client.query(
          `UPDATE product_variants v
           SET stock = v.stock - req.qty,
               updated_at = NOW()
           FROM UNNEST($1::int[], $2::int[], $3::int[]) AS req(variant_id, product_id, qty),
                products p
           WHERE v.id = req.variant_id
             AND v.product_id = req.product_id
             AND p.id = v.product_id
             AND p.status = 'active'
             AND v.active = TRUE
             AND v.stock >= req.qty
           RETURNING v.id AS variant_id, v.product_id, p.category_id, v.sku AS variant_sku, v.size, v.color,
                     v.price AS variant_price, p.name, p.weight_grams, p.attributes`,
          [variantIds, variantProductIds, variantQuantities]
        );
        variantStockRows = varStockRes.rows;
        if (variantStockRows.length !== variantIds.length) {
          const checkVar = await client.query(
            `SELECT v.id, v.stock, v.active, v.size, v.color, p.name, p.status
             FROM product_variants v
             JOIN products p ON p.id = v.product_id
             WHERE v.id = ANY($1::int[])`,
            [variantIds]
          );
          const byVarId = new Map(checkVar.rows.map((r) => [r.id, r]));
          for (const entry of variantEntries) {
            const row = byVarId.get(entry.variant_id);
            if (!row || row.status !== "active" || !row.active) {
              throw new AppError(400, "One of the selected variants is no longer available.");
            }
            const label = [row.size, row.color].filter(Boolean).join(" / ");
            if (row.stock < entry.qty) {
              throw new AppError(
                400,
                row.stock === 0
                  ? `"${row.name}" (${label}) is out of stock.`
                  : `Only ${row.stock} unit(s) of "${row.name}" (${label}) left in stock.`
              );
            }
          }
          throw new AppError(400, "Insufficient stock for one or more selected variants.");
        }
      }

      // Build purchase-time line items using authoritative integer DB prices
      let subtotal = 0;
      let totalWeightGrams = 0;
      const itemIds = [];
      const itemVariantIds = [];
      const itemQtys = [];
      const itemUnitPrices = [];
      const itemLineTotals = [];
      const itemSnapshots = [];

      for (const prod of baseStockRows) {
        const qty = qtyByKey.get(`${prod.id}:0`).qty;
        const unitPrice = Number(prod.price); // Integer PKR at purchase time
        const lineTotal = unitPrice * qty;
        subtotal += lineTotal;
        totalWeightGrams += Number(prod.weight_grams ?? 500) * qty;

        const attrs = prod.attributes || {};
        itemIds.push(prod.id);
        itemVariantIds.push(null);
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

      for (const vr of variantStockRows) {
        const qty = qtyByKey.get(`${vr.product_id}:${vr.variant_id}`).qty;
        const unitPrice = Number(vr.variant_price); // Integer PKR at purchase time
        const lineTotal = unitPrice * qty;
        subtotal += lineTotal;
        totalWeightGrams += Number(vr.weight_grams ?? 500) * qty;

        const attrs = vr.attributes || {};
        itemIds.push(vr.product_id);
        itemVariantIds.push(vr.variant_id);
        itemQtys.push(qty);
        itemUnitPrices.push(unitPrice);
        itemLineTotals.push(lineTotal);
        itemSnapshots.push(
          JSON.stringify({
            name: vr.name,
            sku: vr.variant_sku,
            variant_id: vr.variant_id,
            variant_size: vr.size || "",
            variant_color: vr.color || "",
            emoji: attrs.emoji || "✨",
            image_url: attrs.image_url || "",
            color: attrs.color || "bg-[#F1E7FF]",
          })
        );
      }

      const promoCartItems = [
        ...baseStockRows.map((prod) => ({
          product_id: Number(prod.id),
          category_id: Number(prod.category_id),
          line_total: Number(prod.price) * qtyByKey.get(`${prod.id}:0`).qty,
        })),
        ...variantStockRows.map((vr) => ({
          product_id: Number(vr.product_id),
          category_id: Number(vr.category_id),
          line_total: Number(vr.variant_price) * qtyByKey.get(`${vr.product_id}:${vr.variant_id}`).qty,
        })),
      ];
      const { promo, discount, freeShipping } = await evaluatePromo(
        client,
        promo_code,
        subtotal,
        {
          userId: verifiedUser?.id || null,
          email,
          cartItems: promoCartItems,
          lock: true,
        }
      );
      // Server-side verification for any applied Bucket / Bundle deals
      let bucketDiscount = 0;
      let bucketDeliveryFee = null;
      const appliedBucketNames = [];
      if (Array.isArray(bucket_ids) && bucket_ids.length > 0) {
        const uniqueBucketIds = [...new Set(bucket_ids.map(Number).filter((n) => Number.isInteger(n) && n > 0))];
        if (uniqueBucketIds.length > 0) {
          const matchedBuckets = await loadHydratedBuckets(client, { onlyActive: true, ids: uniqueBucketIds });
          const availQtyByProduct = new Map();
          for (const entry of qtyByKey.values()) {
            availQtyByProduct.set(
              entry.product_id,
              (availQtyByProduct.get(entry.product_id) || 0) + entry.qty
            );
          }
          for (const bucket of matchedBuckets) {
            if (!bucket.items.length) continue;
            const hasAll = bucket.items.every(
              (bi) => (availQtyByProduct.get(bi.product_id) || 0) >= bi.quantity
            );
            if (!hasAll) continue;
            for (const bi of bucket.items) {
              availQtyByProduct.set(
                bi.product_id,
                (availQtyByProduct.get(bi.product_id) || 0) - bi.quantity
              );
            }
            if (bucket.savings > 0) {
              bucketDiscount += bucket.savings;
            }
            if (bucket.delivery_fee !== null && bucket.delivery_fee !== undefined) {
              bucketDeliveryFee =
                bucketDeliveryFee === null
                  ? Number(bucket.delivery_fee)
                  : Math.min(bucketDeliveryFee, Number(bucket.delivery_fee));
            }
            appliedBucketNames.push(bucket.name);
          }
        }
      }

      const shippingQuote = await calculateShippingFee(client, {
        city,
        totalWeightGrams,
        subtotal,
      });
      const totalDiscount = Math.min(subtotal, discount + bucketDiscount);
      const deliveryFee = freeShipping
        ? 0
        : bucketDeliveryFee !== null
          ? Math.min(shippingQuote.fee, bucketDeliveryFee)
          : shippingQuote.fee;
      const totalAmount = Math.max(0, subtotal - totalDiscount) + deliveryFee;

      const shippingSnapshot = {
        first_name,
        last_name,
        email,
        phone,
        street_address,
        city,
        postal_code,
        notes,
        ...(appliedBucketNames.length ? { buckets: appliedBucketNames } : {}),
      };

      // 2. Insert order row with generated VIBE-XXXX order_number in ONE query
      const orderRes = await client.query(
        `WITH next_id AS (SELECT nextval(pg_get_serial_sequence('orders', 'id')) AS id)
         INSERT INTO orders (
           id, order_number, user_id, status,
           subtotal_amount, discount_amount, delivery_fee, total_amount,
           promo_code, shipping_address, cod_phone_verified,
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
           $8,
           $9, $10, $11
         FROM next_id
         RETURNING *`,
        [
          verifiedUser?.id || null,
          subtotal,
          totalDiscount,
          deliveryFee,
          totalAmount,
          promo ? promo.code : "",
          JSON.stringify(shippingSnapshot),
          codPhoneVerified,
          idemScope,
          idemKey,
          idemHash,
        ]
      );
      const createdOrder = orderRes.rows[0];
      await recordOrderStatusEvent(client, {
        orderId: createdOrder.id,
        status: createdOrder.status || "pending",
        note: "Order placed",
        actorType: verifiedUser ? "customer" : "system",
        actorId: verifiedUser?.id || null,
      });
      await recalculateCustomerScore(client, {
        userId: verifiedUser?.id || null,
        email: shippingSnapshot.email || "",
        phone: shippingSnapshot.phone || "",
      });

      // 3. Bulk-insert all order_items (saving purchase-time unit_price & variant_id) in ONE query
      const insertedItemsRes = await client.query(
        `INSERT INTO order_items (
           order_id, product_id, variant_id, quantity, unit_price, line_total, product_snapshot
         )
         SELECT $1, u.product_id, u.variant_id, u.qty, u.unit_price, u.line_total, u.snap::jsonb
         FROM UNNEST($2::int[], $3::int[], $4::int[], $5::int[], $6::int[], $7::text[])
           AS u(product_id, variant_id, qty, unit_price, line_total, snap)
         RETURNING *`,
        [
          createdOrder.id,
          itemIds,
          itemVariantIds,
          itemQtys,
          itemUnitPrices,
          itemLineTotals,
          itemSnapshots,
        ]
      );

      // 4. Insert payment record into normalized payments table
      const gatewayName = GATEWAY_METHODS.has(payment_method)
        ? payment_method
        : "";
      const paymentRes = await client.query(
        `INSERT INTO payments (order_id, method, status, amount, transaction_ref, gateway)
         VALUES ($1, $2, 'pending', $3, $4, $5)
         RETURNING *`,
        [
          createdOrder.id,
          payment_method,
          totalAmount,
          payment_reference || selectedSavedCardRef,
          gatewayName,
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

      let paymentSession = null;
      if (GATEWAY_METHODS.has(payment_method)) {
        try {
          paymentSession = await createGatewayCheckoutSession({
            order: createdOrder,
            method: payment_method,
            loadedConfig: loadedPaymentGateway,
          });
          await pool.query(
            `UPDATE payments
             SET gateway_session_id = $1, updated_at = NOW()
             WHERE order_id = $2`,
            [paymentSession.sessionId, createdOrder.id]
          );
        } catch (gwErr) {
          logServerError(req, "payment_session_create", gwErr);
        }
      }

      const formatted = formatOrderRow({
        ...createdOrder,
        payment_method: paymentRes.rows[0].method,
        payment_status: paymentRes.rows[0].status,
        transaction_ref: paymentRes.rows[0].transaction_ref,
        gateway: paymentRes.rows[0].gateway,
        gateway_session_id: paymentSession?.sessionId || "",
        items: insertedItemsRes.rows,
      });

      queueEmailNonBlocking(() =>
        sendOrderConfirmationEmail({ to: email, order: formatted })
      );

      res.status(201).json({ order: formatted, payment_session: paymentSession });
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
      const timelines = await loadOrderTimelines(pool, rows.map((r) => r.id));
      res.json({
        orders: rows.map((r) => ({
          ...formatOrderRow(r),
          timeline: timelines.get(r.id) || [],
        })),
      });
    } catch (err) {
      sendRouteError(req, res, "orders_mine", err, "Failed to load order history.");
    }
  }
);

app.get(
  "/api/orders/track",
  trackIpLimiter,
  validate({ query: trackOrderQuerySchema }),
  async (req, res) => {
    try {
      const { email, phone } = req.validated.query;
      if (!email && !phone) {
        return res.status(400).json({
          error: "Please enter an Order Number / Tracking ID or your Checkout Email / Phone.",
        });
      }

      const notFoundMsg = "No order found matching that checkout contact.";
      let rows = [];
      if (email) {
        const result = await pool.query(
          `${HYDRATED_ORDERS_BASE_SQL}
           WHERE LOWER(COALESCE(o.shipping_address->>'email', '')) = $1
           GROUP BY o.id, pay.id
           ORDER BY o.id DESC
           LIMIT 1`,
          [email]
        );
        rows = result.rows;
      } else if (phone) {
        const inputPhoneNorm = normalizePhone(phone);
        if (!inputPhoneNorm) {
          return res.status(400).json({ error: "Please enter a valid phone number." });
        }
        const recentRes = await pool.query(
          `${HYDRATED_ORDERS_BASE_SQL}
           GROUP BY o.id, pay.id
           ORDER BY o.id DESC
           LIMIT 200`
        );
        const match = recentRes.rows.find(
          (r) => normalizePhone(String(r.shipping_address?.phone || "")) === inputPhoneNorm
        );
        if (match) rows = [match];
      }

      if (!rows.length) {
        return res.status(404).json({ error: notFoundMsg });
      }

      const row = rows[0];
      const timelines = await loadOrderTimelines(pool, [row.id]);
      res.json({
        order: {
          ...formatTrackedOrderRow(row),
          timeline: timelines.get(row.id) || [],
        },
      });
    } catch (err) {
      sendRouteError(req, res, "orders_track_contact", err, "Could not look up order status.");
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
            OR UPPER(COALESCE(o.tracking_number, '')) = $1
         GROUP BY o.id, pay.id
         ORDER BY o.id DESC
         LIMIT 1`,
        [orderNumber]
      );

      const notFoundMsg = email || phone
        ? "No order found matching that order number / tracking ID and checkout contact."
        : "No order found matching that order number or tracking ID.";

      if (!rows.length) {
        return res.status(404).json({ error: notFoundMsg });
      }

      const row = rows[0];
      if (email || phone) {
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
      }

      const timelines = await loadOrderTimelines(pool, [row.id]);
      res.json({
        order: {
          ...formatTrackedOrderRow(row),
          timeline: timelines.get(row.id) || [],
        },
      });
    } catch (err) {
      sendRouteError(req, res, "orders_track", err, "Could not look up order status.");
    }
  }
);

// ================= SHIPPING QUOTE & COD PHONE OTP =================
app.get(
  "/api/shipping/quote",
  validate({ query: shippingQuoteQuerySchema }),
  async (req, res) => {
    try {
      const { city, weightGrams, subtotal } = req.validated.query;
      const quote = await calculateShippingFee(pool, {
        city,
        totalWeightGrams: weightGrams,
        subtotal,
      });
      res.json({ quote });
    } catch (err) {
      sendRouteError(req, res, "shipping_quote", err, "Failed to calculate shipping fee.");
    }
  }
);

app.post(
  "/api/checkout/cod/request-otp",
  orderIpLimiter,
  validate({ body: codRequestOtpSchema }),
  async (req, res) => {
    const client = await pool.connect();
    try {
      const { phone } = req.validated.body;
      const phoneNorm = normalizePhone(phone);
      if (!phoneNorm || phoneNorm.length < 7) {
        client.release();
        return res.status(400).json({ error: "Please enter a valid Pakistani phone number." });
      }

      await client.query("BEGIN");
      await client.query(
        `INSERT INTO cod_phone_controls (phone_normalized) VALUES ($1)
         ON CONFLICT (phone_normalized) DO NOTHING`,
        [phoneNorm]
      );
      const controlRes = await client.query(
        "SELECT * FROM cod_phone_controls WHERE phone_normalized = $1 FOR UPDATE",
        [phoneNorm]
      );
      const control = controlRes.rows[0];
      const now = new Date();
      if (control.locked_until && new Date(control.locked_until) > now) {
        await client.query("ROLLBACK");
        client.release();
        return res.status(429).json({ error: "Too many failed attempts for this phone. Please try again later." });
      }
      const cooldownMs = Number(process.env.COD_OTP_COOLDOWN_SECONDS || 60) * 1000;
      if (control.last_request_at && now.getTime() - new Date(control.last_request_at).getTime() < cooldownMs) {
        await client.query("ROLLBACK");
        client.release();
        return res.status(429).json({ error: "Please wait before requesting another code." });
      }
      const requestWindowStart =
        now.getTime() - new Date(control.request_window_started_at).getTime() > 15 * 60_000
          ? now
          : new Date(control.request_window_started_at);
      const requestCount =
        requestWindowStart.getTime() === new Date(control.request_window_started_at).getTime()
          ? Number(control.request_count)
          : 0;
      const requestLimit = Number(process.env.COD_OTP_REQUEST_LIMIT || 3);
      if (requestCount >= requestLimit) {
        await client.query("ROLLBACK");
        client.release();
        return res.status(429).json({ error: "Too many OTP requests for this phone. Please try again later." });
      }

      const waConfig = await loadIntegrationConfig(pool, "meta_whatsapp");
      const whatsappLive = Boolean(
        waConfig &&
          waConfig.enabled &&
          waConfig.mode === "live" &&
          waConfig.config?.phone_number_id &&
          waConfig.secrets?.access_token
      );
      const smsWebhook = (process.env.SMS_WEBHOOK_URL || "").trim();
      const hasLiveChannel = whatsappLive || Boolean(smsWebhook);

      const otp = resolveCodOtpCode({ hasLiveChannel });
      const otpHash = sha256Hex(`${phoneNorm}:${otp}`);
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

      await client.query(
        `INSERT INTO cod_phone_verifications (phone_normalized, otp_hash, expires_at)
         VALUES ($1, $2, $3)`,
        [phoneNorm, otpHash, expiresAt]
      );
      await client.query(
        `UPDATE cod_phone_controls
         SET request_window_started_at = $2,
             request_count = $3,
             last_request_at = $4,
             updated_at = NOW()
         WHERE phone_normalized = $1`,
        [phoneNorm, requestWindowStart, requestCount + 1, now]
      );
      await client.query("COMMIT");
      client.release();

      const otpMessage = `Your Vibe It COD verification code is ${otp}. Valid for 10 minutes.`;
      if (whatsappLive) {
        try {
          await sendWhatsAppTextReply(pool, { phone: phoneNorm, message: otpMessage });
        } catch (waErr) {
          logServerError(req, "cod_whatsapp_dispatch", waErr);
        }
      } else if (smsWebhook) {
        try {
          await fetch(smsWebhook, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              phone: phoneNorm,
              message: otpMessage,
            }),
          });
        } catch (smsErr) {
          logServerError(req, "cod_sms_dispatch", smsErr);
        }
      } else if (process.env.NODE_ENV === "development") {
        console.log(
          JSON.stringify({
            level: "info",
            context: "dev_cod_otp",
            phone: phoneNorm,
            otp,
            timestamp: new Date().toISOString(),
          })
        );
      }

      res.json({
        ok: true,
        channel: whatsappLive ? "whatsapp" : smsWebhook ? "sms" : "default",
        message: whatsappLive
          ? "Verification code sent to your WhatsApp."
          : smsWebhook
            ? "Verification code sent to your phone."
            : "Verification code ready. Enter 123456 to continue.",
        ...(!hasLiveChannel && process.env.NODE_ENV === "development" ? { dev_otp: otp } : {}),
      });
    } catch (err) {
      try { await client.query("ROLLBACK"); } catch {}
      client.release();
      sendRouteError(req, res, "cod_request_otp", err, "Could not send verification code.");
    }
  }
);

app.post(
  "/api/checkout/cod/verify-otp",
  orderIpLimiter,
  validate({ body: codVerifyOtpSchema }),
  async (req, res) => {
    try {
      const { phone, otp } = req.validated.body;
      const phoneNorm = normalizePhone(phone);
      if (!phoneNorm) {
        return res.status(400).json({ error: "Invalid phone number." });
      }
      const phoneControl = await pool.query(
        "SELECT locked_until FROM cod_phone_controls WHERE phone_normalized = $1",
        [phoneNorm]
      );
      if (
        phoneControl.rows[0]?.locked_until &&
        new Date(phoneControl.rows[0].locked_until) > new Date()
      ) {
        return res.status(429).json({ error: "Too many failed attempts for this phone. Please try again later." });
      }

      const { rows } = await pool.query(
        `SELECT *
         FROM cod_phone_verifications
         WHERE phone_normalized = $1
           AND consumed_at IS NULL
           AND expires_at > NOW()
         ORDER BY id DESC
         LIMIT 1`,
        [phoneNorm]
      );

      if (!rows.length) {
        return res.status(400).json({ error: "Verification code expired. Please request a new code." });
      }

      const rec = rows[0];
      if (rec.attempts >= 5) {
        return res.status(429).json({ error: "Too many failed attempts. Request a new code." });
      }

      const expectedHash = sha256Hex(`${phoneNorm}:${otp}`);
      if (rec.otp_hash !== expectedHash) {
        const controlRes = await pool.query(
          "SELECT * FROM cod_phone_controls WHERE phone_normalized = $1",
          [phoneNorm]
        );
        const control = controlRes.rows[0];
        const now = new Date();
        const nextState = nextFailedAttemptState(
          control,
          now,
          Number(process.env.COD_OTP_FAILED_LIMIT || 5)
        );
        await pool.query(
          `INSERT INTO cod_phone_controls (
             phone_normalized, failed_window_started_at, failed_attempts, locked_until, updated_at
           ) VALUES ($1, $2, $3, $4, NOW())
           ON CONFLICT (phone_normalized) DO UPDATE SET
             failed_window_started_at = EXCLUDED.failed_window_started_at,
             failed_attempts = EXCLUDED.failed_attempts,
             locked_until = COALESCE(EXCLUDED.locked_until, cod_phone_controls.locked_until),
             updated_at = NOW()`,
          [phoneNorm, nextState.failedWindowStartedAt, nextState.failedAttempts, nextState.lockedUntil]
        );
        await pool.query(
          `UPDATE cod_phone_verifications SET attempts = attempts + 1 WHERE id = $1`,
          [rec.id]
        );
        return res.status(400).json({ error: "Incorrect verification code." });
      }

      const rawToken = generateCodVerificationToken();
      const tokenHash = sha256Hex(rawToken);
      const tokenExpiry = new Date(Date.now() + 20 * 60 * 1000);

      await pool.query(
        `UPDATE cod_phone_verifications
         SET verified_at = NOW(),
             verification_token_hash = $1,
             expires_at = $2
         WHERE id = $3`,
        [tokenHash, tokenExpiry, rec.id]
      );

      res.json({ ok: true, cod_verification_token: rawToken });
    } catch (err) {
      sendRouteError(req, res, "cod_verify_otp", err, "Could not verify phone number.");
    }
  }
);

// ================= PAYMENT GATEWAY SESSIONS & SIGNED WEBHOOKS =================
app.use(
  createPaymentsRouter({
    pool,
    orderIpLimiter,
    validate,
    paymentSessionBodySchema,
    resolveAuthenticatedUser,
    HYDRATED_ORDERS_BASE_SQL,
    normalizePhone,
    GATEWAY_METHODS,
    formatOrderRow,
    loadIntegrationConfig,
    createGatewayCheckoutSession,
    verifyGatewayWebhook,
    isGatewayConfigured,
    getGatewayWebhookSecret,
    computeHmacHex,
    paymentWebhookMatchesOrder,
    recordAuditLog,
    recordOrderStatusEvent,
    queueEmailNonBlocking,
    sendOrderStatusEmail,
    sendRouteError,
    AppError,
  })
);

app.use(
  createCardsRouter({
    pool,
    requireAuth,
    sendRouteError,
  })
);

// ================= CUSTOMER CANCEL, REFUND REQUESTS & INVOICE =================
async function resolveOrderForCustomer(orderNumber, req, contact = {}) {
  const verifiedUser = await resolveAuthenticatedUser(req);
  const { rows } = await pool.query(
    `${HYDRATED_ORDERS_BASE_SQL}
     WHERE UPPER(o.order_number) = $1
     GROUP BY o.id, pay.id
     LIMIT 1`,
    [String(orderNumber || "").toUpperCase()]
  );
  if (!rows.length) return { errorStatus: 404, error: "Order not found." };

  const row = rows[0];
  const addr = row.shipping_address || {};
  const isAdmin = verifiedUser?.role === "admin";
  const isUserOwner =
    verifiedUser &&
    (row.user_id === verifiedUser.id ||
      (verifiedUser.email_verified &&
        row.user_id === null &&
        String(addr.email || "").toLowerCase() === verifiedUser.email.toLowerCase()));
  const emailMatch =
    contact.email &&
    String(addr.email || "").trim().toLowerCase() === contact.email.trim().toLowerCase();
  const phoneMatch =
    contact.phone &&
    normalizePhone(addr.phone || "") &&
    normalizePhone(addr.phone || "") === normalizePhone(contact.phone);

  if (!isAdmin && !isUserOwner && !emailMatch && !phoneMatch) {
    return { errorStatus: 403, error: "Not authorized to access this order." };
  }
  return { row, verifiedUser };
}

app.post(
  "/api/orders/:orderNumber/cancel",
  orderIpLimiter,
  validate({ params: trackOrderParamsSchema, body: cancelOrderBodySchema }),
  async (req, res) => {
    const { orderNumber } = req.validated.params;
    const { reason, email, phone } = req.validated.body;

    const access = await resolveOrderForCustomer(orderNumber, req, { email, phone });
    if (access.error) {
      return res.status(access.errorStatus).json({ error: access.error });
    }
    const order = access.row;

    if (!["pending", "confirmed"].includes(order.status)) {
      return res.status(400).json({
        error: `Order is already "${order.status}". Please submit a cancel/refund request instead.`,
      });
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const curRes = await client.query(
        `SELECT * FROM orders WHERE id = $1 FOR UPDATE`,
        [order.id]
      );
      const locked = curRes.rows[0];
      if (!["pending", "confirmed"].includes(locked.status)) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "Order can no longer be cancelled directly." });
      }

      if (!locked.stock_restored) {
        await restoreOrderStockOnce(client, locked.id, locked.stock_restored);
      }

      await client.query(
        `UPDATE orders
         SET status = 'cancelled',
             stock_restored = TRUE,
             cancel_reason = $1,
             cancelled_at = NOW(),
             updated_at = NOW()
         WHERE id = $2`,
        [reason || "Cancelled by customer", locked.id]
      );

      await recordOrderStatusEvent(client, {
        orderId: locked.id,
        status: "cancelled",
        note: reason || "Cancelled by customer",
        actorType: "customer",
        actorId: locked.user_id || null,
      });
      await recalculateCustomerScore(client, {
        userId: locked.user_id || null,
        email: locked.shipping_address?.email || "",
        phone: locked.shipping_address?.phone || "",
      });

      await client.query("COMMIT");
      invalidateCatalogCache();

      const refreshed = await pool.query(
        `${HYDRATED_ORDERS_BASE_SQL} WHERE o.id = $1 GROUP BY o.id, pay.id`,
        [locked.id]
      );
      const formatted = formatOrderRow(refreshed.rows[0]);
      queueEmailNonBlocking(() =>
        sendOrderStatusEmail({
          to: formatted.email,
          order: formatted,
          nextStatus: "cancelled",
          note: reason,
        })
      );

      res.json({ order: formatted });
    } catch (err) {
      await client.query("ROLLBACK");
      sendRouteError(req, res, "order_customer_cancel", err, "Could not cancel order.");
    } finally {
      client.release();
    }
  }
);

app.post(
  "/api/orders/:orderNumber/requests",
  orderIpLimiter,
  validate({ params: trackOrderParamsSchema, body: orderRequestBodySchema }),
  async (req, res) => {
    try {
      const { orderNumber } = req.validated.params;
      const { request_type, reason, email, phone } = req.validated.body;

      const access = await resolveOrderForCustomer(orderNumber, req, { email, phone });
      if (access.error) {
        return res.status(access.errorStatus).json({ error: access.error });
      }

      const existing = await pool.query(
        `SELECT id FROM order_requests
         WHERE order_id = $1 AND request_type = $2 AND status = 'pending'`,
        [access.row.id, request_type]
      );
      if (existing.rows.length) {
        return res.status(409).json({
          error: `A pending ${request_type} request already exists for this order.`,
        });
      }

      const { rows } = await pool.query(
        `INSERT INTO order_requests (order_id, user_id, request_type, reason)
         VALUES ($1, $2, $3, $4)
         RETURNING *`,
        [access.row.id, access.verifiedUser?.id || null, request_type, reason]
      );

      res.status(201).json({ request: rows[0] });
    } catch (err) {
      sendRouteError(req, res, "order_request_create", err, "Could not submit request.");
    }
  }
);

app.get(
  "/api/orders/:orderNumber/invoice",
  validate({ params: trackOrderParamsSchema, query: invoiceQuerySchema }),
  async (req, res) => {
    try {
      const { orderNumber } = req.validated.params;
      const { email, phone } = req.validated.query || {};

      const access = await resolveOrderForCustomer(orderNumber, req, { email, phone });
      if (access.error) {
        return res.status(access.errorStatus).json({ error: access.error });
      }

      res.json({
        invoice: {
          ...formatOrderRow(access.row),
          store_name: process.env.STORE_NAME || "Vibe It",
          store_email: process.env.STORE_RETURN_EMAIL || "hello@vibeit.pk",
          ship_from: {
            name: process.env.STORE_RETURN_NAME || "Vibe It Retail",
            address: process.env.STORE_RETURN_ADDRESS || "Gulberg III, Main Boulevard",
            city: process.env.STORE_RETURN_CITY || "Lahore, Pakistan",
            phone: process.env.STORE_RETURN_PHONE || "+92 300 8423000",
            email: process.env.STORE_RETURN_EMAIL || "hello@vibeit.pk",
          },
          currency: "PKR",
        },
      });
    } catch (err) {
      sendRouteError(req, res, "order_invoice", err, "Could not load invoice.");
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

app.post(
  "/api/admin/dummy-products/import",
  requireAdmin,
  validate({ body: emptyBodySchema }),
  async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const categoryCache = new Map();
      let imported = 0;

      for (const item of DUMMY_PRODUCTS) {
        let categoryId = categoryCache.get(item.category);
        if (!categoryId) {
          categoryId = await resolveCategoryId(client, item.category);
          categoryCache.set(item.category, categoryId);
        }
        const attributes = {
          emoji: item.emoji || "✨",
          image_url: item.image_url || "",
          tag: String(item.tag || "NEW DROP").toUpperCase(),
          color: item.color || "bg-[#F1E7FF]",
          featured: Boolean(item.featured),
          rating: Number(item.rating ?? 4.8),
        };
        const result = await client.query(
          `INSERT INTO products (
             category_id, sku, name, description, price, compare_at_price, stock, status, attributes
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'active', $8::jsonb)
           ON CONFLICT (sku) DO NOTHING
           RETURNING id`,
          [
            categoryId,
            item.sku,
            item.name,
            item.description,
            item.price,
            Math.max(item.price, item.was ?? item.price),
            item.stock,
            JSON.stringify(attributes),
          ]
        );
        if (result.rowCount > 0) imported += 1;
      }

      const reactivatedRes = await client.query(
        `UPDATE products
         SET status = 'active', updated_at = NOW()
         WHERE sku LIKE $1 AND status != 'active'
         RETURNING id`,
        [`${DUMMY_SKU_PREFIX}%`]
      );
      const reactivated = reactivatedRes.rowCount || 0;

      await recordAuditLog(client, {
        admin: req.user,
        ip: req.ip,
        action: "product.dummy_import",
        entityType: "product",
        entityId: "dummy-batch",
        summary: `Imported ${imported} dummy product(s)${reactivated ? ` and reactivated ${reactivated}` : ""} across ${categoryCache.size} categories`,
        changes: { imported, reactivated, total_template: DUMMY_PRODUCTS.length },
      });

      await client.query("COMMIT");
      invalidateCatalogCache();

      res.json({
        ok: true,
        imported,
        reactivated,
        totalTemplate: DUMMY_PRODUCTS.length,
        categories: categoryCache.size,
      });
    } catch (err) {
      await client.query("ROLLBACK");
      sendRouteError(req, res, "admin_dummy_import", err, "Could not import dummy products.");
    } finally {
      client.release();
    }
  }
);

app.delete(
  "/api/admin/dummy-products",
  requireAdmin,
  validate({ query: emptyQuerySchema }),
  async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const pattern = `${DUMMY_SKU_PREFIX}%`;

      const deletedRes = await client.query(
        `DELETE FROM products
         WHERE sku LIKE $1
           AND id NOT IN (
             SELECT DISTINCT product_id FROM order_items WHERE product_id IS NOT NULL
           )
         RETURNING id`,
        [pattern]
      );
      const removed = deletedRes.rowCount || 0;

      const archivedRes = await client.query(
        `UPDATE products
         SET status = 'archived', updated_at = NOW()
         WHERE sku LIKE $1 AND status != 'archived'
         RETURNING id`,
        [pattern]
      );
      const archived = archivedRes.rowCount || 0;

      await recordAuditLog(client, {
        admin: req.user,
        ip: req.ip,
        action: "product.dummy_remove",
        entityType: "product",
        entityId: "dummy-batch",
        summary: `Removed ${removed} dummy product(s)${archived ? ` and archived ${archived} linked to orders` : ""}`,
        changes: { removed, archived },
      });

      await client.query("COMMIT");
      invalidateCatalogCache();

      res.json({ ok: true, removed, archived });
    } catch (err) {
      await client.query("ROLLBACK");
      sendRouteError(req, res, "admin_dummy_remove", err, "Could not remove dummy products.");
    } finally {
      client.release();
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
           category_id, sku, name, description, price, compare_at_price, stock, status, attributes,
           meta_title, meta_description, meta_keywords
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12)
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
          String(b.meta_title || "").trim(),
          String(b.meta_description || "").trim(),
          String(b.meta_keywords || "").trim(),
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
      const nextMetaTitle = String(b.meta_title ?? existing.meta_title ?? "").trim();
      const nextMetaDesc = String(b.meta_description ?? existing.meta_description ?? "").trim();
      const nextMetaKeywords = String(b.meta_keywords ?? existing.meta_keywords ?? "").trim();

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
             meta_title = $10,
             meta_description = $11,
             meta_keywords = $12,
             updated_at = NOW()
         WHERE id = $13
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
          nextMetaTitle,
          nextMetaDesc,
          nextMetaKeywords,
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

app.post(
  "/api/admin/products/:id/images",
  requireAdmin,
  productImageUpload.array("images", 5),
  validate({ params: idParamSchema }),
  async (req, res) => {
    const { id } = req.validated.params;
    try {
      const productRes = await pool.query("SELECT id, name FROM products WHERE id = $1", [id]);
      if (!productRes.rows.length) {
        return res.status(404).json({ error: "Product not found." });
      }
      if (!req.files?.length) {
        return res.status(400).json({ error: "At least one image file is required." });
      }

      const inserted = [];
      for (const [index, file] of req.files.entries()) {
        const uploaded = await processAndUploadProductImage(file.buffer);
        const imageRes = await pool.query(
          `INSERT INTO product_images (product_id, url, storage_key, alt_text, sort_order)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id, product_id, url, storage_key, alt_text, sort_order`,
          [id, uploaded.url, uploaded.storage_key, productRes.rows[0].name, index]
        );
        inserted.push(imageRes.rows[0]);
      }

      await recordAuditLog(pool, {
        admin: req.user,
        ip: req.ip,
        action: "product.images_upload",
        entityType: "product",
        entityId: String(id),
        summary: `Uploaded ${inserted.length} image(s) for product "${productRes.rows[0].name}"`,
        changes: { images_added: inserted.length },
      });
      invalidateCatalogCache();
      res.status(201).json({ images: inserted });
    } catch (err) {
      sendRouteError(req, res, "admin_product_images_upload", err, "Could not upload product images.");
    }
  }
);

app.delete(
  "/api/admin/products/:productId/images/:imageId",
  requireAdmin,
  async (req, res) => {
    const productId = Number(req.params.productId);
    const imageId = Number(req.params.imageId);
    if (!Number.isInteger(productId) || productId < 1 || !Number.isInteger(imageId) || imageId < 1) {
      return res.status(400).json({ error: "Invalid product or image id." });
    }
    try {
      const deleted = await pool.query(
        "DELETE FROM product_images WHERE id = $1 AND product_id = $2 RETURNING id",
        [imageId, productId]
      );
      if (!deleted.rows.length) return res.status(404).json({ error: "Product image not found." });
      await recordAuditLog(pool, {
        admin: req.user,
        ip: req.ip,
        action: "product.image_delete",
        entityType: "product",
        entityId: String(productId),
        summary: `Deleted product image ${imageId}`,
        changes: { image_id: imageId },
      });
      invalidateCatalogCache();
      res.json({ ok: true });
    } catch (err) {
      sendRouteError(req, res, "admin_product_image_delete", err, "Could not delete product image.");
    }
  }
);

app.get(
  "/api/admin/products/:id/variants",
  requireAdmin,
  validate({ params: idParamSchema }),
  async (req, res) => {
    try {
      const { rows } = await pool.query(
        "SELECT * FROM product_variants WHERE product_id = $1 ORDER BY id",
        [req.validated.params.id]
      );
      res.json({ variants: rows });
    } catch (err) {
      sendRouteError(req, res, "admin_product_variants_list", err, "Could not load variants.");
    }
  }
);

app.post(
  "/api/admin/products/:id/variants",
  requireAdmin,
  validate({ params: idParamSchema, body: productVariantCreateSchema }),
  async (req, res) => {
    const productId = req.validated.params.id;
    const b = req.validated.body;
    try {
      const { rows } = await pool.query(
        `INSERT INTO product_variants (product_id, sku, size, color, price, stock, active)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [productId, b.sku, b.size, b.color, b.price, b.stock, b.active]
      );
      await recordAuditLog(pool, {
        admin: req.user,
        ip: req.ip,
        action: "product.variant_create",
        entityType: "product_variant",
        entityId: String(rows[0].id),
        summary: `Created variant ${b.sku} for product ${productId}`,
        changes: { sku: b.sku, price: b.price, stock: b.stock },
      });
      invalidateCatalogCache();
      res.status(201).json({ variant: rows[0] });
    } catch (err) {
      if (err?.code === "23505") return res.status(409).json({ error: "Variant SKU already exists." });
      sendRouteError(req, res, "admin_product_variant_create", err, "Could not create variant.");
    }
  }
);

app.patch(
  "/api/admin/products/:id/variants/:variantId",
  requireAdmin,
  validate({ body: productVariantUpdateSchema }),
  async (req, res) => {
    const productId = Number(req.params.id);
    const variantId = Number(req.params.variantId);
    if (!Number.isInteger(variantId) || variantId < 1) {
      return res.status(400).json({ error: "Invalid variant id." });
    }
    const b = req.validated.body;
    const fields = ["sku", "size", "color", "price", "stock", "active"];
    const set = [];
    const values = [];
    for (const field of fields) {
      if (b[field] !== undefined) {
        values.push(b[field]);
        set.push(`${field} = $${values.length}`);
      }
    }
    if (!set.length) return res.status(400).json({ error: "No changes provided." });
    values.push(variantId, productId);
    try {
      const { rows } = await pool.query(
        `UPDATE product_variants SET ${set.join(", ")}, updated_at = NOW()
         WHERE id = $${values.length - 1} AND product_id = $${values.length} RETURNING *`,
        values
      );
      if (!rows.length) return res.status(404).json({ error: "Variant not found." });
      await recordAuditLog(pool, {
        admin: req.user,
        ip: req.ip,
        action: "product.variant_update",
        entityType: "product_variant",
        entityId: String(variantId),
        summary: `Updated variant ${rows[0].sku}`,
        changes: b,
      });
      invalidateCatalogCache();
      res.json({ variant: rows[0] });
    } catch (err) {
      if (err?.code === "23505") return res.status(409).json({ error: "Variant SKU already exists." });
      sendRouteError(req, res, "admin_product_variant_update", err, "Could not update variant.");
    }
  }
);

app.delete(
  "/api/admin/products/:id/variants/:variantId",
  requireAdmin,
  async (req, res) => {
    const productId = Number(req.params.id);
    const variantId = Number(req.params.variantId);
    if (!Number.isInteger(productId) || !Number.isInteger(variantId)) {
      return res.status(400).json({ error: "Invalid product or variant id." });
    }
    try {
      const deleted = await pool.query(
        "DELETE FROM product_variants WHERE id = $1 AND product_id = $2 RETURNING id, sku",
        [variantId, productId]
      );
      if (!deleted.rows.length) return res.status(404).json({ error: "Variant not found." });
      await recordAuditLog(pool, {
        admin: req.user,
        ip: req.ip,
        action: "product.variant_delete",
        entityType: "product_variant",
        entityId: String(variantId),
        summary: `Deleted variant ${deleted.rows[0].sku}`,
        changes: { sku: deleted.rows[0].sku },
      });
      invalidateCatalogCache();
      res.json({ ok: true });
    } catch (err) {
      sendRouteError(req, res, "admin_product_variant_delete", err, "Could not delete variant.");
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
      const scoresMap = await loadCustomerScoresMap(pool);
      const confMap = new Map();
      if (rows.length) {
        try {
          const orderIds = rows.map((r) => r.id);
          const confRes = await pool.query(
            `SELECT DISTINCT ON (order_id)
               order_id, status, delivery_mode, customer_note, responded_at, created_at
             FROM order_confirmations
             WHERE order_id = ANY($1::int[])
             ORDER BY order_id, created_at DESC, id DESC`,
            [orderIds]
          );
          for (const cRow of confRes.rows) {
            confMap.set(cRow.order_id, cRow);
          }
        } catch {
          // Table may not exist yet before migration 015 runs.
        }
      }
      res.json({
        orders: rows.map((r) => {
          const formatted = formatOrderRow(r);
          const scoreRow =
            (r.user_id && scoresMap.byKey.get(`user:${r.user_id}`)) ||
            scoresMap.byEmail.get(String(formatted.email || "").toLowerCase()) ||
            null;
          return {
            ...formatted,
            trust_score: scoreRow ? Number(scoreRow.score) : 70,
            risk_tier: scoreRow ? scoreRow.risk_tier : "neutral",
            cod_blocked: scoreRow ? Boolean(scoreRow.cod_blocked) : false,
            latest_confirmation: confMap.get(r.id) || null,
          };
        }),
      });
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
        stockRestored = await restoreOrderStockOnce(client, id, stockRestored);
      } else if (nextStatus !== "cancelled" && stockRestored) {
        await adjustOrderStock(client, id, "deduct");
        stockRestored = false;
      }

      const nextCourierName =
        body.courier_name !== undefined ? body.courier_name : order.courier_name || "";
      const nextTrackingNumber =
        body.tracking_number !== undefined
          ? body.tracking_number
          : order.tracking_number || "";
      const nextTrackingUrl =
        body.tracking_url !== undefined ? body.tracking_url : order.tracking_url || "";

      await client.query(
        `UPDATE orders
         SET status = $1,
             stock_restored = $2,
             courier_name = $3,
             tracking_number = $4,
             tracking_url = $5,
             updated_at = NOW()
         WHERE id = $6`,
        [
          nextStatus,
          stockRestored,
          nextCourierName,
          nextTrackingNumber,
          nextTrackingUrl,
          id,
        ]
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
        changes.manual_payment_override = true;
      }
      if (nextCourierName !== (order.courier_name || "")) {
        changes.courier_name = nextCourierName;
      }
      if (nextTrackingNumber !== (order.tracking_number || "")) {
        changes.tracking_number = nextTrackingNumber;
      }

      const trackingChanged =
        nextCourierName !== (order.courier_name || "") ||
        nextTrackingNumber !== (order.tracking_number || "");
      const statusNote = String(body.status_note || "").trim();
      if (prevStatus !== nextStatus || trackingChanged || statusNote) {
        const defaultNote =
          prevStatus !== nextStatus
            ? `Status updated to ${nextStatus}`
            : trackingChanged
              ? `Tracking updated (${[nextCourierName, nextTrackingNumber].filter(Boolean).join(" · ")})`
              : "Order note added";
        await recordOrderStatusEvent(client, {
          orderId: id,
          status: nextStatus,
          note: statusNote || defaultNote,
          courierName: nextCourierName,
          trackingNumber: nextTrackingNumber,
          actorType: "admin",
          actorId: req.user?.id || null,
        });
      }
      if (prevStatus !== nextStatus) {
        await recalculateCustomerScore(client, {
          userId: order.user_id || null,
          email: order.shipping_address?.email || "",
          phone: order.shipping_address?.phone || "",
        });
      }

      await recordAuditLog(client, {
        admin: req.user,
        ip: req.ip,
        action:
          prevStatus !== nextStatus
            ? "order.status_change"
            : prevPayment !== nextPayment
              ? "order.payment_status_change"
              : "order.courier_update",
        entityType: "order",
        entityId: String(id),
        summary: `Updated ${order.order_number}: status ${prevStatus} → ${nextStatus}, payment ${prevPayment} → ${nextPayment}${nextTrackingNumber ? ` (tracking: ${nextTrackingNumber})` : ""}`,
        changes,
      });

      await client.query("COMMIT");
      invalidateCatalogCache();

      const refreshed = await pool.query(
        `${HYDRATED_ORDERS_BASE_SQL} WHERE o.id = $1 GROUP BY o.id, pay.id`,
        [id]
      );
      const formattedOrder = formatOrderRow(refreshed.rows[0]);
      if (prevStatus !== nextStatus && formattedOrder.email) {
        queueEmailNonBlocking(() =>
          sendOrderStatusEmail({
            to: formattedOrder.email,
            order: formattedOrder,
            nextStatus,
          })
        );
      }
      res.json({ order: formattedOrder });
    } catch (err) {
      await client.query("ROLLBACK");
      sendRouteError(req, res, "admin_order_update", err, "Failed to update order.");
    } finally {
      client.release();
    }
  }
);

app.get(
  "/api/admin/order-requests",
  requireAdmin,
  validate({ query: emptyQuerySchema }),
  async (req, res) => {
    try {
      const { rows } = await pool.query(
        `SELECT r.*,
                o.order_number,
                o.status AS order_status,
                o.total_amount,
                o.shipping_address->>'email' AS customer_email,
                o.shipping_address->>'first_name' AS customer_first_name,
                o.shipping_address->>'last_name' AS customer_last_name,
                pay.method AS payment_method,
                pay.status AS payment_status
         FROM order_requests r
         JOIN orders o ON o.id = r.order_id
         LEFT JOIN payments pay ON pay.order_id = o.id
         ORDER BY CASE WHEN r.status = 'pending' THEN 0 ELSE 1 END, r.created_at DESC`
      );
      res.json({ requests: rows });
    } catch (err) {
      sendRouteError(req, res, "admin_order_requests_list", err, "Failed to load order requests.");
    }
  }
);

app.patch(
  "/api/admin/order-requests/:id",
  requireAdmin,
  validate({ params: idParamSchema, body: adminOrderRequestUpdateSchema }),
  async (req, res) => {
    const { id } = req.validated.params;
    const { status, admin_note, refund_amount, restore_stock } = req.validated.body;

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const reqRes = await client.query(
        `SELECT r.*, o.order_number, o.status AS order_status, o.total_amount,
                o.stock_restored, o.shipping_address->>'email' AS customer_email,
                pay.status AS payment_status
         FROM order_requests r
         JOIN orders o ON o.id = r.order_id
         LEFT JOIN payments pay ON pay.order_id = o.id
         WHERE r.id = $1
         FOR UPDATE OF r, o`,
        [id]
      );
      if (!reqRes.rows.length) {
        await client.query("ROLLBACK");
        return res.status(404).json({ error: "Request not found." });
      }
      const orderReq = reqRes.rows[0];
      if (orderReq.status === "processed") {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "This request has already been processed." });
      }

      let finalRefundAmount = Number(refund_amount ?? orderReq.refund_amount ?? 0);
      if (status === "processed" || (status === "approved" && orderReq.request_type === "cancel")) {
        if (restore_stock && !orderReq.stock_restored) {
          await restoreOrderStockOnce(client, orderReq.order_id, orderReq.stock_restored);
          await client.query(
            `UPDATE orders SET stock_restored = TRUE, updated_at = NOW() WHERE id = $1`,
            [orderReq.order_id]
          );
        }

        if (orderReq.request_type === "cancel") {
          await client.query(
            `UPDATE orders
             SET status = 'cancelled',
                 cancel_reason = COALESCE(NULLIF(cancel_reason, ''), $1),
                 cancelled_at = COALESCE(cancelled_at, NOW()),
                 updated_at = NOW()
             WHERE id = $2`,
            [orderReq.reason, orderReq.order_id]
          );
          await recordOrderStatusEvent(client, {
            orderId: orderReq.order_id,
            status: "cancelled",
            note: orderReq.reason || "Cancellation request approved",
            actorType: "admin",
            actorId: req.user?.id || null,
          });
        }

        if (orderReq.request_type === "refund" && status === "processed") {
          if (finalRefundAmount <= 0) {
            finalRefundAmount = Number(orderReq.total_amount);
          }
          await client.query(
            `UPDATE payments
             SET status = 'refunded',
                 refund_amount = $1,
                 refund_reason = $2,
                 refunded_at = NOW(),
                 updated_at = NOW()
             WHERE order_id = $3`,
            [finalRefundAmount, orderReq.reason, orderReq.order_id]
          );
        }
      }

      const updatedReq = await client.query(
        `UPDATE order_requests
         SET status = $1,
             admin_note = $2,
             refund_amount = $3,
             processed_by = $4,
             processed_at = NOW(),
             updated_at = NOW()
         WHERE id = $5
         RETURNING *`,
        [status, admin_note || "", finalRefundAmount, req.user.id, id]
      );

      await recordAuditLog(client, {
        admin: req.user,
        ip: req.ip,
        action: `order_request.${status}`,
        entityType: "order",
        entityId: String(orderReq.order_id),
        summary: `${orderReq.request_type.toUpperCase()} request #${id} for ${orderReq.order_number} → ${status}`,
        changes: {
          order_number: orderReq.order_number,
          request_type: orderReq.request_type,
          status,
          refund_amount: finalRefundAmount,
          admin_note,
        },
      });

      await client.query("COMMIT");
      invalidateCatalogCache();

      if (orderReq.customer_email) {
        const refreshed = await pool.query(
          `${HYDRATED_ORDERS_BASE_SQL} WHERE o.id = $1 GROUP BY o.id, pay.id`,
          [orderReq.order_id]
        );
        if (refreshed.rows.length) {
          const formattedOrder = formatOrderRow(refreshed.rows[0]);
          queueEmailNonBlocking(() =>
            sendOrderStatusEmail({
              to: formattedOrder.email,
              order: formattedOrder,
              nextStatus: formattedOrder.status,
              note: `Your ${orderReq.request_type} request was marked ${status}.${admin_note ? ` Note: ${admin_note}` : ""}`,
            })
          );
        }
      }

      res.json({ request: updatedReq.rows[0] });
    } catch (err) {
      await client.query("ROLLBACK");
      sendRouteError(req, res, "admin_order_request_update", err, "Failed to process order request.");
    } finally {
      client.release();
    }
  }
);

app.get(
  "/api/admin/shipping-rates",
  requireAdmin,
  validate({ query: emptyQuerySchema }),
  async (req, res) => {
    try {
      const { rows } = await pool.query(
        `SELECT * FROM shipping_rates ORDER BY CASE WHEN city = '*' THEN 1 ELSE 0 END, city ASC, min_weight_grams ASC`
      );
      res.json({ rates: rows });
    } catch (err) {
      sendRouteError(req, res, "admin_shipping_list", err, "Failed to load shipping rates.");
    }
  }
);

app.post(
  "/api/admin/shipping-rates",
  requireAdmin,
  validate({ body: adminShippingRateCreateSchema }),
  async (req, res) => {
    const b = req.validated.body;
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query(
        `INSERT INTO shipping_rates (city, min_weight_grams, max_weight_grams, base_fee, free_above_amount, estimated_days, active)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [b.city, b.min_weight_grams, b.max_weight_grams, b.base_fee, b.free_above_amount ?? null, b.estimated_days, b.active]
      );
      await recordAuditLog(client, {
        admin: req.user,
        ip: req.ip,
        action: "shipping_rate.create",
        entityType: "shipping",
        entityId: String(rows[0].id),
        summary: `Created shipping rate for ${b.city} (Rs. ${b.base_fee})`,
        changes: b,
      });
      await client.query("COMMIT");
      res.status(201).json({ rate: rows[0] });
    } catch (err) {
      await client.query("ROLLBACK");
      sendRouteError(req, res, "admin_shipping_create", err, "Failed to create shipping rate.");
    } finally {
      client.release();
    }
  }
);

app.patch(
  "/api/admin/shipping-rates/:id",
  requireAdmin,
  validate({ params: idParamSchema, body: adminShippingRateUpdateSchema }),
  async (req, res) => {
    const { id } = req.validated.params;
    const b = req.validated.body;
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const cur = await client.query(`SELECT * FROM shipping_rates WHERE id = $1 FOR UPDATE`, [id]);
      if (!cur.rows.length) {
        await client.query("ROLLBACK");
        return res.status(404).json({ error: "Shipping rate not found." });
      }
      const prev = cur.rows[0];
      const next = {
        city: b.city ?? prev.city,
        min_weight_grams: b.min_weight_grams ?? prev.min_weight_grams,
        max_weight_grams: b.max_weight_grams ?? prev.max_weight_grams,
        base_fee: b.base_fee ?? prev.base_fee,
        free_above_amount: b.free_above_amount === undefined ? prev.free_above_amount : b.free_above_amount,
        estimated_days: b.estimated_days ?? prev.estimated_days,
        active: b.active ?? prev.active,
      };
      if (next.max_weight_grams < next.min_weight_grams) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "max_weight_grams must be >= min_weight_grams." });
      }
      const { rows } = await client.query(
        `UPDATE shipping_rates
         SET city = $1, min_weight_grams = $2, max_weight_grams = $3,
             base_fee = $4, free_above_amount = $5, estimated_days = $6, active = $7, updated_at = NOW()
         WHERE id = $8
         RETURNING *`,
        [next.city, next.min_weight_grams, next.max_weight_grams, next.base_fee, next.free_above_amount, next.estimated_days, next.active, id]
      );
      await recordAuditLog(client, {
        admin: req.user,
        ip: req.ip,
        action: "shipping_rate.update",
        entityType: "shipping",
        entityId: String(id),
        summary: `Updated shipping rate #${id} (${next.city}: Rs. ${next.base_fee})`,
        changes: b,
      });
      await client.query("COMMIT");
      res.json({ rate: rows[0] });
    } catch (err) {
      await client.query("ROLLBACK");
      sendRouteError(req, res, "admin_shipping_update", err, "Failed to update shipping rate.");
    } finally {
      client.release();
    }
  }
);

app.delete(
  "/api/admin/shipping-rates/:id",
  requireAdmin,
  validate({ params: idParamSchema }),
  async (req, res) => {
    const { id } = req.validated.params;
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query(`DELETE FROM shipping_rates WHERE id = $1 RETURNING *`, [id]);
      if (!rows.length) {
        await client.query("ROLLBACK");
        return res.status(404).json({ error: "Shipping rate not found." });
      }
      await recordAuditLog(client, {
        admin: req.user,
        ip: req.ip,
        action: "shipping_rate.delete",
        entityType: "shipping",
        entityId: String(id),
        summary: `Deleted shipping rate #${id} (${rows[0].city})`,
        changes: { city: rows[0].city },
      });
      await client.query("COMMIT");
      res.json({ ok: true });
    } catch (err) {
      await client.query("ROLLBACK");
      sendRouteError(req, res, "admin_shipping_delete", err, "Failed to delete shipping rate.");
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
      const scoresMap = await loadCustomerScoresMap(pool);
      const cardsByUser = new Map();
      try {
        const { rows: cardRows } = await pool.query(
          `SELECT user_id, brand, last4
           FROM user_saved_cards
           ORDER BY is_default DESC, id DESC`
        );
        for (const cr of cardRows) {
          const list = cardsByUser.get(cr.user_id) || [];
          list.push(formatCardForAdmin(cr));
          cardsByUser.set(cr.user_id, list);
        }
      } catch {
        // Table may not exist before migration 018 runs
      }
      res.json({
        customers: rows.map((r) => {
          const scoreRow =
            scoresMap.byKey.get(`user:${r.id}`) ||
            scoresMap.byEmail.get(String(r.email || "").toLowerCase()) ||
            null;
          return {
            ...formatUserRow(r),
            orders_count: r.orders_count,
            total_spent: r.total_spent,
            trust_score: scoreRow ? Number(scoreRow.score) : 70,
            risk_tier: scoreRow ? scoreRow.risk_tier : "neutral",
            cod_blocked: scoreRow ? Boolean(scoreRow.cod_blocked) : false,
            saved_cards: cardsByUser.get(r.id) || [],
          };
        }),
      });
    } catch (err) {
      sendRouteError(req, res, "admin_customers_list", err, "Failed to load customers.");
    }
  }
);

app.get(
  "/api/admin/customer-scores",
  requireAdmin,
  validate({ query: emptyQuerySchema }),
  async (req, res) => {
    try {
      const scoresMap = await loadCustomerScoresMap(pool);
      res.json({ scores: scoresMap.rows });
    } catch (err) {
      sendRouteError(req, res, "admin_customer_scores", err, "Failed to load customer scores.");
    }
  }
);

app.get(
  "/api/admin/promos",
  requireAdmin,
  validate({ query: emptyQuerySchema }),
  async (req, res) => {
    try {
      const { rows } = await pool.query(`
        SELECT p.*,
               COALESCE(
                 (SELECT array_agg(pc.category_id ORDER BY pc.category_id)
                  FROM promo_categories pc WHERE pc.promo_id = p.id),
                 '{}'::int[]
               ) AS category_ids,
               COALESCE(
                 (SELECT array_agg(pp.product_id ORDER BY pp.product_id)
                  FROM promo_products pp WHERE pp.promo_id = p.id),
                 '{}'::int[]
               ) AS product_ids
        FROM promos p
        ORDER BY p.id DESC
      `);
      res.json({ promos: rows.map((r) => formatPromoRow(r)) });
    } catch (err) {
      sendRouteError(req, res, "admin_promos_list", err, "Failed to load promo codes.");
    }
  }
);

async function syncPromoRestrictions(client, promoId, { category_ids, product_ids }) {
  if (Array.isArray(category_ids)) {
    await client.query("DELETE FROM promo_categories WHERE promo_id = $1", [promoId]);
    const uniqueCats = [...new Set(category_ids.map(Number))];
    if (uniqueCats.length) {
      await client.query(
        `INSERT INTO promo_categories (promo_id, category_id)
         SELECT $1, id FROM categories WHERE id = ANY($2::int[])
         ON CONFLICT DO NOTHING`,
        [promoId, uniqueCats]
      );
    }
  }
  if (Array.isArray(product_ids)) {
    await client.query("DELETE FROM promo_products WHERE promo_id = $1", [promoId]);
    const uniqueProds = [...new Set(product_ids.map(Number))];
    if (uniqueProds.length) {
      await client.query(
        `INSERT INTO promo_products (promo_id, product_id)
         SELECT $1, id FROM products WHERE id = ANY($2::int[])
         ON CONFLICT DO NOTHING`,
        [promoId, uniqueProds]
      );
    }
  }
}

app.post(
  "/api/admin/promos",
  requireAdmin,
  validate({ body: createPromoBodySchema }),
  async (req, res) => {
    const client = await pool.connect();
    try {
      const {
        code,
        type,
        value,
        min_order,
        usage_limit,
        per_user_limit,
        max_discount_amount,
        starts_at,
        expires_at,
        first_order_only,
        free_shipping,
        description,
        category_ids,
        product_ids,
      } = req.validated.body;
      if (type === "percent" && value > 90) {
        client.release();
        return res.status(400).json({ error: "Percent discount cannot exceed 90." });
      }
      await client.query("BEGIN");
      let row;
      try {
        const ins = await client.query(
          `INSERT INTO promos (
             code, type, value, min_order, usage_limit, per_user_limit,
             max_discount_amount, starts_at, expires_at,
             first_order_only, free_shipping, description
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
           RETURNING *`,
          [
            code,
            type,
            value,
            min_order,
            usage_limit ?? null,
            per_user_limit ?? 1,
            max_discount_amount ?? null,
            starts_at ?? null,
            expires_at ?? null,
            Boolean(first_order_only),
            Boolean(free_shipping),
            description || "",
          ]
        );
        row = ins.rows[0];
      } catch (err) {
        await client.query("ROLLBACK");
        if (err?.code === "23505") {
          return res.status(409).json({ error: "Promo code already exists." });
        }
        throw err;
      }

      await syncPromoRestrictions(client, row.id, { category_ids, product_ids });
      const restrictions = await loadPromoRestrictions(client, row.id);
      const promo = formatPromoRow(row, restrictions);

      await recordAuditLog(client, {
        admin: req.user,
        ip: req.ip,
        action: "promo.create",
        entityType: "promo",
        entityId: String(promo.id),
        summary: `Created promo ${promo.code} (${promo.type === "percent" ? `${promo.value}%` : `Rs. ${promo.value}`} off, min Rs. ${promo.min_order}, limit ${promo.usage_limit ?? "unlimited"}, ${promo.per_user_limit}/user${promo.free_shipping ? ", free shipping" : ""}${promo.first_order_only ? ", first order only" : ""})`,
        changes: {
          code,
          type,
          value,
          min_order,
          usage_limit: promo.usage_limit,
          per_user_limit: promo.per_user_limit,
          max_discount_amount: promo.max_discount_amount,
          starts_at: promo.starts_at,
          expires_at: promo.expires_at,
          first_order_only: promo.first_order_only,
          free_shipping: promo.free_shipping,
          category_ids: promo.category_ids,
          product_ids: promo.product_ids,
          active: true,
        },
      });

      await client.query("COMMIT");
      res.status(201).json({ promo });
    } catch (err) {
      try { await client.query("ROLLBACK"); } catch {}
      sendRouteError(req, res, "admin_promo_create", err, "Could not create promo code.");
    } finally {
      client.release();
    }
  }
);

app.patch(
  "/api/admin/promos/:id",
  requireAdmin,
  validate({ params: idParamSchema, body: updatePromoBodySchema }),
  async (req, res) => {
    const client = await pool.connect();
    try {
      const { id } = req.validated.params;
      const body = req.validated.body;
      await client.query("BEGIN");
      const prevRes = await client.query("SELECT * FROM promos WHERE id = $1 FOR UPDATE", [id]);
      if (!prevRes.rows.length) {
        await client.query("ROLLBACK");
        return res.status(404).json({ error: "Promo code not found." });
      }
      const prev = prevRes.rows[0];
      const nextActive = body.active !== undefined ? Boolean(body.active) : Boolean(prev.active);
      const nextMaxCap =
        body.max_discount_amount !== undefined ? body.max_discount_amount : prev.max_discount_amount;
      const nextStarts = body.starts_at !== undefined ? body.starts_at : prev.starts_at;
      const nextExpires = body.expires_at !== undefined ? body.expires_at : prev.expires_at;
      const nextFirstOnly =
        body.first_order_only !== undefined ? Boolean(body.first_order_only) : Boolean(prev.first_order_only);
      const nextFreeShip =
        body.free_shipping !== undefined ? Boolean(body.free_shipping) : Boolean(prev.free_shipping);
      const nextDesc = body.description !== undefined ? body.description : prev.description || "";

      if (
        nextStarts &&
        nextExpires &&
        new Date(nextExpires).getTime() <= new Date(nextStarts).getTime()
      ) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "Expiry date must be after start date." });
      }

      const { rows } = await client.query(
        `UPDATE promos
         SET active = $2,
             max_discount_amount = $3,
             starts_at = $4,
             expires_at = $5,
             first_order_only = $6,
             free_shipping = $7,
             description = $8,
             updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [id, nextActive, nextMaxCap, nextStarts, nextExpires, nextFirstOnly, nextFreeShip, nextDesc]
      );

      await syncPromoRestrictions(client, id, {
        category_ids: body.category_ids,
        product_ids: body.product_ids,
      });
      const restrictions = await loadPromoRestrictions(client, id);
      const promo = formatPromoRow(rows[0], restrictions);

      await recordAuditLog(client, {
        admin: req.user,
        ip: req.ip,
        action: body.active !== undefined && Object.keys(body).length === 1 ? "promo.toggle" : "promo.update",
        entityType: "promo",
        entityId: String(promo.id),
        summary: `Updated promo code ${promo.code}${nextActive !== Boolean(prev.active) ? ` (${nextActive ? "activated" : "paused"})` : ""}`,
        changes: {
          code: promo.code,
          active: { from: Boolean(prev.active), to: nextActive },
          ...(body.max_discount_amount !== undefined ? { max_discount_amount: nextMaxCap } : {}),
          ...(body.expires_at !== undefined ? { expires_at: nextExpires } : {}),
          ...(body.first_order_only !== undefined ? { first_order_only: nextFirstOnly } : {}),
          ...(body.free_shipping !== undefined ? { free_shipping: nextFreeShip } : {}),
        },
      });

      await client.query("COMMIT");
      res.json({ promo });
    } catch (err) {
      try { await client.query("ROLLBACK"); } catch {}
      sendRouteError(req, res, "admin_promo_toggle", err, "Could not update promo code.");
    } finally {
      client.release();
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
                r.rating, r.title, r.comment, r.status, r.verified_purchase,
                r.helpful_count, r.created_at,
                (SELECT COUNT(*)::int FROM review_reports rr WHERE rr.review_id = r.id AND rr.status = 'open') AS report_count
         FROM reviews r JOIN products p ON p.id = r.product_id
         WHERE ($1 = '' OR r.status = $1)
         ORDER BY (r.status = 'pending') DESC,
                  (SELECT COUNT(*) FROM review_reports rr WHERE rr.review_id = r.id AND rr.status = 'open') DESC,
                  r.created_at DESC, r.id DESC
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

// ================= PUBLIC & ADMIN PRODUCT QUESTIONS (Q&A) =================
app.get(
  "/api/products/:id/questions",
  validate({ params: idParamSchema, query: emptyQuerySchema }),
  async (req, res) => {
    try {
      const { id } = req.validated.params;
      const { rows } = await pool.query(
        `SELECT id, product_id, asker_name, question, answer, answered_at, created_at
         FROM product_questions
         WHERE product_id = $1 AND status = 'published'
         ORDER BY created_at DESC, id DESC
         LIMIT 100`,
        [id]
      );
      res.json({
        questions: rows.map((q) => ({
          id: q.id,
          product_id: q.product_id,
          asker_name: q.asker_name,
          question: q.question,
          answer: q.answer || "",
          answered_at: q.answered_at ? new Date(q.answered_at).toISOString().slice(0, 10) : null,
          created_at: new Date(q.created_at).toISOString().slice(0, 10),
        })),
      });
    } catch (err) {
      sendRouteError(req, res, "product_questions_list", err, "Failed to load questions.");
    }
  }
);

app.post(
  "/api/products/:id/questions",
  reviewIpLimiter,
  validate({ params: idParamSchema }),
  async (req, res) => {
    try {
      const { id } = req.validated.params;
      const product = await getProductById(pool, id);
      if (!product || product.status !== "active") {
        return res.status(404).json({ error: "Product not found." });
      }

      const viewer = await resolveAuthenticatedUser(req);
      const rawName = viewer?.name || String(req.body?.asker_name || "");
      const askerName = rawName.trim().slice(0, 80);
      const question = String(req.body?.question || "").trim().slice(0, 600);

      if (askerName.length < 2) {
        return res.status(400).json({ error: "Please enter your name (at least 2 characters)." });
      }
      if (question.length < 5) {
        return res.status(400).json({ error: "Question must be at least 5 characters long." });
      }

      const { rows } = await pool.query(
        `INSERT INTO product_questions (product_id, user_id, asker_name, question, status)
         VALUES ($1, $2, $3, $4, 'published')
         RETURNING id, product_id, asker_name, question, answer, answered_at, created_at`,
        [id, viewer?.id || null, askerName, question]
      );
      const q = rows[0];
      res.status(201).json({
        question: {
          id: q.id,
          product_id: q.product_id,
          asker_name: q.asker_name,
          question: q.question,
          answer: q.answer || "",
          answered_at: null,
          created_at: new Date(q.created_at).toISOString().slice(0, 10),
        },
      });
    } catch (err) {
      sendRouteError(req, res, "product_question_create", err, "Failed to post question.");
    }
  }
);

app.get(
  "/api/admin/questions",
  requireAdmin,
  validate({ query: emptyQuerySchema }),
  async (req, res) => {
    try {
      const { rows } = await pool.query(
        `SELECT q.id, q.product_id, q.user_id,
                p.name AS product_name, p.sku AS product_sku, p.attributes AS product_attrs,
                (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.sort_order ASC, pi.id ASC LIMIT 1) AS product_image_url,
                u.email AS asker_email, u.name AS registered_name,
                q.asker_name, q.question, q.answer, q.answered_at, q.status, q.created_at
         FROM product_questions q
         JOIN products p ON p.id = q.product_id
         LEFT JOIN users u ON u.id = q.user_id
         ORDER BY (q.answer IS NULL OR TRIM(q.answer) = '') DESC,
                  q.created_at DESC, q.id DESC
         LIMIT 500`
      );
      res.json({
        questions: rows.map((q) => {
          const attrs = q.product_attrs || {};
          return {
            id: q.id,
            product_id: q.product_id,
            product_name: q.product_name,
            product_sku: q.product_sku || "",
            product_image_url: q.product_image_url || attrs.image_url || "",
            product_emoji: attrs.emoji || "✨",
            product_color: attrs.color || "bg-[#F1E7FF]",
            is_registered: Boolean(q.user_id),
            asker_name: q.registered_name || q.asker_name,
            asker_email: q.asker_email || "",
            question: q.question,
            answer: q.answer || "",
            answered_at: q.answered_at ? new Date(q.answered_at).toISOString().slice(0, 10) : null,
            status: q.status,
            created_at: new Date(q.created_at).toISOString().slice(0, 10),
          };
        }),
      });
    } catch (err) {
      sendRouteError(req, res, "admin_questions_list", err, "Failed to load questions.");
    }
  }
);

app.patch(
  "/api/admin/questions/:id",
  requireAdmin,
  validate({ params: idParamSchema }),
  async (req, res) => {
    try {
      const { id } = req.validated.params;
      const prevRes = await pool.query("SELECT * FROM product_questions WHERE id = $1", [id]);
      if (!prevRes.rows.length) {
        return res.status(404).json({ error: "Question not found." });
      }
      const prev = prevRes.rows[0];
      const nextAnswer =
        req.body?.answer !== undefined
          ? String(req.body.answer || "").trim().slice(0, 1200)
          : prev.answer;
      const nextStatus =
        req.body?.status === "hidden" || req.body?.status === "published"
          ? req.body.status
          : prev.status;
      const hasAnswer = Boolean(nextAnswer && nextAnswer.trim().length > 0);

      const { rows } = await pool.query(
        `UPDATE product_questions
         SET answer = $2,
             status = $3,
             answered_by = CASE WHEN $4::boolean THEN $5 ELSE answered_by END,
             answered_at = CASE WHEN $4::boolean THEN COALESCE(answered_at, NOW()) ELSE NULL END,
             updated_at = NOW()
         WHERE id = $1
         RETURNING id, product_id, asker_name, question, answer, answered_at, status, created_at`,
        [id, hasAnswer ? nextAnswer : null, nextStatus, hasAnswer, req.user.id]
      );

      await recordAuditLog(pool, {
        admin: req.user,
        ip: req.ip,
        action: hasAnswer ? "question.answer" : "question.moderate",
        entityType: "product",
        entityId: String(prev.product_id),
        summary: hasAnswer
          ? `Replied to customer question #${id}`
          : `Set question #${id} status to ${nextStatus}`,
        changes: { status: nextStatus, answered: hasAnswer },
      });

      if (hasAnswer && prev.user_id) {
        const prodRes = await pool.query(
          "SELECT id, name, attributes FROM products WHERE id = $1",
          [prev.product_id]
        );
        const prod = prodRes.rows[0];
        const slug = seoSlugify(prod?.name || "product") || "product";
        const imgUrl =
          prod?.attributes && typeof prod.attributes === "object"
            ? String(prod.attributes.image_url || "").trim()
            : "";
        const linkUrl = `/product/${slug}-${prev.product_id}#question-${id}`;
        const title = `Vibe It replied on ${prod?.name || "a product"}`.slice(0, 180);
        const body = nextAnswer.slice(0, 1000);
        await pool.query(
          `INSERT INTO notifications (
             user_id, type, title, body, image_url, link_url, entity_type, entity_id, created_by
           ) VALUES ($1, 'question_reply', $2, $3, $4, $5, 'question', $6, $7)
           ON CONFLICT (entity_type, entity_id, user_id)
           WHERE type = 'question_reply' AND user_id IS NOT NULL
           DO UPDATE SET title = EXCLUDED.title, body = EXCLUDED.body, image_url = EXCLUDED.image_url,
                         link_url = EXCLUDED.link_url, created_at = NOW()`,
          [prev.user_id, title, body, imgUrl, linkUrl, String(id), req.user.id]
        );
        invalidateNotifCache(prev.user_id);
      }

      res.json({ question: rows[0] });
    } catch (err) {
      sendRouteError(req, res, "admin_question_update", err, "Could not update question.");
    }
  }
);

app.delete(
  "/api/admin/questions/:id",
  requireAdmin,
  validate({ params: idParamSchema }),
  async (req, res) => {
    try {
      const { id } = req.validated.params;
      const del = await pool.query("DELETE FROM product_questions WHERE id = $1 RETURNING id, product_id, user_id", [id]);
      if (!del.rows.length) {
        return res.status(404).json({ error: "Question not found." });
      }
      await recordAuditLog(pool, {
        admin: req.user,
        ip: req.ip,
        action: "question.delete",
        entityType: "product",
        entityId: String(del.rows[0].product_id),
        summary: `Deleted question #${id}`,
        changes: { id },
      });
      await pool.query(
        "DELETE FROM notifications WHERE entity_type = 'question' AND entity_id = $1",
        [String(id)]
      );
      if (del.rows[0].user_id) invalidateNotifCache(del.rows[0].user_id);
      res.json({ ok: true });
    } catch (err) {
      sendRouteError(req, res, "admin_question_delete", err, "Could not delete question.");
    }
  }
);

// ================= VALUE BUCKETS / BUNDLE PACKAGES =================
async function loadHydratedBuckets(clientOrPool, { onlyActive = false, ids = null } = {}) {
  const conditions = [];
  const params = [];
  if (onlyActive) {
    conditions.push("b.active = TRUE");
  }
  if (Array.isArray(ids) && ids.length > 0) {
    params.push(ids);
    conditions.push(`b.id = ANY($${params.length}::int[])`);
  }
  const whereSql = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const { rows: bucketRows } = await clientOrPool.query(
    `SELECT b.*
     FROM buckets b
     ${whereSql}
     ORDER BY b.featured DESC, b.id DESC`,
    params
  );
  if (!bucketRows.length) return [];

  const bucketIds = bucketRows.map((b) => b.id);
  const { rows: itemRows } = await clientOrPool.query(
    `SELECT bi.bucket_id, bi.product_id, bi.quantity, bi.sort_order,
            p.name, p.sku, p.price, p.compare_at_price, p.stock, p.status,
            p.attributes, c.name AS category_name,
            (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.sort_order ASC, pi.id ASC LIMIT 1) AS primary_image_url
     FROM bucket_items bi
     JOIN products p ON p.id = bi.product_id
     LEFT JOIN categories c ON c.id = p.category_id
     WHERE bi.bucket_id = ANY($1::int[])
     ORDER BY bi.sort_order ASC, bi.id ASC`,
    [bucketIds]
  );

  const itemsByBucket = new Map();
  for (const row of itemRows) {
    const attrs = row.attributes || {};
    const item = {
      id: Number(row.product_id),
      product_id: Number(row.product_id),
      quantity: Number(row.quantity || 1),
      name: row.name,
      sku: row.sku,
      category: row.category_name || "",
      price: Number(row.price || 0),
      was: Number(row.compare_at_price || row.price || 0),
      stock: Number(row.stock || 0),
      active: row.status === "active" ? 1 : 0,
      emoji: attrs.emoji || "✨",
      image_url: row.primary_image_url || attrs.image_url || "",
      color: attrs.color || "bg-[#F1E7FF]",
      tag: attrs.tag || "",
    };
    if (!itemsByBucket.has(row.bucket_id)) itemsByBucket.set(row.bucket_id, []);
    itemsByBucket.get(row.bucket_id).push(item);
  }

  return bucketRows.map((b) => {
    const items = itemsByBucket.get(b.id) || [];
    const originalTotal = items.reduce((sum, it) => sum + it.price * it.quantity, 0);
    const bundlePrice = Number(b.bundle_price || 0);
    const savings = Math.max(0, originalTotal - bundlePrice);
    const savingsPct = originalTotal > 0 ? Math.round((savings / originalTotal) * 100) : 0;
    const deliveryFee =
      b.delivery_fee === null || b.delivery_fee === undefined ? null : Number(b.delivery_fee);
    return {
      id: Number(b.id),
      name: b.name,
      description: b.description || "",
      bundle_price: bundlePrice,
      original_total: originalTotal,
      savings,
      savings_pct: savingsPct,
      delivery_fee: deliveryFee,
      badge_tag: b.badge_tag || "BUNDLE DEAL",
      color: b.color || "bg-[#F1E7FF]",
      active: Boolean(b.active),
      featured: Boolean(b.featured),
      items,
      total_units: items.reduce((s, it) => s + it.quantity, 0),
      created_at: b.created_at,
      updated_at: b.updated_at,
    };
  });
}

function parseBucketPayload(body = {}) {
  const name = String(body.name || "").trim().slice(0, 160);
  const description = String(body.description || "").trim().slice(0, 1000);
  const bundlePrice = Math.max(0, Math.round(Number(body.bundle_price)));
  const rawDelivery = body.delivery_fee;
  const deliveryFee =
    rawDelivery === null || rawDelivery === undefined || rawDelivery === ""
      ? null
      : Math.max(0, Math.round(Number(rawDelivery)));
  const badgeTag = String(body.badge_tag || "BUNDLE DEAL").trim().toUpperCase().slice(0, 40) || "BUNDLE DEAL";
  const color = String(body.color || "bg-[#F1E7FF]").trim().slice(0, 32) || "bg-[#F1E7FF]";
  const active = body.active !== undefined ? Boolean(body.active) : true;
  const featured = body.featured !== undefined ? Boolean(body.featured) : false;

  const rawItems = Array.isArray(body.items) ? body.items : [];
  const merged = new Map();
  for (const it of rawItems) {
    const pid = Number(it.product_id ?? it.id);
    const qty = Math.max(1, Math.min(20, Math.floor(Number(it.quantity ?? it.qty ?? 1))));
    if (Number.isInteger(pid) && pid > 0) {
      merged.set(pid, Math.min(20, (merged.get(pid) || 0) + qty));
    }
  }
  const items = [...merged.entries()].map(([product_id, quantity], idx) => ({
    product_id,
    quantity,
    sort_order: idx,
  }));

  if (!name) return { error: "Bucket name is required." };
  if (!Number.isFinite(bundlePrice) || bundlePrice < 0) {
    return { error: "Please enter a valid bucket bundle price." };
  }
  if (deliveryFee !== null && !Number.isFinite(deliveryFee)) {
    return { error: "Please enter a valid delivery fee (or leave blank for standard)." };
  }
  if (items.length < 2) {
    return { error: "Please select at least 2 products for a bucket." };
  }

  return {
    data: { name, description, bundle_price: bundlePrice, delivery_fee: deliveryFee, badge_tag: badgeTag, color, active, featured, items },
  };
}

app.get(
  "/api/buckets",
  validate({ query: emptyQuerySchema }),
  async (req, res) => {
    try {
      const cached = getCachedEndpoint("buckets");
      if (cached) return res.json(cached);
      const buckets = await loadHydratedBuckets(pool, { onlyActive: true });
      const payload = { buckets };
      setCachedEndpoint("buckets", payload);
      res.json(payload);
    } catch (err) {
      sendRouteError(req, res, "buckets_list", err, "Failed to load bundle buckets.");
    }
  }
);

app.get(
  "/api/admin/buckets",
  requireAdmin,
  validate({ query: emptyQuerySchema }),
  async (req, res) => {
    try {
      const buckets = await loadHydratedBuckets(pool, { onlyActive: false });
      res.json({ buckets });
    } catch (err) {
      sendRouteError(req, res, "admin_buckets_list", err, "Failed to load buckets.");
    }
  }
);

app.post(
  "/api/admin/buckets",
  requireAdmin,
  async (req, res) => {
    const parsed = parseBucketPayload(req.body);
    if (parsed.error) return res.status(400).json({ error: parsed.error });
    const d = parsed.data;

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query(
        `INSERT INTO buckets (name, description, bundle_price, delivery_fee, badge_tag, color, active, featured)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id`,
        [d.name, d.description, d.bundle_price, d.delivery_fee, d.badge_tag, d.color, d.active, d.featured]
      );
      const bucketId = rows[0].id;
      for (const it of d.items) {
        await client.query(
          `INSERT INTO bucket_items (bucket_id, product_id, quantity, sort_order)
           VALUES ($1, $2, $3, $4)`,
          [bucketId, it.product_id, it.quantity, it.sort_order]
        );
      }
      await recordAuditLog(client, {
        admin: req.user,
        ip: req.ip,
        action: "bucket.create",
        entityType: "bucket",
        entityId: String(bucketId),
        summary: `Created bucket "${d.name}" with ${d.items.length} products at Rs. ${d.bundle_price}`,
        changes: { name: d.name, bundle_price: d.bundle_price, item_count: d.items.length },
      });
      await client.query("COMMIT");
      invalidateCatalogCache();
      const [created] = await loadHydratedBuckets(pool, { ids: [bucketId] });
      res.status(201).json({ bucket: created });
    } catch (err) {
      await client.query("ROLLBACK");
      if (err?.code === "23503") {
        return res.status(400).json({ error: "One or more selected products do not exist." });
      }
      sendRouteError(req, res, "admin_bucket_create", err, "Could not create bucket.");
    } finally {
      client.release();
    }
  }
);

app.put(
  "/api/admin/buckets/:id",
  requireAdmin,
  validate({ params: idParamSchema }),
  async (req, res) => {
    const { id } = req.validated.params;
    const parsed = parseBucketPayload(req.body);
    if (parsed.error) return res.status(400).json({ error: parsed.error });
    const d = parsed.data;

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const existing = await client.query("SELECT id FROM buckets WHERE id = $1 FOR UPDATE", [id]);
      if (!existing.rows.length) {
        await client.query("ROLLBACK");
        return res.status(404).json({ error: "Bucket not found." });
      }
      await client.query(
        `UPDATE buckets
         SET name = $1, description = $2, bundle_price = $3, delivery_fee = $4,
             badge_tag = $5, color = $6, active = $7, featured = $8, updated_at = NOW()
         WHERE id = $9`,
        [d.name, d.description, d.bundle_price, d.delivery_fee, d.badge_tag, d.color, d.active, d.featured, id]
      );
      await client.query("DELETE FROM bucket_items WHERE bucket_id = $1", [id]);
      for (const it of d.items) {
        await client.query(
          `INSERT INTO bucket_items (bucket_id, product_id, quantity, sort_order)
           VALUES ($1, $2, $3, $4)`,
          [id, it.product_id, it.quantity, it.sort_order]
        );
      }
      await recordAuditLog(client, {
        admin: req.user,
        ip: req.ip,
        action: "bucket.update",
        entityType: "bucket",
        entityId: String(id),
        summary: `Updated bucket "${d.name}" (${d.items.length} products, Rs. ${d.bundle_price})`,
        changes: { name: d.name, bundle_price: d.bundle_price, active: d.active, item_count: d.items.length },
      });
      await client.query("COMMIT");
      invalidateCatalogCache();
      const [updated] = await loadHydratedBuckets(pool, { ids: [id] });
      res.json({ bucket: updated });
    } catch (err) {
      await client.query("ROLLBACK");
      if (err?.code === "23503") {
        return res.status(400).json({ error: "One or more selected products do not exist." });
      }
      sendRouteError(req, res, "admin_bucket_update", err, "Could not update bucket.");
    } finally {
      client.release();
    }
  }
);

app.delete(
  "/api/admin/buckets/:id",
  requireAdmin,
  validate({ params: idParamSchema }),
  async (req, res) => {
    const { id } = req.validated.params;
    try {
      const del = await pool.query("DELETE FROM buckets WHERE id = $1 RETURNING id, name", [id]);
      if (!del.rows.length) {
        return res.status(404).json({ error: "Bucket not found." });
      }
      await recordAuditLog(pool, {
        admin: req.user,
        ip: req.ip,
        action: "bucket.delete",
        entityType: "bucket",
        entityId: String(id),
        summary: `Deleted bucket "${del.rows[0].name}"`,
        changes: { id, name: del.rows[0].name },
      });
      invalidateCatalogCache();
      res.json({ ok: true });
    } catch (err) {
      sendRouteError(req, res, "admin_bucket_delete", err, "Could not delete bucket.");
    }
  }
);

const SCHEMA_BASE = ["https:", "", "schema.org"].join("/");

const getBaseUrl = () =>
  String(process.env.APP_BASE_URL || `http://localhost:${PORT}`).replace(/\/$/, "");

const seoSlugify = (value) =>
  String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const stripHtmlText = (value, maxLen = 320) =>
  String(value || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);

const csvEscape = (value) => {
  const s = String(value ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

// ================= CENTRALIZED API / INTEGRATIONS HUB & ORDER CONFIRMATIONS =================
app.get("/api/admin/integrations", requireAdmin, async (req, res) => {
  try {
    const { rows } = await pool.query("SELECT * FROM api_configurations");
    const byKey = new Map(rows.map((r) => [r.provider_key, r]));
    const integrations = INTEGRATION_CATALOG.map((spec) =>
      formatIntegrationForAdmin(spec, byKey.get(spec.provider_key) || null)
    );
    res.json({ integrations });
  } catch (err) {
    sendRouteError(req, res, "admin_integrations_list", err, "Could not load API integrations.");
  }
});

app.put("/api/admin/integrations/:providerKey", requireAdmin, async (req, res) => {
  try {
    const providerKey = String(req.params.providerKey || "").trim().toLowerCase();
    const spec = INTEGRATION_MAP.get(providerKey);
    if (!spec) {
      return res.status(404).json({ error: "Unknown integration provider." });
    }

    const existingRes = await pool.query(
      "SELECT * FROM api_configurations WHERE provider_key = $1",
      [providerKey]
    );
    const existing = existingRes.rows[0] || null;
    const prevConfig =
      existing?.config_json && typeof existing.config_json === "object"
        ? existing.config_json
        : {};
    const prevSecrets = decryptSecretsObject(existing?.secrets_encrypted || "");

    const bodyConfig = req.body?.config && typeof req.body.config === "object" ? req.body.config : {};
    const bodySecrets = req.body?.secrets && typeof req.body.secrets === "object" ? req.body.secrets : {};

    const nextConfig = { ...prevConfig };
    const nextSecrets = { ...prevSecrets };
    if (req.body?.clear_secrets === true) {
      for (const field of spec.fields) {
        if (field.secret) delete nextSecrets[field.key];
      }
    }
    for (const field of spec.fields) {
      if (field.secret) {
        if (Object.prototype.hasOwnProperty.call(bodySecrets, field.key)) {
          const val = String(bodySecrets[field.key] || "").trim();
          if (val && val !== "••••••••") {
            nextSecrets[field.key] = val;
          } else if (req.body?.clear_secrets === true) {
            delete nextSecrets[field.key];
          }
        }
      } else if (Object.prototype.hasOwnProperty.call(bodyConfig, field.key)) {
        nextConfig[field.key] = String(bodyConfig[field.key] || "").trim().slice(0, 500);
      }
    }

    const enabled =
      req.body?.enabled === undefined ? Boolean(existing?.enabled) : Boolean(req.body.enabled);
    const mode = req.body?.mode === "live" ? "live" : "simulation";
    if (enabled && mode === "live") {
      const missingLive = spec.fields
        .filter((f) => !f.optional)
        .filter((f) => (f.secret ? !nextSecrets[f.key] : !nextConfig[f.key]))
        .map((f) => f.label);
      if (missingLive.length > 0) {
        return res.status(400).json({
          error: `Live mode requires all mandatory credentials: ${missingLive.join(", ")}.`,
          missing: missingLive,
        });
      }
    }
    const encrypted = encryptSecretsObject(nextSecrets);

    const { rows } = await pool.query(
      `INSERT INTO api_configurations (
         provider_key, category, display_name, enabled, mode, config_json, secrets_encrypted, updated_by, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, NOW())
       ON CONFLICT (provider_key) DO UPDATE SET
         enabled = EXCLUDED.enabled,
         mode = EXCLUDED.mode,
         config_json = EXCLUDED.config_json,
         secrets_encrypted = EXCLUDED.secrets_encrypted,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()
       RETURNING *`,
      [
        providerKey,
        spec.category,
        spec.display_name,
        enabled,
        mode,
        JSON.stringify(nextConfig),
        encrypted,
        req.user.id,
      ]
    );

    await recordAuditLog(pool, {
      admin: req.user,
      ip: req.ip,
      action: "integration.update",
      entityType: "integration",
      entityId: providerKey,
      summary: `Updated ${spec.display_name} (${mode}, enabled: ${enabled})`,
      changes: { enabled, mode, category: spec.category },
    });

    res.json({ integration: formatIntegrationForAdmin(spec, rows[0]) });
  } catch (err) {
    sendRouteError(req, res, "admin_integration_update", err, "Could not save API configuration.");
  }
});

app.post("/api/admin/integrations/:providerKey/test", requireAdmin, async (req, res) => {
  try {
    const providerKey = String(req.params.providerKey || "").trim().toLowerCase();
    const loaded = await loadIntegrationConfig(pool, providerKey);
    if (!loaded) {
      return res.status(404).json({ error: "Unknown integration provider." });
    }
    const result = testIntegrationReadiness(loaded);
    res.json(result);
  } catch (err) {
    sendRouteError(req, res, "admin_integration_test", err, "Could not test integration.");
  }
});

app.post(
  "/api/admin/orders/:id/send-confirmation",
  requireAdmin,
  validate({ params: idParamSchema }),
  async (req, res) => {
    try {
      const { id } = req.validated.params;
      const ordRes = await pool.query("SELECT * FROM orders WHERE id = $1", [id]);
      if (!ordRes.rows.length) {
        return res.status(404).json({ error: "Order not found." });
      }
      const order = ordRes.rows[0];
      if (["cancelled", "delivered"].includes(order.status)) {
        return res.status(400).json({
          error: `Cannot send dispatch confirmation for an order that is already ${order.status}.`,
        });
      }
      const addr =
        order.shipping_address && typeof order.shipping_address === "object"
          ? order.shipping_address
          : {};
      const customerName =
        [addr.first_name, addr.last_name].filter(Boolean).join(" ").trim() || "Customer";
      const formattedAddress = [addr.street_address, addr.city, addr.postal_code]
        .map((p) => String(p || "").trim())
        .filter(Boolean)
        .join(", ");
      const orderPayload = {
        ...order,
        customer_name: customerName,
        phone: String(addr.phone || "").trim(),
        city: String(addr.city || "").trim(),
      };
      const token = crypto.randomBytes(24).toString("base64url");
      const baseUrl = getBaseUrl();
      const confirmUrl = `${baseUrl}/confirm-order/${token}`;
      const delivery = await sendWhatsAppOrderConfirmation(pool, {
        order: orderPayload,
        confirmUrl,
        address: formattedAddress,
      });

      await pool.query(
        `UPDATE order_confirmations
         SET status = 'expired'
         WHERE order_id = $1 AND status = 'pending'`,
        [order.id]
      );

      const ins = await pool.query(
        `INSERT INTO order_confirmations (
           order_id, channel, action_token, status, message_preview, delivery_mode, expires_at
         ) VALUES ($1, 'whatsapp', $2, 'pending', $3, $4, NOW() + INTERVAL '72 hours')
         RETURNING id, order_id, channel, action_token, status, delivery_mode, message_preview, created_at, expires_at`,
        [order.id, token, delivery.messagePreview, delivery.mode]
      );

      await recordAuditLog(pool, {
        admin: req.user,
        ip: req.ip,
        action: "order.send_confirmation",
        entityType: "order",
        entityId: String(order.id),
        summary: `Sent ${delivery.mode} WhatsApp confirmation for ${order.order_number}`,
        changes: { mode: delivery.mode, order_number: order.order_number },
      });

      res.status(201).json({
        confirmation: ins.rows[0],
        confirm_url: confirmUrl,
        mode: delivery.mode,
      });
    } catch (err) {
      sendRouteError(req, res, "order_send_confirmation", err, "Could not send order confirmation.");
    }
  }
);

app.get("/api/confirmations/:token", trackIpLimiter, async (req, res) => {
  try {
    const token = String(req.params.token || "").trim();
    if (token.length < 12 || token.length > 120) {
      return res.status(400).json({ error: "Invalid confirmation token." });
    }
    const { rows } = await pool.query(
      `SELECT c.id, c.status, c.customer_note, c.responded_at, c.created_at, c.expires_at,
              o.id AS order_id,
              o.order_number,
              o.total_amount AS total,
              o.status AS order_status,
              COALESCE(o.shipping_address->>'street_address', '') AS shipping_address,
              COALESCE(o.shipping_address->>'city', '') AS city,
              COALESCE(NULLIF(TRIM(o.shipping_address->>'first_name'), ''), 'Customer') AS customer_name
       FROM order_confirmations c
       JOIN orders o ON o.id = c.order_id
       WHERE c.action_token = $1`,
      [token]
    );
    if (!rows.length) {
      return res.status(404).json({ error: "Confirmation link not found or expired." });
    }
    const conf = rows[0];
    const isTimeExpired = Boolean(conf.expires_at && new Date(conf.expires_at) < new Date());
    if (conf.status === "expired" || (conf.status === "pending" && isTimeExpired)) {
      if (conf.status === "pending" && isTimeExpired) {
        await pool.query("UPDATE order_confirmations SET status = 'expired' WHERE id = $1 AND status = 'pending'", [conf.id]);
      }
      return res.status(410).json({
        error: "This confirmation link has expired. Please use the latest WhatsApp message link or contact support.",
        status: "expired",
      });
    }
    res.json({ confirmation: conf });
  } catch (err) {
    sendRouteError(req, res, "confirmation_get", err, "Could not load confirmation.");
  }
});

app.post("/api/confirmations/:token/respond", trackIpLimiter, async (req, res) => {
  const client = await pool.connect();
  try {
    const token = String(req.params.token || "").trim();
    const decision = String(req.body?.decision || "").trim().toLowerCase();
    const note = String(req.body?.note || "").trim().slice(0, 500);
    if (!["confirm", "cancel", "keep", "update_address"].includes(decision)) {
      return res.status(400).json({ error: "Decision must be confirm, cancel, keep, or update_address." });
    }

    await client.query("BEGIN");
    const cRes = await client.query(
      `SELECT c.*,
              o.id AS ord_id,
              o.order_number,
              o.status AS ord_status,
              o.stock_restored AS ord_stock_restored,
              o.user_id AS ord_user_id,
              o.shipping_address AS ord_shipping_address,
              COALESCE(NULLIF(TRIM(CONCAT(o.shipping_address->>'first_name', ' ', o.shipping_address->>'last_name')), ''), 'Customer') AS customer_name
       FROM order_confirmations c
       JOIN orders o ON o.id = c.order_id
       WHERE c.action_token = $1
       FOR UPDATE OF c, o`,
      [token]
    );
    if (!cRes.rows.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Confirmation link not found." });
    }
    const conf = cRes.rows[0];
    const isTimeExpired = Boolean(conf.expires_at && new Date(conf.expires_at) < new Date());
    if (conf.status === "expired" || (conf.status === "pending" && isTimeExpired)) {
      if (conf.status === "pending" && isTimeExpired) {
        await client.query("UPDATE order_confirmations SET status = 'expired' WHERE id = $1", [conf.id]);
        await client.query("COMMIT");
      } else {
        await client.query("ROLLBACK");
      }
      return res.status(410).json({
        error: "This confirmation link has expired. Please use the latest WhatsApp message link or contact support.",
        status: "expired",
        order_status: conf.ord_status,
      });
    }
    if (decision === "update_address") {
      if (conf.status !== "pending") {
        await client.query("ROLLBACK");
        return res.status(409).json({
          error: "Address can only be updated while this confirmation link is still pending.",
          status: conf.status,
          order_status: conf.ord_status,
        });
      }
      if (["shipped", "delivered", "cancelled"].includes(conf.ord_status)) {
        await client.query("COMMIT");
        return res.json({
          status: conf.status,
          order_status: conf.ord_status,
          already_dispatched: ["shipped", "delivered"].includes(conf.ord_status),
          message:
            conf.ord_status === "cancelled"
              ? `Order ${conf.order_number} is already cancelled.`
              : `Your order ${conf.order_number} is already ${conf.ord_status}, so the delivery address can no longer be changed.`,
        });
      }
      const newAddress = String(req.body?.address || "").trim().slice(0, 300);
      if (newAddress.length < 6 || !/[a-z]/i.test(newAddress) || /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(newAddress)) {
        await client.query("ROLLBACK");
        return res.status(400).json({
          error: "Please enter a valid delivery address (at least 6 characters, with area words, no email).",
        });
      }
      await client.query(
        `UPDATE orders
         SET shipping_address = jsonb_set(COALESCE(shipping_address, '{}'::jsonb), '{street_address}', to_jsonb($2::text), true),
             updated_at = NOW()
         WHERE id = $1`,
        [conf.ord_id, newAddress]
      );
      await recordOrderStatusEvent(client, {
        orderId: conf.ord_id,
        status: conf.ord_status,
        note: `Customer updated delivery address via WhatsApp link: ${newAddress}`,
        actorType: "customer",
        actorId: null,
      });
      const adminsRes = await client.query("SELECT id FROM users WHERE role = 'admin'");
      for (const adm of adminsRes.rows) {
        await client.query(
          `INSERT INTO notifications (
             user_id, type, title, body, link_url, entity_type, entity_id
           ) VALUES ($1, 'push', $2, $3, '/admin', 'order', $4)`,
          [
            adm.id,
            `Address Updated: ${conf.order_number}`,
            `Customer updated delivery address for ${conf.order_number} to: ${newAddress}`,
            String(conf.ord_id),
          ]
        );
      }
      invalidateNotifCache();
      await client.query("COMMIT");
      return res.json({
        status: conf.status,
        order_status: conf.ord_status,
        shipping_address: newAddress,
        address_updated: true,
      });
    }

    if (decision === "keep") {
      const keepStatus = conf.status === "pending" ? "confirmed" : conf.status;
      await client.query(
        `UPDATE order_confirmations
         SET status = $2, customer_note = CASE WHEN $3 <> '' THEN $3 ELSE customer_note END, responded_at = NOW()
         WHERE id = $1`,
        [conf.id, keepStatus, note]
      );
      await client.query("COMMIT");
      return res.json({
        status: keepStatus,
        order_status: conf.ord_status,
        kept: true,
      });
    }

    if (conf.status !== "pending" && !(conf.status === "confirmed" && decision === "cancel")) {
      await client.query("COMMIT");
      return res.json({
        status: conf.status,
        order_status: conf.ord_status,
        already_responded: true,
      });
    }

    if (decision === "cancel" && ["shipped", "delivered"].includes(conf.ord_status)) {
      const adminsRes = await client.query("SELECT id FROM users WHERE role = 'admin'");
      for (const adm of adminsRes.rows) {
        await client.query(
          `INSERT INTO notifications (
             user_id, type, title, body, link_url, entity_type, entity_id
           ) VALUES ($1, 'push', $2, $3, '/admin', 'order', $4)`,
          [
            adm.id,
            `Cancel Request (Already ${conf.ord_status}): ${conf.order_number}`,
            `Customer tried to cancel ${conf.order_number} after it was already ${conf.ord_status}${note ? ` — ${note}` : ""}.`,
            String(conf.ord_id),
          ]
        );
      }
      invalidateNotifCache();
      await client.query("COMMIT");
      return res.json({
        status: conf.status,
        order_status: conf.ord_status,
        already_dispatched: true,
        message:
          conf.ord_status === "delivered"
            ? `Your order ${conf.order_number} has already been delivered.`
            : `Your order ${conf.order_number} is already dispatched and on its way to you.`,
      });
    }

    const nextConfStatus = decision === "cancel" ? "cancelled" : "confirmed";
    await client.query(
      `UPDATE order_confirmations
       SET status = $2, customer_note = $3, responded_at = NOW()
       WHERE id = $1`,
      [conf.id, nextConfStatus, note]
    );

    let nextOrderStatus = conf.ord_status;
    let stockRestoredNow = false;
    if (decision === "confirm" && conf.ord_status === "pending") {
      nextOrderStatus = "confirmed";
      await client.query(
        "UPDATE orders SET status = 'confirmed', updated_at = NOW() WHERE id = $1",
        [conf.ord_id]
      );
      await recordOrderStatusEvent(client, {
        orderId: conf.ord_id,
        status: "confirmed",
        note: note
          ? `Customer confirmed dispatch via confirmation link: ${note}`
          : "Customer confirmed dispatch via confirmation link.",
        actorType: "customer",
        actorId: null,
      });
    } else if (decision === "cancel" && ["pending", "confirmed", "processing"].includes(conf.ord_status)) {
      nextOrderStatus = "cancelled";
      if (!conf.ord_stock_restored) {
        await restoreOrderStockOnce(client, conf.ord_id, Boolean(conf.ord_stock_restored));
      }
      await client.query(
        `UPDATE orders
         SET status = 'cancelled',
             stock_restored = TRUE,
             cancel_reason = $2,
             cancelled_at = NOW(),
             updated_at = NOW()
         WHERE id = $1`,
        [
          conf.ord_id,
          note
            ? `Customer cancelled dispatch via WhatsApp link: ${note}`
            : "Customer cancelled dispatch via WhatsApp link.",
        ]
      );
      await recordOrderStatusEvent(client, {
        orderId: conf.ord_id,
        status: "cancelled",
        note: note
          ? `Customer cancelled dispatch via confirmation link: ${note}`
          : "Customer cancelled dispatch via confirmation link.",
        actorType: "customer",
        actorId: null,
      });
      await recalculateCustomerScore(client, {
        userId: conf.ord_user_id || null,
        email: conf.ord_shipping_address?.email || "",
        phone: conf.ord_shipping_address?.phone || "",
      });
      stockRestoredNow = true;

      // Notify every admin user immediately inside the notification bell!
      const adminsRes = await client.query("SELECT id FROM users WHERE role = 'admin'");
      for (const adm of adminsRes.rows) {
        await client.query(
          `INSERT INTO notifications (
             user_id, type, title, body, link_url, entity_type, entity_id
           ) VALUES ($1, 'push', $2, $3, '/admin', 'order', $4)`,
          [
            adm.id,
            `Order Cancelled: ${conf.order_number}`,
            `Customer cancelled dispatch for ${conf.order_number}${note ? ` — ${note}` : ""}.`,
            String(conf.ord_id),
          ]
        );
      }
      invalidateNotifCache();
    }

    await client.query("COMMIT");
    if (stockRestoredNow) invalidateCatalogCache();
    res.json({
      status: nextConfStatus,
      order_status: nextOrderStatus,
    });
  } catch (err) {
    await client.query("ROLLBACK");
    sendRouteError(req, res, "confirmation_respond", err, "Could not process confirmation.");
  } finally {
    client.release();
  }
});

// ================= META WHATSAPP CLOUD API WEBHOOK =================
app.get("/api/webhooks/whatsapp", async (req, res) => {
  try {
    const mode = String(req.query["hub.mode"] || "");
    const verifyToken = String(req.query["hub.verify_token"] || "");
    const challenge = String(req.query["hub.challenge"] || "");
    const loaded = await loadIntegrationConfig(pool, "meta_whatsapp");
    if (mode === "subscribe" && verifyWhatsAppWebhookToken(loaded, verifyToken)) {
      return res.status(200).send(challenge);
    }
    return res.status(403).json({ error: "Webhook verification failed." });
  } catch (err) {
    sendRouteError(req, res, "whatsapp_webhook_verify", err, "Could not verify WhatsApp webhook.");
  }
});

app.post("/api/webhooks/whatsapp", async (req, res) => {
  try {
    const loadedWa = await loadIntegrationConfig(pool, "meta_whatsapp");
    const sigCheck = verifyWhatsAppWebhookSignature(
      loadedWa,
      req.rawBody,
      req.headers["x-hub-signature-256"]
    );
    if (sigCheck.configured && !sigCheck.valid) {
      return res.status(401).json({ error: sigCheck.reason || "Invalid webhook signature." });
    }
    if (!sigCheck.configured && loadedWa?.mode === "live" && process.env.NODE_ENV === "production") {
      return res.status(401).json({ error: "Meta App Secret is required in live production mode." });
    }
    const entries = Array.isArray(req.body?.entry) ? req.body.entry : [];
    for (const entry of entries) {
      const changes = Array.isArray(entry?.changes) ? entry.changes : [];
      for (const change of changes) {
        const messages = Array.isArray(change?.value?.messages) ? change.value.messages : [];
        for (const msg of messages) {
          const fromPhone = String(msg?.from || "").replace(/[^\d]/g, "");
          const textBody = String(
            msg?.text?.body ||
              msg?.button?.text ||
              msg?.interactive?.button_reply?.title ||
              msg?.interactive?.button_reply?.id ||
              msg?.interactive?.list_reply?.title ||
              msg?.interactive?.list_reply?.id ||
              ""
          ).trim();
          if (!fromPhone || !textBody) continue;
          const intent = detectCustomerReplyIntent(textBody);

          const last10 = fromPhone.slice(-10);
          if (last10.length < 10) continue;

          const ordRes = await pool.query(
            `SELECT id, order_number, status, courier_name, tracking_number
             FROM orders
             WHERE RIGHT(REGEXP_REPLACE(COALESCE(shipping_address->>'phone', ''), '[^0-9]', '', 'g'), 10) = $1
             ORDER BY created_at DESC, id DESC
             LIMIT 1`,
            [last10]
          );
          if (!ordRes.rows.length) continue;

          const ord = ordRes.rows[0];
          let confirmUrl = "";
          if ((intent === "cancel" || intent === "address_change" || intent === "unknown") && ["pending", "confirmed", "processing"].includes(ord.status)) {
            const token = crypto.randomBytes(24).toString("base64url");
            const qParam = intent === "address_change" ? "address" : intent === "cancel" ? "cancel" : "concern";
            confirmUrl = `${getBaseUrl()}/confirm-order/${token}?intent=${qParam}`;
            await pool.query(
              `UPDATE order_confirmations SET status = 'expired' WHERE order_id = $1 AND status = 'pending'`,
              [ord.id]
            );
            await pool.query(
              `INSERT INTO order_confirmations (
                 order_id, channel, action_token, status, message_preview, delivery_mode
               ) VALUES ($1, 'whatsapp', $2, 'pending', $3, 'live')`,
              [ord.id, token, `Customer message (${intent}): ${textBody.slice(0, 200)}`]
            );
          } else if ((intent === "phone_change" || intent === "reschedule") && !["delivered", "cancelled"].includes(ord.status)) {
            const adminsRes = await pool.query("SELECT id FROM users WHERE role = 'admin'");
            const titleLabel = intent === "phone_change" ? "Phone Change Request" : "Delivery Reschedule Request";
            for (const adm of adminsRes.rows) {
              await pool.query(
                `INSERT INTO notifications (
                   user_id, type, title, body, link_url, entity_type, entity_id
                 ) VALUES ($1, 'push', $2, $3, '/admin', 'order', $4)`,
                [
                  adm.id,
                  `${titleLabel}: ${ord.order_number}`,
                  `Customer message: "${textBody.slice(0, 220)}"`,
                  String(ord.id),
                ]
              );
            }
            invalidateNotifCache();
          } else if (intent === "confirm" && ord.status === "pending") {
            await pool.query("UPDATE orders SET status = 'confirmed', updated_at = NOW() WHERE id = $1", [ord.id]);
            await pool.query(
              `UPDATE order_confirmations
               SET status = 'confirmed', responded_at = NOW()
               WHERE order_id = $1 AND status = 'pending'`,
              [ord.id]
            );
            await recordOrderStatusEvent(pool, {
              orderId: ord.id,
              status: "confirmed",
              note: `Customer confirmed order via WhatsApp reply: ${textBody.slice(0, 120)}`,
              actorType: "customer",
              actorId: null,
            });
          }

          const reply = buildCustomerReply({
            intent,
            orderNumber: ord.order_number,
            orderStatus: intent === "confirm" && ord.status === "pending" ? "confirmed" : ord.status,
            confirmUrl,
            courierName: ord.courier_name || "",
            trackingNumber: ord.tracking_number || "",
          });
          if (reply.message) {
            await sendWhatsAppTextReply(pool, { phone: fromPhone, message: reply.message });
          }
        }
      }
    }
    res.status(200).json({ received: true });
  } catch (err) {
    console.error("[whatsapp_webhook_message]", err?.message || err);
    res.status(200).json({ received: true });
  }
});

app.post(
  "/api/admin/orders/:id/simulate-reply",
  requireAdmin,
  validate({ params: idParamSchema }),
  async (req, res) => {
    try {
      const { id } = req.validated.params;
      const text = String(req.body?.message || "").trim();
      if (!text) return res.status(400).json({ error: "Message text is required." });
      const ordRes = await pool.query(
        "SELECT id, order_number, status, courier_name, tracking_number FROM orders WHERE id = $1",
        [id]
      );
      if (!ordRes.rows.length) return res.status(404).json({ error: "Order not found." });
      const ord = ordRes.rows[0];
      const classification = classifyCustomerMessage(text);
      const reply = buildCustomerReply({
        intent: classification.intent,
        orderNumber: ord.order_number,
        orderStatus: ord.status,
        courierName: ord.courier_name || "",
        trackingNumber: ord.tracking_number || "",
      });
      res.json({
        intent: classification.intent,
        classification,
        order_status: ord.status,
        reply,
      });
    } catch (err) {
      sendRouteError(req, res, "order_simulate_reply", err, "Could not simulate reply.");
    }
  }
);

// ================= CENTRALIZED NOTIFICATIONS (Q&A REPLIES + ADMIN PUSH) =================
const NOTIF_CACHE_TTL_MS = 15_000;
const notifCache = new Map();

function invalidateNotifCache(userId = null) {
  if (userId == null) {
    notifCache.clear();
    return;
  }
  notifCache.delete(`u:${userId}`);
}

function getCachedNotifs(key) {
  const hit = notifCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.ts > NOTIF_CACHE_TTL_MS) {
    notifCache.delete(key);
    return null;
  }
  return hit.data;
}

function setCachedNotifs(key, data) {
  if (notifCache.size > 500) {
    const firstKey = notifCache.keys().next().value;
    if (firstKey !== undefined) notifCache.delete(firstKey);
  }
  notifCache.set(key, { ts: Date.now(), data });
}

function sanitizeNotifUrl(val) {
  const raw = String(val || "").trim();
  if (!raw) return "";
  if (raw.startsWith("/")) return raw.slice(0, 500);
  if (/^https?:\/\//i.test(raw)) return raw.slice(0, 500);
  return "";
}

app.get("/api/notifications", async (req, res) => {
  const userId = req.user?.id || null;
  const cacheKey = userId ? `u:${userId}` : "guest";
  try {
    const cached = getCachedNotifs(cacheKey);
    if (cached) return res.json(cached);

    if (!userId) {
      const { rows } = await pool.query(
        `SELECT id, type, title, body, image_url, link_url, entity_type, entity_id, created_at
         FROM notifications
         WHERE user_id IS NULL
         ORDER BY created_at DESC
         LIMIT 20`
      );
      const payload = {
        notifications: rows.map((r) => ({ ...r, is_read: false })),
        unread_count: rows.length,
      };
      setCachedNotifs(cacheKey, payload);
      return res.json(payload);
    }

    const { rows } = await pool.query(
      `SELECT n.id, n.type, n.title, n.body, n.image_url, n.link_url,
              n.entity_type, n.entity_id, n.created_at,
              (nr.notification_id IS NOT NULL) AS is_read,
              COUNT(*) FILTER (WHERE nr.notification_id IS NULL) OVER ()::int AS unread_count
       FROM notifications n
       LEFT JOIN notification_reads nr
         ON nr.notification_id = n.id AND nr.user_id = $1
       WHERE n.user_id = $1 OR n.user_id IS NULL
       ORDER BY n.created_at DESC
       LIMIT 30`,
      [userId]
    );
    const unreadCount = Number(rows[0]?.unread_count || 0);
    const payload = {
      notifications: rows.map(({ unread_count: _uc, ...rest }) => rest),
      unread_count: unreadCount,
    };
    setCachedNotifs(cacheKey, payload);
    res.json(payload);
  } catch (err) {
    sendRouteError(req, res, "notifications_list", err, "Could not load notifications.");
  }
});

app.post("/api/notifications/read-all", requireAuth, async (req, res) => {
  try {
    await pool.query(
      `INSERT INTO notification_reads (notification_id, user_id)
       SELECT n.id, $1
       FROM notifications n
       WHERE (n.user_id = $1 OR n.user_id IS NULL)
         AND NOT EXISTS (
           SELECT 1 FROM notification_reads nr
           WHERE nr.notification_id = n.id AND nr.user_id = $1
         )
       ON CONFLICT (notification_id, user_id) DO NOTHING`,
      [req.user.id]
    );
    invalidateNotifCache(req.user.id);
    res.json({ ok: true });
  } catch (err) {
    sendRouteError(req, res, "notifications_read_all", err, "Could not mark notifications read.");
  }
});

app.post(
  "/api/notifications/:id/read",
  requireAuth,
  validate({ params: idParamSchema }),
  async (req, res) => {
    try {
      const { id } = req.validated.params;
      await pool.query(
        `INSERT INTO notification_reads (notification_id, user_id)
         SELECT n.id, $2
         FROM notifications n
         WHERE n.id = $1 AND (n.user_id = $2 OR n.user_id IS NULL)
         ON CONFLICT (notification_id, user_id) DO NOTHING`,
        [id, req.user.id]
      );
      invalidateNotifCache(req.user.id);
      res.json({ ok: true });
    } catch (err) {
      sendRouteError(req, res, "notification_read_one", err, "Could not mark notification read.");
    }
  }
);

app.get("/api/admin/notifications", requireAdmin, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT n.id, n.type, n.title, n.body, n.image_url, n.link_url, n.created_at,
              COUNT(nr.user_id)::int AS read_count
       FROM notifications n
       LEFT JOIN notification_reads nr ON nr.notification_id = n.id
       WHERE n.user_id IS NULL AND n.type = 'push'
       GROUP BY n.id
       ORDER BY n.created_at DESC
       LIMIT 50`
    );
    res.json({ notifications: rows });
  } catch (err) {
    sendRouteError(req, res, "admin_notifications_list", err, "Could not load push notifications.");
  }
});

app.post("/api/admin/notifications", requireAdmin, async (req, res) => {
  try {
    const title = String(req.body?.title || "").trim().slice(0, 180);
    const body = String(req.body?.body || "").trim().slice(0, 1000);
    const imageUrl = sanitizeNotifUrl(req.body?.image_url);
    const linkUrl = sanitizeNotifUrl(req.body?.link_url);
    if (title.length < 2) {
      return res.status(400).json({ error: "Notification title must be at least 2 characters." });
    }
    const { rows } = await pool.query(
      `INSERT INTO notifications (user_id, type, title, body, image_url, link_url, created_by)
       VALUES (NULL, 'push', $1, $2, $3, $4, $5)
       RETURNING id, type, title, body, image_url, link_url, created_at`,
      [title, body, imageUrl, linkUrl, req.user.id]
    );
    await recordAuditLog(pool, {
      admin: req.user,
      ip: req.ip,
      action: "notification.push",
      entityType: "notification",
      entityId: String(rows[0].id),
      summary: `Sent push notification "${title}"`,
      changes: { title, has_image: Boolean(imageUrl), link_url: linkUrl },
    });
    invalidateNotifCache();
    res.status(201).json({ notification: { ...rows[0], read_count: 0 } });
  } catch (err) {
    sendRouteError(req, res, "admin_notification_create", err, "Could not send push notification.");
  }
});

app.delete(
  "/api/admin/notifications/:id",
  requireAdmin,
  validate({ params: idParamSchema }),
  async (req, res) => {
    try {
      const { id } = req.validated.params;
      const del = await pool.query(
        "DELETE FROM notifications WHERE id = $1 AND user_id IS NULL RETURNING id, title",
        [id]
      );
      if (!del.rows.length) {
        return res.status(404).json({ error: "Push notification not found." });
      }
      await recordAuditLog(pool, {
        admin: req.user,
        ip: req.ip,
        action: "notification.delete",
        entityType: "notification",
        entityId: String(id),
        summary: `Deleted push notification "${del.rows[0].title}"`,
        changes: { id },
      });
      invalidateNotifCache();
      res.json({ ok: true });
    } catch (err) {
      sendRouteError(req, res, "admin_notification_delete", err, "Could not delete notification.");
    }
  }
);

app.get("/api/catalog/feed.json", async (req, res) => {
  const baseUrl = getBaseUrl();
  try {
    const cached = getCachedEndpoint("catalog_feed_json");
    if (cached) return res.json(cached);

    const [{ rows: prodRows }, buckets] = await Promise.all([
      pool.query(
        `SELECT p.id, p.sku, p.name, p.description, p.price, p.compare_at_price, p.stock,
                p.status, p.attributes, p.meta_title, p.meta_description, p.meta_keywords,
                p.updated_at, c.name AS category_name,
                (SELECT pi.url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.sort_order ASC, pi.id ASC LIMIT 1) AS primary_image_url,
                (SELECT COALESCE(json_agg(pi.url ORDER BY pi.sort_order ASC, pi.id ASC), '[]'::json) FROM product_images pi WHERE pi.product_id = p.id) AS gallery_images
         FROM products p
         JOIN categories c ON c.id = p.category_id
         WHERE p.status = 'active'
         ORDER BY p.id ASC`
      ),
      loadHydratedBuckets(pool, { onlyActive: true }),
    ]);

    const products = prodRows.map((p) => {
      const attrs = p.attributes && typeof p.attributes === "object" ? p.attributes : {};
      const slug = seoSlugify(p.name) || "product";
      const url = `${baseUrl}/product/${slug}-${p.id}`;
      const plainDesc = p.meta_description || stripHtmlText(p.description, 320);
      return {
        "@type": "Product",
        id: p.id,
        sku: p.sku,
        name: p.name,
        meta_title: p.meta_title || `${p.name} — Vibe It`,
        meta_description: plainDesc,
        meta_keywords: p.meta_keywords || `${p.name}, ${p.category_name}, Vibe It, Pakistan`,
        category: p.category_name,
        brand: "Vibe It",
        url,
        image_url: resolveAbsoluteImageUrl(p.primary_image_url || attrs.image_url, baseUrl),
        additional_images: (Array.isArray(p.gallery_images) ? p.gallery_images.slice(1) : []).map((u) => resolveAbsoluteImageUrl(u, baseUrl)).filter(Boolean),
        google_product_category: mapGoogleProductCategory(p.category_name),
        price: Number(p.price),
        compare_at_price: p.compare_at_price ? Number(p.compare_at_price) : null,
        currency: "PKR",
        stock: Number(p.stock),
        availability: Number(p.stock) > 0 ? `${SCHEMA_BASE}/InStock` : `${SCHEMA_BASE}/OutOfStock`,
        badge: attrs.tag || "",
        updated_at: p.updated_at,
      };
    });

    const payload = {
      "@context": SCHEMA_BASE,
      store: "Vibe It",
      country: "PK",
      currency: "PKR",
      updated_at: new Date().toISOString(),
      sitemap_url: `${baseUrl}/sitemap.xml`,
      llms_url: `${baseUrl}/llms.txt`,
      products_count: products.length,
      buckets_count: buckets.length,
      products,
      buckets: buckets.map((b) => ({
        id: b.id,
        name: b.name,
        description: b.description,
        bundle_price: Number(b.bundle_price),
        original_total: Number(b.original_total),
        savings: Number(b.savings),
        delivery_fee: b.delivery_fee == null ? null : Number(b.delivery_fee),
        currency: "PKR",
        items: (b.items || []).map((it) => ({
          product_id: it.product_id,
          name: it.name,
          quantity: it.quantity,
        })),
      })),
    };

    setCachedEndpoint("catalog_feed_json", payload);
    res.json(payload);
  } catch (err) {
    sendRouteError(req, res, "catalog_feed_json", err, "Could not generate JSON catalog feed.");
  }
});

app.get("/api/catalog/feed.csv", async (req, res) => {
  const baseUrl = getBaseUrl();
  try {
    const cached = getCachedEndpoint("catalog_feed_csv");
    if (cached) return res.type("text/csv; charset=utf-8").send(cached);

    const { rows } = await pool.query(
      `SELECT p.id, p.sku, p.name, p.description, p.price, p.stock,
              p.attributes, p.meta_title, p.meta_description, c.name AS category_name,
              (SELECT pi.url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.sort_order ASC, pi.id ASC LIMIT 1) AS primary_image_url,
              (SELECT COALESCE(json_agg(pi.url ORDER BY pi.sort_order ASC, pi.id ASC), '[]'::json) FROM product_images pi WHERE pi.product_id = p.id) AS gallery_images
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE p.status = 'active'
       ORDER BY p.id ASC`
    );

    const headers = [
      "id",
      "title",
      "description",
      "link",
      "image_link",
      "additional_image_link",
      "availability",
      "price",
      "brand",
      "condition",
      "product_type",
      "mpn",
      "google_product_category",
    ];
    const lines = [headers.join(",")];
    for (const p of rows) {
      const attrs = p.attributes && typeof p.attributes === "object" ? p.attributes : {};
      const slug = seoSlugify(p.name) || "product";
      const primaryImg = resolveAbsoluteImageUrl(p.primary_image_url || attrs.image_url, baseUrl);
      const extraImgs = (Array.isArray(p.gallery_images) ? p.gallery_images.slice(1, 10) : [])
        .map((u) => resolveAbsoluteImageUrl(u, baseUrl))
        .filter(Boolean)
        .join(",");
      const row = [
        p.id,
        p.meta_title || p.name,
        p.meta_description || stripHtmlText(p.description, 320),
        `${baseUrl}/product/${slug}-${p.id}`,
        primaryImg,
        extraImgs,
        Number(p.stock) > 0 ? "in_stock" : "out_of_stock",
        `${Number(p.price)} PKR`,
        "Vibe It",
        "new",
        p.category_name,
        p.sku,
        mapGoogleProductCategory(p.category_name),
      ];
      lines.push(row.map(csvEscape).join(","));
    }
    const csv = lines.join("\n") + "\n";
    setCachedEndpoint("catalog_feed_csv", csv);
    res.type("text/csv; charset=utf-8").send(csv);
  } catch (err) {
    sendRouteError(req, res, "catalog_feed_csv", err, "Could not generate CSV catalog feed.");
  }
});

app.use("/api", (req, res) => {
  res.status(404).json({
    error: "API endpoint not found.",
    requestId: req.requestId,
  });
});

app.use(
  createSeoRouter({
    pool,
    distDir: DIST_DIR,
    getBaseUrl,
    getCachedEndpoint,
    setCachedEndpoint,
    loadHydratedBuckets,
    logServerError,
  })
);

if (fs.existsSync(path.join(DIST_DIR, "index.html"))) {
  app.use(express.static(DIST_DIR, { index: false }));
  app.get("/{*splat}", createSpaSeoHandler({ pool, distDir: DIST_DIR, getBaseUrl, logServerError }));
}

app.use(globalErrorHandler);

validateIntegrationsEnv();
await initDatabase();
app.listen(PORT, "0.0.0.0", () => {
  console.log(`Vibe It PostgreSQL API server running on http://0.0.0.0:${PORT}`);
});
