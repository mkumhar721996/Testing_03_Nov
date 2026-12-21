-- Tool-neutral: the project's migration tool is still an open decision.
-- Operators and their alert destinations; filled by the onboarding work, not by this migration.
CREATE TABLE IF NOT EXISTS operators (
  id text PRIMARY KEY,
  admin_email text,
  chat_destination text
);
ALTER TABLE players ADD COLUMN IF NOT EXISTS operator_id text NULL REFERENCES operators(id);
