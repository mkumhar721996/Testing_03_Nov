-- Append-only audit trail. Entries are never updated or deleted: the trigger below
-- refuses UPDATE, DELETE and TRUNCATE for every role, on top of the application having no such path.
CREATE TABLE IF NOT EXISTS audit_entries (
  id uuid PRIMARY KEY,
  operator_id text NOT NULL,
  actor_id text NOT NULL,
  actor_name text NOT NULL,
  actor_role text NOT NULL,
  record_type text NOT NULL CHECK (record_type IN ('operator_setting', 'staff_account', 'operator_record')),
  record_label text NOT NULL,
  field text NOT NULL,
  before_value text,
  after_value text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_entries_operator_created_idx ON audit_entries (operator_id, created_at DESC);

CREATE OR REPLACE FUNCTION audit_entries_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_entries is append-only: % is not allowed', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS audit_entries_no_change ON audit_entries;
CREATE TRIGGER audit_entries_no_change
  BEFORE UPDATE OR DELETE ON audit_entries
  FOR EACH ROW EXECUTE FUNCTION audit_entries_immutable();

DROP TRIGGER IF EXISTS audit_entries_no_truncate ON audit_entries;
CREATE TRIGGER audit_entries_no_truncate
  BEFORE TRUNCATE ON audit_entries
  FOR EACH STATEMENT EXECUTE FUNCTION audit_entries_immutable();
