-- Results of a test run on a proposed change, per story and per acceptance criterion.
-- A run that could not run carries a reason and NULL criterion results ("not run"), so it can never be stored as a failure.
CREATE TABLE IF NOT EXISTS run_results (
  id uuid PRIMARY KEY,
  change_id text NOT NULL,
  change_title text NOT NULL,
  branch text,
  status text NOT NULL CHECK (status IN ('finished', 'could_not_run')),
  reason text,
  started_at timestamptz,
  finished_at timestamptz NOT NULL,
  CHECK (status <> 'could_not_run' OR reason IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS run_results_change_finished_idx ON run_results (change_id, finished_at DESC);

CREATE TABLE IF NOT EXISTS run_result_stories (
  id uuid PRIMARY KEY,
  run_id uuid NOT NULL REFERENCES run_results(id) ON DELETE CASCADE,
  story_key text NOT NULL,
  title text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('web_app', 'api')),
  position int NOT NULL
);
CREATE INDEX IF NOT EXISTS run_result_stories_run_idx ON run_result_stories (run_id, position);

CREATE TABLE IF NOT EXISTS run_result_criteria (
  id uuid PRIMARY KEY,
  story_id uuid NOT NULL REFERENCES run_result_stories(id) ON DELETE CASCADE,
  text text NOT NULL,
  position int NOT NULL,
  passed boolean,
  failure_message text
);
CREATE INDEX IF NOT EXISTS run_result_criteria_story_idx ON run_result_criteria (story_id, position);
