-- Tool-neutral: the project's migration tool is still an open decision.
-- Nullable so rows written before settlement existed stay valid; the repository recomputes
-- their win from the stored grid and bet.
ALTER TABLE spin_records ADD COLUMN IF NOT EXISTS payout numeric(10,2);
ALTER TABLE spin_records ADD COLUMN IF NOT EXISTS result jsonb;

-- Append-only: the application only inserts into this table.
CREATE TABLE IF NOT EXISTS audit_entries (
  id uuid PRIMARY KEY,
  actor text NOT NULL,
  entity text NOT NULL,
  entity_id uuid NOT NULL,
  before jsonb,
  after jsonb NOT NULL,
  at timestamptz NOT NULL DEFAULT now()
);
