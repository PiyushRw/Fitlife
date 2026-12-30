CREATE TABLE fitlife.workout_journals (
  user_id uuid PRIMARY KEY REFERENCES fitlife.users ON DELETE CASCADE,
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  journal jsonb NOT NULL CHECK (
    jsonb_typeof(journal) = 'object'
    AND journal ?& ARRAY['day','restSeconds','restUntil','exercises','history']
    AND journal - ARRAY['day','restSeconds','restUntil','exercises','history'] = '{}'::jsonb
    AND jsonb_array_length(journal->'exercises') <= 100
    AND jsonb_array_length(journal->'history') <= 100
    AND octet_length(journal::text) <= 2097152
  )
);
ALTER TABLE fitlife.workout_journals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON fitlife.workout_journals FROM PUBLIC;
DO $$
DECLARE browser_role text;
BEGIN
  FOREACH browser_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = browser_role) THEN
      EXECUTE format('REVOKE ALL ON fitlife.workout_journals FROM %I', browser_role);
    END IF;
  END LOOP;
END;
$$;
