import express from "express";
import { validateNewCardInput, formatCardForOwner } from "../cards.js";

export function createCardsRouter({
  pool,
  requireAuth,
  sendRouteError,
}) {
  const router = express.Router();

  router.get("/api/account/cards", requireAuth, async (req, res) => {
    try {
      const { rows } = await pool.query(
        `SELECT id, user_id, brand, last4, exp_month, exp_year, encrypted_payload, is_default, created_at
         FROM user_saved_cards
         WHERE user_id = $1
         ORDER BY is_default DESC, id DESC`,
        [req.user.id]
      );
      res.json({ cards: rows.map(formatCardForOwner) });
    } catch (err) {
      sendRouteError(req, res, "account_cards_list", err, "Could not load saved cards.");
    }
  });

  router.post("/api/account/cards", requireAuth, async (req, res) => {
    const client = await pool.connect();
    try {
      const parsed = validateNewCardInput(req.body || {});
      if (!parsed.valid) {
        return res.status(400).json({ error: parsed.error });
      }

      const { rows: existing } = await client.query(
        `SELECT COUNT(*)::int AS cnt FROM user_saved_cards WHERE user_id = $1`,
        [req.user.id]
      );
      if (Number(existing[0]?.cnt || 0) >= 5) {
        return res.status(400).json({ error: "You can save up to 5 cards on your account." });
      }

      const makeDefault = Boolean(req.body?.is_default) || Number(existing[0]?.cnt || 0) === 0;

      await client.query("BEGIN");
      if (makeDefault) {
        await client.query(
          `UPDATE user_saved_cards SET is_default = FALSE, updated_at = NOW() WHERE user_id = $1`,
          [req.user.id]
        );
      }
      const { rows } = await client.query(
        `INSERT INTO user_saved_cards (user_id, brand, last4, exp_month, exp_year, encrypted_payload, is_default)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, user_id, brand, last4, exp_month, exp_year, encrypted_payload, is_default, created_at`,
        [
          req.user.id,
          parsed.brand,
          parsed.last4,
          parsed.exp_month,
          parsed.exp_year,
          parsed.encrypted_payload,
          makeDefault,
        ]
      );
      await client.query("COMMIT");

      res.status(201).json({ card: formatCardForOwner(rows[0]) });
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      sendRouteError(req, res, "account_cards_create", err, "Could not save card.");
    } finally {
      client.release();
    }
  });

  router.patch("/api/account/cards/:id/default", requireAuth, async (req, res) => {
    const cardId = Number(req.params.id);
    if (!Number.isInteger(cardId) || cardId <= 0) {
      return res.status(400).json({ error: "Invalid card id." });
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows: owned } = await client.query(
        `SELECT id FROM user_saved_cards WHERE id = $1 AND user_id = $2`,
        [cardId, req.user.id]
      );
      if (!owned.length) {
        await client.query("ROLLBACK");
        return res.status(404).json({ error: "Card not found." });
      }
      await client.query(
        `UPDATE user_saved_cards SET is_default = FALSE, updated_at = NOW() WHERE user_id = $1`,
        [req.user.id]
      );
      const { rows } = await client.query(
        `UPDATE user_saved_cards
         SET is_default = TRUE, updated_at = NOW()
         WHERE id = $1 AND user_id = $2
         RETURNING id, user_id, brand, last4, exp_month, exp_year, encrypted_payload, is_default, created_at`,
        [cardId, req.user.id]
      );
      await client.query("COMMIT");
      res.json({ card: formatCardForOwner(rows[0]) });
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      sendRouteError(req, res, "account_cards_default", err, "Could not update default card.");
    } finally {
      client.release();
    }
  });

  router.delete("/api/account/cards/:id", requireAuth, async (req, res) => {
    const cardId = Number(req.params.id);
    if (!Number.isInteger(cardId) || cardId <= 0) {
      return res.status(400).json({ error: "Invalid card id." });
    }
    try {
      const { rows } = await pool.query(
        `DELETE FROM user_saved_cards WHERE id = $1 AND user_id = $2 RETURNING id`,
        [cardId, req.user.id]
      );
      if (!rows.length) {
        return res.status(404).json({ error: "Card not found." });
      }
      res.json({ deleted: true, id: cardId });
    } catch (err) {
      sendRouteError(req, res, "account_cards_delete", err, "Could not delete card.");
    }
  });

  return router;
}
