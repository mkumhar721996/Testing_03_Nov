-- An operator is the tenant a guest session belongs to (ADR-0019).
-- starting_balance NULL means the platform default (100).
CREATE TABLE IF NOT EXISTS operators (
  id uuid PRIMARY KEY,
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9][a-z0-9-]{0,62}$'),
  name text NOT NULL CHECK (btrim(name) <> ''),
  active boolean NOT NULL DEFAULT true,
  starting_balance integer CHECK (starting_balance >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS operators_slug_key ON operators (slug);

-- A players row is a guest session plus its wallet; its id is the guest id the browser holds.
ALTER TABLE players ADD COLUMN IF NOT EXISTS operator_id uuid REFERENCES operators(id);
ALTER TABLE players ADD COLUMN IF NOT EXISTS last_seen_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX IF NOT EXISTS players_operator_id_idx ON players (operator_id);
