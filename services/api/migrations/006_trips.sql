-- Tool-neutral: the project's migration tool is still an open decision.
-- A trip's day columns are derived from start_date..end_date; activities belong to one day inside it.
CREATE TABLE IF NOT EXISTS trips (
  id uuid PRIMARY KEY,
  name text NOT NULL CHECK (btrim(name) <> ''),
  start_date date NOT NULL,
  end_date date NOT NULL,
  CHECK (end_date >= start_date)
);

CREATE TABLE IF NOT EXISTS trip_activities (
  id uuid PRIMARY KEY,
  trip_id uuid NOT NULL REFERENCES trips(id),
  day date NOT NULL,
  start_time time NOT NULL,
  kind text NOT NULL CHECK (kind IN ('Sight', 'Food', 'Transport', 'Stay', 'Flight')),
  name text NOT NULL CHECK (btrim(name) <> ''),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS trip_activities_trip_day_time_idx ON trip_activities (trip_id, day, start_time);

-- Append-only audit trail of trip changes (ADR-0021): rows are inserted, never updated or deleted.
CREATE TABLE IF NOT EXISTS trip_audit_log (
  id uuid PRIMARY KEY,
  trip_id uuid NOT NULL REFERENCES trips(id),
  activity_id uuid,
  actor text NOT NULL,
  action text NOT NULL,
  before jsonb,
  after jsonb,
  at timestamptz NOT NULL DEFAULT now()
);
