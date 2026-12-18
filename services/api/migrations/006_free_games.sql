-- Tool-neutral: the project's migration tool is still an open decision.
-- One running free-games session per player; the bet and multiplier are copied from the triggering spin
-- and the designer's settings, so changing the settings never alters a running session.
CREATE TABLE IF NOT EXISTS free_game_sessions (
  id uuid PRIMARY KEY,
  player_id uuid NOT NULL,
  bet numeric(10,2) NOT NULL,
  spins_total int NOT NULL,
  spins_played int NOT NULL DEFAULT 0,
  multiplier numeric(6,2) NOT NULL,
  won_total numeric(10,2) NOT NULL DEFAULT 0,
  started_at timestamptz DEFAULT now(),
  completed_at timestamptz NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS free_game_sessions_one_running
  ON free_game_sessions (player_id) WHERE completed_at IS NULL;

-- Nullable so spins written before this migration stay valid.
ALTER TABLE spin_records ADD COLUMN IF NOT EXISTS free_session_id uuid NULL;
ALTER TABLE spin_records ADD COLUMN IF NOT EXISTS free_spin_index int NULL;
ALTER TABLE spin_records ADD COLUMN IF NOT EXISTS paid_win numeric(10,2) NULL;

-- One free spin can never be stored twice.
CREATE UNIQUE INDEX IF NOT EXISTS spin_records_free_spin_once
  ON spin_records (free_session_id, free_spin_index) WHERE free_session_id IS NOT NULL;
