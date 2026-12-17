import "./env.js";
import nodemailer from "nodemailer";

let cachedSmtpTransporter = null;

function getAppBaseUrl() {
  return String(process.env.APP_BASE_URL || "http://localhost:5173")
    .trim()
    .replace(/\/+$/, "");
}

function getEmailFrom() {
  return String(process.env.EMAIL_FROM || "VIBE.pk <no-reply@vibe.pk>").trim();
}

function getSmtpTransporter() {
  if (cachedSmtpTransporter) return cachedSmtpTransporter;
  const host = (process.env.SMTP_HOST || "").trim();
  if (!host) return null;

  const port = Number(process.env.SMTP_PORT || 587);
  const secure =
    process.env.SMTP_SECURE === "true" ||
    process.env.SMTP_SECURE === "1" ||
    port === 465;
  const user = (process.env.SMTP_USER || "").trim();
  const pass = process.env.SMTP_PASS || "";

  cachedSmtpTransporter = nodemailer.createTransport({
    host,
    port,
    secure,
    ...(user ? { auth: { user, pass } } : {}),
  });
  return cachedSmtpTransporter;
}

export async function sendTransactionalEmail({ to, subject, text, html }) {
  const resendApiKey = (process.env.RESEND_API_KEY || "").trim();
  const from = getEmailFrom();

  // 1. Resend HTTPS API when RESEND_API_KEY is configured
  if (resendApiKey) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        text,
        html,
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Resend API responded with HTTP ${res.status}: ${errText.slice(0, 200)}`);
    }
    return { provider: "resend" };
  }

  // 2. Nodemailer SMTP when SMTP_HOST is configured
  const transporter = getSmtpTransporter();
  if (transporter) {
    await transporter.sendMail({
      from,
      to,
      subject,
      text,
      html,
    });
    return { provider: "smtp" };
  }

  // 3. Production safety guard vs non-production console transport
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "[mailer] Email provider not configured in production. Set RESEND_API_KEY or SMTP_HOST."
    );
  }

  console.log(
    JSON.stringify({
      level: "info",
      context: "dev_mailer",
      to,
      subject,
      text,
      timestamp: new Date().toISOString(),
    })
  );
  return { provider: "console" };
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function sendVerificationEmail({ to, name, token }) {
  const verifyUrl = `${getAppBaseUrl()}/account?verify_token=${encodeURIComponent(token)}`;
  const firstName = String(name || "there").split(" ")[0];
  const safeName = escapeHtml(firstName);

  const subject = "Verify your VIBE.pk email address";
  const text = `Hi ${firstName},\n\nWelcome to VIBE.pk! Please verify your email address by opening the link below (valid for 24 hours):\n\n${verifyUrl}\n\nIf you did not create this account, you can safely ignore this email.`;
  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#140e1c;">
      <h2 style="color:#8A2BE2;margin:0 0 12px;">vibe.</h2>
      <p>Hi ${safeName},</p>
      <p>Welcome to <strong>VIBE.pk</strong>! Verify your email address to secure your account and link your order history:</p>
      <p style="margin:24px 0;">
        <a href="${verifyUrl}" style="background:#8A2BE2;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:700;display:inline-block;">
          Verify Email Address
        </a>
      </p>
      <p style="font-size:12px;color:#68636e;">This link expires in 24 hours. If you did not sign up, you can ignore this message.</p>
    </div>
  `;

  return sendTransactionalEmail({ to, subject, text, html });
}

export async function sendPasswordResetEmail({ to, name, token }) {
  const resetUrl = `${getAppBaseUrl()}/account?reset_token=${encodeURIComponent(token)}`;
  const firstName = String(name || "there").split(" ")[0];
  const safeName = escapeHtml(firstName);

  const subject = "Reset your VIBE.pk password";
  const text = `Hi ${firstName},\n\nWe received a request to reset your VIBE.pk password. Open the link below within 30 minutes to set a new password:\n\n${resetUrl}\n\nIf you did not request a password reset, no changes have been made to your account.`;
  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#140e1c;">
      <h2 style="color:#8A2BE2;margin:0 0 12px;">vibe.</h2>
      <p>Hi ${safeName},</p>
      <p>We received a request to reset your <strong>VIBE.pk</strong> password. Click below within 30 minutes to choose a new password:</p>
      <p style="margin:24px 0;">
        <a href="${resetUrl}" style="background:#140e1c;color:#CCFF00;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:700;display:inline-block;">
          Reset Password
        </a>
      </p>
      <p style="font-size:12px;color:#68636e;">If you did not request this reset, you can safely ignore this email.</p>
    </div>
  `;

  return sendTransactionalEmail({ to, subject, text, html });
}
