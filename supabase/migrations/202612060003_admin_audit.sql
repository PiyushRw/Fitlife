-- Store immutable IDs, not personal data or cascading references, so deletion
-- of an account cannot erase the history of its administrative changes.
CREATE TABLE fitlife.admin_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid NOT NULL,
  target_id uuid NOT NULL,
  before_active boolean NOT NULL,
  after_active boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK (actor_id <> target_id),
  CHECK (before_active <> after_active)
);
CREATE INDEX admin_audit_recent_idx ON fitlife.admin_audit (created_at DESC, id DESC);
ALTER TABLE fitlife.admin_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON fitlife.admin_audit FROM PUBLIC;
