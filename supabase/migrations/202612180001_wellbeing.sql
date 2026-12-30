CREATE TABLE fitlife.wellbeing_profiles (
  user_id uuid PRIMARY KEY REFERENCES fitlife.users ON DELETE CASCADE,
  profile jsonb NOT NULL CHECK (jsonb_typeof(profile) = 'object' AND octet_length(profile::text) <= 16384)
);
CREATE TABLE fitlife.wellbeing_days (
  user_id uuid REFERENCES fitlife.users ON DELETE CASCADE,
  day date NOT NULL,
  entry jsonb NOT NULL CHECK (jsonb_typeof(entry) = 'object' AND octet_length(entry::text) <= 16384),
  PRIMARY KEY(user_id,day)
);
ALTER TABLE fitlife.wellbeing_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE fitlife.wellbeing_days ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON fitlife.wellbeing_profiles, fitlife.wellbeing_days FROM PUBLIC;
DO $$
DECLARE browser_role text;
BEGIN
  FOREACH browser_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = browser_role) THEN
      EXECUTE format('REVOKE ALL ON fitlife.wellbeing_days, fitlife.wellbeing_profiles FROM %I', browser_role);
    END IF;
  END LOOP;
END;
$$;
