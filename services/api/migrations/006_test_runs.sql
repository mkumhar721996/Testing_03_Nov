-- Tool-neutral: the project's migration tool is still an open decision.
-- One row per Playwright run; the status is running until the run ends as passed, failed or errored.
CREATE TABLE IF NOT EXISTS test_runs (
  id uuid PRIMARY KEY,
  trigger text NOT NULL CHECK (trigger IN ('on_demand', 'change')),
  ref text NOT NULL,
  change_id text,
  repository text,
  status text NOT NULL CHECK (status IN ('running', 'passed', 'failed', 'errored')),
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  detail text
);
