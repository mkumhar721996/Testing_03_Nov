-- Tool-neutral: the project's migration tool is still an open decision.
-- Nullable so rows written before this column existed stay valid; their balance after is unknown.
ALTER TABLE spin_records ADD COLUMN IF NOT EXISTS balance_after numeric(12,2);
CREATE INDEX IF NOT EXISTS spin_records_player_spun_at_idx ON spin_records (player_id, spun_at DESC);
