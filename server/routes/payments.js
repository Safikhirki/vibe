import express from "express";

export function createPaymentsRouter({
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
}) {
  const router = express.Router();

  router.get("/api/payments/methods", async (_req, res) => {
    try {
      const gatewayKeys = ["safepay", "jazzcash", "easypaisa"];
      const entries = await Promise.all(
        gatewayKeys.map(async (gw) => {
          const cfg = await loadIntegrationConfig(pool, gw);
          const dbEnabled = Boolean(cfg?.enabled) && isGatewayConfigured(gw, cfg);
          const devSandbox =
            process.env.NODE_ENV === "development" &&
            process.env.ENABLE_ONLINE_PAYMENTS === "true" &&
            process.env.ENABLE_PAYMENT_SANDBOX === "true";
          return [gw, dbEnabled || devSandbox];
        })
      );
      res.json({
        cod: true,
        bank: process.env.ENABLE_BANK_TRANSFER === "true",
        gateways: Object.fromEntries(entries),
      });
    } catch {
      res.json({
        cod: true,
        bank: process.env.ENABLE_BANK_TRANSFER === "true",
        gateways: { safepay: false, jazzcash: false, easypaisa: false },
      });
    }
  });

  async function processVerifiedGatewayPayment(
    client,
    { gateway, orderNumber, eventId, transactionRef, payload }
  ) {
    const evtRes = await client.query(
      `INSERT INTO payment_webhook_events (gateway, event_id, order_number, signature_valid, payload)
       VALUES ($1, $2, $3, TRUE, $4::jsonb)
       ON CONFLICT (gateway, event_id) DO NOTHING
       RETURNING id`,
      [gateway, eventId, orderNumber, JSON.stringify(payload || {})]
    );

    if (!evtRes.rows.length) {
      return { duplicate: true };
    }

    const orderRes = await client.query(
      `SELECT o.*, pay.status AS payment_status, pay.method AS payment_method
       FROM orders o
       LEFT JOIN payments pay ON pay.order_id = o.id
       WHERE UPPER(o.order_number) = UPPER($1)
       FOR UPDATE OF o`,
      [orderNumber]
    );

    if (!orderRes.rows.length) {
      return { notFound: true };
    }

    const order = orderRes.rows[0];
    const amountRaw =
      payload?.amount ??
      payload?.total_amount ??
      payload?.data?.amount ??
      payload?.data?.total_amount;
    const currency = String(payload?.currency || payload?.data?.currency || "").toUpperCase();
    if (
      !paymentWebhookMatchesOrder({
        amount: amountRaw,
        currency,
        orderTotal: order.total_amount,
      })
    ) {
      throw new AppError(400, "Webhook amount or currency does not match the order.");
    }

    if (order.status === "cancelled") {
      await recordAuditLog(client, {
        admin: null,
        ip: "",
        action: "payment.cancelled_order_webhook",
        entityType: "order",
        entityId: String(order.id),
        summary: `Paid webhook received for cancelled order ${orderNumber}; requires admin review.`,
        changes: { gateway, event_id: eventId, amount: Number(amountRaw), currency },
      });
      return { cancelledForAdminReview: true, orderId: order.id };
    }

    await client.query(
      `UPDATE payments
       SET status = 'paid',
           gateway = $1,
           transaction_ref = COALESCE(NULLIF($2, ''), transaction_ref),
           webhook_verified = TRUE,
           paid_at = COALESCE(paid_at, NOW()),
           updated_at = NOW()
       WHERE order_id = $3`,
      [gateway, String(transactionRef || ""), order.id]
    );

    if (order.status === "pending") {
      await client.query(
        `UPDATE orders SET status = 'confirmed', updated_at = NOW() WHERE id = $1`,
        [order.id]
      );
      await recordOrderStatusEvent(client, {
        orderId: order.id,
        status: "confirmed",
        note: `Payment confirmed via ${gateway}`,
        actorType: "webhook",
      });
    }

    return { updated: true, orderId: order.id };
  }

  router.post(
    "/api/payments/session",
    orderIpLimiter,
    validate({ body: paymentSessionBodySchema }),
    async (req, res) => {
      try {
        const { order_number, email, phone } = req.validated.body;
        const verifiedUser = await resolveAuthenticatedUser(req);

        const { rows } = await pool.query(
          `${HYDRATED_ORDERS_BASE_SQL}
           WHERE UPPER(o.order_number) = $1
           GROUP BY o.id, pay.id
           LIMIT 1`,
          [order_number]
        );
        if (!rows.length) {
          return res.status(404).json({ error: "Order not found." });
        }
        const row = rows[0];
        const addr = row.shipping_address || {};
        const isOwner =
          verifiedUser && (verifiedUser.role === "admin" || row.user_id === verifiedUser.id);
        const emailOk = email && String(addr.email || "").toLowerCase() === email;
        const phoneOk = phone && normalizePhone(addr.phone || "") === normalizePhone(phone);

        if (!isOwner && !emailOk && !phoneOk) {
          return res.status(403).json({ error: "Not authorized for this order." });
        }

        if (!GATEWAY_METHODS.has(row.payment_method)) {
          return res
            .status(400)
            .json({ error: "This order does not use an online payment gateway." });
        }
        if (row.payment_status === "paid") {
          return res.json({ already_paid: true, order: formatOrderRow(row) });
        }

        const loadedGw = await loadIntegrationConfig(pool, row.payment_method);
        const session = await createGatewayCheckoutSession({
          order: row,
          method: row.payment_method,
          loadedConfig: loadedGw,
        });
        await pool.query(
          `UPDATE payments SET gateway = $1, gateway_session_id = $2, updated_at = NOW() WHERE order_id = $3`,
          [session.gateway, session.sessionId, row.id]
        );

        res.json({ payment_session: session });
      } catch (err) {
        sendRouteError(req, res, "payment_session", err, "Failed to create payment session.");
      }
    }
  );

  router.post("/api/payments/webhook/:gateway", async (req, res) => {
    const gateway = String(req.params.gateway || "").trim().toLowerCase();
    if (!GATEWAY_METHODS.has(gateway)) {
      return res.status(400).json({ error: "Unsupported payment gateway." });
    }

    const loadedGw = await loadIntegrationConfig(pool, gateway);
    const sigCheck = verifyGatewayWebhook({
      gateway,
      rawBody: req.rawBody,
      headers: req.headers,
      body: req.body,
      loadedConfig: loadedGw,
    });

    if (!sigCheck.valid) {
      return res.status(401).json({ error: sigCheck.reason || "Invalid webhook signature." });
    }

    const body = req.body || {};
    const orderNumber = String(
      body.order_number || body.orderNumber || body.data?.order_number || ""
    )
      .trim()
      .toUpperCase();
    const eventId = String(body.event_id || body.id || body.tracker || "").trim();
    if (!eventId) {
      return res.status(400).json({ error: "Webhook event id is required." });
    }
    const transactionRef = String(
      body.transaction_ref || body.tracker || body.pp_TxnRefNo || eventId
    ).trim();
    const eventStatus = String(body.status || body.state || "paid").toLowerCase();

    if (!orderNumber) {
      return res.status(400).json({ error: "Missing order_number in webhook payload." });
    }

    if (!["paid", "completed", "success", "tracker.ended"].includes(eventStatus)) {
      return res.json({ received: true, ignored: true });
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await processVerifiedGatewayPayment(client, {
        gateway,
        orderNumber,
        eventId,
        transactionRef,
        payload: body,
      });
      await client.query("COMMIT");

      if (result.updated) {
        const refreshed = await pool.query(
          `${HYDRATED_ORDERS_BASE_SQL} WHERE o.id = $1 GROUP BY o.id, pay.id`,
          [result.orderId]
        );
        if (refreshed.rows.length) {
          const formatted = formatOrderRow(refreshed.rows[0]);
          queueEmailNonBlocking(() =>
            sendOrderStatusEmail({
              to: formatted.email,
              order: formatted,
              nextStatus: formatted.status,
              note: `Payment verified via ${gateway.toUpperCase()} (${formatted.payment_reference}).`,
            })
          );
        }
      }

      res.json({ received: true, ...result });
    } catch (err) {
      await client.query("ROLLBACK");
      sendRouteError(req, res, "payment_webhook", err, "Webhook processing failed.");
    } finally {
      client.release();
    }
  });

  // Dev-only sandbox webhook simulator: signs a payload server-side and invokes the webhook verifier
  router.post("/api/payments/sandbox/complete", orderIpLimiter, async (req, res) => {
    if (
      process.env.NODE_ENV !== "development" ||
      process.env.ENABLE_PAYMENT_SANDBOX !== "true" ||
      process.env.ENABLE_ONLINE_PAYMENTS !== "true"
    ) {
      return res.status(404).json({ error: "Not found." });
    }
    const gateway = String(req.body?.gateway || "").trim().toLowerCase();
    const orderNumber = String(req.body?.order_number || "").trim().toUpperCase();
    const sessionId = String(req.body?.session_id || "").trim();

    if (!GATEWAY_METHODS.has(gateway) || !orderNumber) {
      return res.status(400).json({ error: "Gateway and order_number are required." });
    }
    const loadedGw = await loadIntegrationConfig(pool, gateway);
    if (isGatewayConfigured(gateway, loadedGw)) {
      return res
        .status(400)
        .json({ error: "Sandbox trigger disabled when live gateway keys are set." });
    }

    const secret = getGatewayWebhookSecret(gateway, loadedGw);
    const payload = {
      event_id: `dev_${gateway}_${orderNumber}_${sessionId || "1"}`,
      order_number: orderNumber,
      transaction_ref: `TXN-${gateway.toUpperCase()}-${Date.now().toString().slice(-6)}`,
      status: "paid",
      amount: Number(req.body?.amount),
      currency: "PKR",
    };
    const rawPayload = JSON.stringify(payload);
    const sig = computeHmacHex(secret, rawPayload);

    const check = verifyGatewayWebhook({
      gateway,
      rawBody: rawPayload,
      headers: { "x-vibe-signature": sig },
      body: payload,
      loadedConfig: loadedGw,
    });
    if (!check.valid) {
      return res.status(401).json({ error: "Signature verification failed." });
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await processVerifiedGatewayPayment(client, {
        gateway,
        orderNumber,
        eventId: payload.event_id,
        transactionRef: payload.transaction_ref,
        payload,
      });
      await client.query("COMMIT");

      if (result.notFound) {
        return res.status(404).json({ error: "Order not found." });
      }
      res.json({ ok: true, webhook_verified: true, ...result });
    } catch (err) {
      await client.query("ROLLBACK");
      sendRouteError(req, res, "payment_sandbox_complete", err, "Sandbox payment failed.");
    } finally {
      client.release();
    }
  });

  return router;
}
