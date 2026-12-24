-- Labelled failures of a test run: one row per failed test, with its rerun outcomes.
CREATE TABLE IF NOT EXISTS test_failures (
  run_id text NOT NULL,
  test_id text NOT NULL,
  title text NOT NULL,
  feature_id text NOT NULL,
  label text NOT NULL CHECK (label IN ('real_defect', 'flaky', 'outdated')),
  reruns integer NOT NULL,
  rerun_outcomes text[] NOT NULL,
  PRIMARY KEY (run_id, test_id)
);
