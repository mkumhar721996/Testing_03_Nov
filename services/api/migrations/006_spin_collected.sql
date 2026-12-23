-- Tool-neutral: the project's migration tool is still an open decision.
-- NULL collected_at means the win is pending. Rows that exist when this runs were
-- already credited by the old client-side logic, so they are stamped as collected
-- (the default fills them), then the default and NOT NULL are dropped so new rows start pending.
ALTER TABLE spin_records ADD COLUMN IF NOT EXISTS collected_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE spin_records ALTER COLUMN collected_at DROP DEFAULT;
ALTER TABLE spin_records ALTER COLUMN collected_at DROP NOT NULL;
