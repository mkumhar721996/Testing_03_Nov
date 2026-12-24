-- Proposed fixes for tests broken by a product change. A proposal stays pending until a person
-- approves or rejects it; the fingerprint keeps one row per failure across repeated suite runs.
CREATE TABLE IF NOT EXISTS test_fix_proposals (
  id uuid PRIMARY KEY,
  fingerprint text NOT NULL UNIQUE,
  file text NOT NULL,
  line integer NOT NULL,
  before_text text NOT NULL,
  after_text text NOT NULL,
  evidence jsonb NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  decided_by text,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS test_fix_proposals_status_idx ON test_fix_proposals (status);
