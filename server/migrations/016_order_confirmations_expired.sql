-- Migration 016: Allow 'expired' status on order_confirmations so re-sending
-- a WhatsApp confirmation link invalidates prior pending links cleanly.

ALTER TABLE order_confirmations
  DROP CONSTRAINT IF EXISTS order_confirmations_status_check;

ALTER TABLE order_confirmations
  ADD CONSTRAINT order_confirmations_status_check
  CHECK (status IN ('pending', 'confirmed', 'cancelled', 'expired'));
