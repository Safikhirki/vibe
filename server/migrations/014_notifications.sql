-- Migration 014: Centralized Notifications (Q&A replies + Admin Push Broadcasts)
-- Uses a separate notification_reads join table so broadcast push notifications
-- require zero row duplication and minimal writes per user.

CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE, -- NULL = broadcast push to all users
  type VARCHAR(32) NOT NULL DEFAULT 'push' CHECK (type IN ('question_reply', 'push')),
  title VARCHAR(180) NOT NULL,
  body VARCHAR(1000) NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  link_url TEXT NOT NULL DEFAULT '',
  entity_type VARCHAR(40),
  entity_id VARCHAR(64),
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notification_reads (
  notification_id INTEGER NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (notification_id, user_id)
);

-- Fast index for a user's personal notifications (e.g. Q&A replies)
CREATE INDEX IF NOT EXISTS idx_notifications_user_created
  ON notifications (user_id, created_at DESC)
  WHERE user_id IS NOT NULL;

-- Partial index for global broadcast push notifications
CREATE INDEX IF NOT EXISTS idx_notifications_broadcast_created
  ON notifications (created_at DESC)
  WHERE user_id IS NULL;

-- Prevent duplicate reply notifications for the same question
CREATE UNIQUE INDEX IF NOT EXISTS uq_notifications_question_reply
  ON notifications (entity_type, entity_id, user_id)
  WHERE type = 'question_reply' AND user_id IS NOT NULL;
