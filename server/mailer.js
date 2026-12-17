import "./env.js";
import nodemailer from "nodemailer";

let cachedSmtpTransporter = null;

function getAppBaseUrl() {
  return String(process.env.APP_BASE_URL || "http://localhost:5173")
    .trim()
    .replace(/\/+$/, "");
}

function getEmailFrom() {
  return String(process.env.EMAIL_FROM || "Vibe It <no-reply@vibeit.pk>").trim();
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

  const subject = "Verify your Vibe It email address";
  const text = `Hi ${firstName},\n\nWelcome to Vibe It! Please verify your email address by opening the link below (valid for 24 hours):\n\n${verifyUrl}\n\nIf you did not create this account, you can safely ignore this email.`;
  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#140e1c;">
      <h2 style="color:#8A2BE2;margin:0 0 12px;">vibe.</h2>
      <p>Hi ${safeName},</p>
      <p>Welcome to <strong>Vibe It</strong>! Verify your email address to secure your account and link your order history:</p>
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

function formatPkr(amount) {
  return `Rs. ${Number(amount || 0).toLocaleString("en-PK")}`;
}

export async function sendOrderConfirmationEmail({ to, order }) {
  if (!to || !order) return null;
  const firstName = escapeHtml(order.first_name || "there");
  const orderNum = escapeHtml(order.order_number);
  const trackUrl = `${getAppBaseUrl()}/account`;
  const items = Array.isArray(order.items) ? order.items : [];
  const itemsHtml = items
    .map(
      (i) =>
        `<tr><td style="padding:6px 0;border-bottom:1px solid #eee;">${escapeHtml(
          i.name
        )} × ${Number(i.quantity)}</td><td style="padding:6px 0;border-bottom:1px solid #eee;text-align:right;font-weight:600;">${formatPkr(
          i.line_total
        )}</td></tr>`
    )
    .join("");

  const subject = `Order Confirmed: ${order.order_number} — Vibe It`;
  const text = `Hi ${order.first_name || "there"},\n\nThank you for shopping with Vibe It! Your order ${order.order_number} has been received.\nTotal: ${formatPkr(
    order.total
  )}\nPayment method: ${String(order.payment_method || "cod").toUpperCase()}\n\nTrack your order anytime at ${trackUrl}.`;

  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#140e1c;">
      <h2 style="color:#8A2BE2;margin:0 0 8px;">vibe.</h2>
      <h3 style="margin:0 0 12px;">Order Received: ${orderNum}</h3>
      <p>Hi ${firstName}, thanks for your order! Here is your summary:</p>
      <table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px;">
        ${itemsHtml}
        <tr><td style="padding:8px 0;color:#68636e;">Delivery Fee</td><td style="padding:8px 0;text-align:right;">${
          Number(order.delivery_fee) === 0 ? "FREE" : formatPkr(order.delivery_fee)
        }</td></tr>
        <tr><td style="padding:8px 0;font-weight:800;">Total</td><td style="padding:8px 0;text-align:right;font-weight:800;">${formatPkr(
          order.total
        )}</td></tr>
      </table>
      <p style="font-size:13px;color:#68636e;">Payment method: <strong>${escapeHtml(
        String(order.payment_method || "cod").toUpperCase()
      )}</strong> (${escapeHtml(order.payment_status || "pending")})</p>
      <p style="margin:20px 0;">
        <a href="${trackUrl}" style="background:#140e1c;color:#CCFF00;text-decoration:none;padding:10px 18px;border-radius:10px;font-weight:700;display:inline-block;">
          Track Order
        </a>
      </p>
    </div>
  `;

  return sendTransactionalEmail({ to, subject, text, html });
}

export async function sendOrderStatusEmail({ to, order, nextStatus, note }) {
  if (!to || !order) return null;
  const firstName = escapeHtml(order.first_name || "there");
  const orderNum = escapeHtml(order.order_number);
  const statusLabel = String(nextStatus || order.status || "").toUpperCase();
  const courierLine =
    order.courier_name || order.tracking_number
      ? `<p style="background:#f6f5f8;padding:12px;border-radius:8px;font-size:13px;"><strong>Courier:</strong> ${escapeHtml(
          order.courier_name || "Courier"
        )}<br/><strong>Tracking #:</strong> ${escapeHtml(
          order.tracking_number || "Pending"
        )}${
          order.tracking_url
            ? `<br/><a href="${escapeHtml(order.tracking_url)}">Track shipment</a>`
            : ""
        }</p>`
      : "";

  const subject = `Order ${order.order_number} is now ${statusLabel} — Vibe It`;
  const text = `Hi ${order.first_name || "there"},\n\nYour Vibe It order ${order.order_number} status has been updated to: ${statusLabel}.${
    order.tracking_number
      ? `\nCourier: ${order.courier_name || "Courier"} | Tracking #: ${order.tracking_number}`
      : ""
  }${note ? `\nNote: ${note}` : ""}`;

  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#140e1c;">
      <h2 style="color:#8A2BE2;margin:0 0 8px;">vibe.</h2>
      <h3 style="margin:0 0 12px;">Order ${orderNum}: ${escapeHtml(statusLabel)}</h3>
      <p>Hi ${firstName},</p>
      <p>Your order <strong>${orderNum}</strong> status is now <strong>${escapeHtml(
    statusLabel
  )}</strong>.</p>
      ${courierLine}
      ${note ? `<p style="font-size:13px;color:#68636e;">${escapeHtml(note)}</p>` : ""}
    </div>
  `;

  return sendTransactionalEmail({ to, subject, text, html });
}

export function queueEmailNonBlocking(fn) {
  Promise.resolve()
    .then(() => fn())
    .catch((firstErr) => {
      setTimeout(() => {
        Promise.resolve()
          .then(() => fn())
          .catch((retryErr) => {
            console.error(
              JSON.stringify({
                level: "error",
                context: "mailer_queue_retry_failed",
                firstError: firstErr?.message,
                retryError: retryErr?.message,
                timestamp: new Date().toISOString(),
              })
            );
          });
      }, 2000);
    });
}

export async function sendPasswordResetEmail({ to, name, token }) {
  const resetUrl = `${getAppBaseUrl()}/account?reset_token=${encodeURIComponent(token)}`;
  const firstName = String(name || "there").split(" ")[0];
  const safeName = escapeHtml(firstName);

  const subject = "Reset your Vibe It password";
  const text = `Hi ${firstName},\n\nWe received a request to reset your Vibe It password. Open the link below within 30 minutes to set a new password:\n\n${resetUrl}\n\nIf you did not request a password reset, no changes have been made to your account.`;
  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#140e1c;">
      <h2 style="color:#8A2BE2;margin:0 0 12px;">vibe.</h2>
      <p>Hi ${safeName},</p>
      <p>We received a request to reset your <strong>Vibe It</strong> password. Click below within 30 minutes to choose a new password:</p>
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

export async function sendBackInStockEmail({ to, product, variantLabel = "" }) {
  if (!to || !product) return null;
  const prodUrl = `${getAppBaseUrl()}/product/${product.id}`;
  const title = variantLabel ? `${product.name} (${variantLabel})` : product.name;
  const subject = `Back in Stock: ${title} — Vibe It`;
  const text = `Good news! "${title}" is back in stock on Vibe It at Rs. ${Number(
    product.price || 0
  ).toLocaleString("en-PK")}.\n\nShop now: ${prodUrl}`;
  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#140e1c;">
      <h2 style="color:#8A2BE2;margin:0 0 12px;">vibe.</h2>
      <h3 style="margin:0 0 10px;">Back in Stock!</h3>
      <p><strong>${escapeHtml(title)}</strong> is available again on Vibe It.</p>
      <p style="margin:20px 0;">
        <a href="${prodUrl}" style="background:#8A2BE2;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:700;display:inline-block;">
          Shop Now
        </a>
      </p>
    </div>
  `;
  return sendTransactionalEmail({ to, subject, text, html });
}
