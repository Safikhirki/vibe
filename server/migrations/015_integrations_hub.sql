-- Migration 015: Centralized API / Integrations Hub & Order Confirmations (WhatsApp Dispatch Workflow)

CREATE TABLE IF NOT EXISTS api_configurations (
  provider_key VARCHAR(48) PRIMARY KEY,
  category VARCHAR(24) NOT NULL CHECK (category IN ('payment', 'courier', 'communication')),
  display_name VARCHAR(80) NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  mode VARCHAR(16) NOT NULL DEFAULT 'simulation' CHECK (mode IN ('simulation', 'live')),
  config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  secrets_encrypted TEXT NOT NULL DEFAULT '',
  updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_api_configurations_category
  ON api_configurations (category, provider_key);

CREATE TABLE IF NOT EXISTS order_confirmations (
  id SERIAL PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  channel VARCHAR(24) NOT NULL DEFAULT 'whatsapp' CHECK (channel IN ('whatsapp', 'system')),
  action_token VARCHAR(96) NOT NULL UNIQUE,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'cancelled')),
  customer_note VARCHAR(500) NOT NULL DEFAULT '',
  message_preview TEXT NOT NULL DEFAULT '',
  delivery_mode VARCHAR(16) NOT NULL DEFAULT 'simulation' CHECK (delivery_mode IN ('simulation', 'live')),
  responded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_confirmations_order_id
  ON order_confirmations (order_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_order_confirmations_pending
  ON order_confirmations (status, created_at DESC)
  WHERE status = 'pending';
