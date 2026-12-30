-- Metric summaries only; no media, landmark samples, or account data in JSON.
CREATE TABLE fitlife.form_coach_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES fitlife.users ON DELETE CASCADE,
  duration_seconds integer NOT NULL CHECK (duration_seconds BETWEEN 0 AND 14400),
  exercises jsonb NOT NULL CHECK (
    jsonb_typeof(exercises) = 'object'
    AND exercises <> '{}'::jsonb
    AND exercises - ARRAY['squat','push-up','bicep-curl','lunge','shoulder-press','plank'] = '{}'::jsonb
    AND octet_length(exercises::text) <= 18432
  ),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX form_coach_sessions_owner_recent_idx ON fitlife.form_coach_sessions (user_id, created_at DESC, id DESC);
ALTER TABLE fitlife.form_coach_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON fitlife.form_coach_sessions FROM PUBLIC;
DO $$
DECLARE browser_role text;
BEGIN
  FOREACH browser_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = browser_role) THEN
      EXECUTE format('REVOKE ALL ON fitlife.form_coach_sessions FROM %I', browser_role);
    END IF;
  END LOOP;
END;
$$;
