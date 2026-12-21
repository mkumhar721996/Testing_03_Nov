-- Tool-neutral: the project's migration tool is still an open decision.
-- Nullable so every existing player stays valid; players without an operator appear in no operator report.
ALTER TABLE players ADD COLUMN IF NOT EXISTS operator_id uuid;
CREATE INDEX IF NOT EXISTS players_operator_id_idx ON players (operator_id);
CREATE INDEX IF NOT EXISTS spin_records_player_spun_at_idx ON spin_records (player_id, spun_at);
