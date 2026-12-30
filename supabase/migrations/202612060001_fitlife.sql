CREATE SCHEMA IF NOT EXISTS fitlife;

CREATE TABLE fitlife.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL CHECK (length(btrim(email)) > 0),
  password_hash text,
  google_subject text UNIQUE,
  first_name text NOT NULL CHECK (length(btrim(first_name)) BETWEEN 1 AND 50),
  last_name text NOT NULL DEFAULT '' CHECK (length(last_name) <= 50),
  profile jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(profile) = 'object'),
  is_active boolean NOT NULL DEFAULT true,
  email_verified boolean NOT NULL DEFAULT false,
  last_login timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (password_hash IS NOT NULL OR google_subject IS NOT NULL)
);
CREATE UNIQUE INDEX users_email_lower_idx ON fitlife.users (lower(email));

CREATE TABLE fitlife.exercises (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  category text NOT NULL CHECK (category IN ('strength', 'cardio', 'flexibility', 'balance', 'sports')),
  difficulty text NOT NULL DEFAULT 'beginner' CHECK (difficulty IN ('beginner', 'intermediate', 'advanced')),
  muscle_groups text[] NOT NULL DEFAULT '{}',
  equipment text[] NOT NULL DEFAULT '{}',
  details jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(details) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX exercises_category_difficulty_idx ON fitlife.exercises (category, difficulty);
CREATE INDEX exercises_name_idx ON fitlife.exercises (name);

CREATE TABLE fitlife.workouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES fitlife.users ON DELETE CASCADE,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 100),
  description text CHECK (length(description) <= 500),
  type text NOT NULL CHECK (type IN ('strength', 'cardio', 'flexibility', 'hiit', 'yoga', 'pilates', 'sports', 'mixed')),
  difficulty text NOT NULL CHECK (difficulty IN ('beginner', 'intermediate', 'advanced')),
  duration double precision NOT NULL CHECK (duration BETWEEN 5 AND 300),
  tags text[] NOT NULL DEFAULT '{}',
  is_public boolean NOT NULL DEFAULT false,
  is_template boolean NOT NULL DEFAULT false,
  completed_count integer NOT NULL DEFAULT 0 CHECK (completed_count >= 0),
  details jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(details) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX workouts_owner_created_idx ON fitlife.workouts (user_id, created_at DESC);
CREATE INDEX workouts_public_type_idx ON fitlife.workouts (type, difficulty, created_at DESC) WHERE is_public;

CREATE TABLE fitlife.workout_exercises (
  workout_id uuid NOT NULL REFERENCES fitlife.workouts ON DELETE CASCADE,
  position integer NOT NULL CHECK (position >= 0),
  exercise_id uuid NOT NULL REFERENCES fitlife.exercises,
  details jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(details) = 'object'),
  PRIMARY KEY (workout_id, position)
);
CREATE INDEX workout_exercises_exercise_idx ON fitlife.workout_exercises (exercise_id);

CREATE TABLE fitlife.food_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES fitlife.users ON DELETE CASCADE,
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  category text NOT NULL CHECK (category IN ('protein', 'carbohydrates', 'fats', 'vegetables', 'fruits', 'dairy', 'grains', 'nuts-seeds', 'beverages', 'supplements')),
  nutrients jsonb NOT NULL CHECK (jsonb_typeof(nutrients) = 'object'),
  serving_size jsonb NOT NULL CHECK (jsonb_typeof(serving_size) = 'object'),
  details jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(details) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX food_items_owner_created_idx ON fitlife.food_items (user_id, created_at DESC);
CREATE INDEX food_items_category_idx ON fitlife.food_items (category, name);

CREATE TABLE fitlife.meals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES fitlife.users ON DELETE CASCADE,
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  type text NOT NULL CHECK (type IN ('breakfast', 'lunch', 'dinner', 'snack')),
  total_nutrients jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(total_nutrients) = 'object'),
  details jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(details) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, user_id)
);
CREATE INDEX meals_owner_created_idx ON fitlife.meals (user_id, created_at DESC);

CREATE TABLE fitlife.meal_foods (
  meal_id uuid NOT NULL REFERENCES fitlife.meals ON DELETE CASCADE,
  position integer NOT NULL CHECK (position >= 0),
  food_id uuid NOT NULL REFERENCES fitlife.food_items,
  quantity double precision NOT NULL CHECK (quantity >= 0 AND quantity < 'Infinity'::double precision),
  unit text NOT NULL CHECK (unit IN ('g', 'ml', 'cup', 'tbsp', 'tsp', 'piece', 'slice')),
  PRIMARY KEY (meal_id, position)
);
CREATE INDEX meal_foods_food_idx ON fitlife.meal_foods (food_id);

CREATE TABLE fitlife.nutrition_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES fitlife.users ON DELETE CASCADE,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 100),
  description text CHECK (length(description) <= 500),
  goal text NOT NULL CHECK (goal IN ('weight-loss', 'weight-gain', 'maintenance', 'muscle-gain', 'performance', 'health')),
  target_calories double precision NOT NULL CHECK (target_calories BETWEEN 800 AND 5000),
  macro_split jsonb NOT NULL DEFAULT '{"protein":30,"carbohydrates":40,"fats":30}' CHECK (jsonb_typeof(macro_split) = 'object'),
  restrictions text[] NOT NULL DEFAULT '{}',
  is_public boolean NOT NULL DEFAULT false,
  is_template boolean NOT NULL DEFAULT false,
  days_count integer NOT NULL DEFAULT 7 CHECK (days_count BETWEEN 1 AND 30),
  details jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(details) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, user_id)
);
CREATE INDEX nutrition_plans_owner_created_idx ON fitlife.nutrition_plans (user_id, created_at DESC);
CREATE INDEX nutrition_plans_public_goal_idx ON fitlife.nutrition_plans (goal, created_at DESC) WHERE is_public;

CREATE TABLE fitlife.nutrition_plan_meals (
  plan_id uuid NOT NULL,
  meal_id uuid NOT NULL,
  user_id uuid NOT NULL,
  day integer NOT NULL CHECK (day BETWEEN 1 AND 7),
  position integer NOT NULL CHECK (position >= 0),
  PRIMARY KEY (plan_id, day, position),
  FOREIGN KEY (plan_id, user_id) REFERENCES fitlife.nutrition_plans (id, user_id) ON DELETE CASCADE,
  FOREIGN KEY (meal_id, user_id) REFERENCES fitlife.meals (id, user_id) ON DELETE CASCADE
);
CREATE INDEX nutrition_plan_meals_meal_idx ON fitlife.nutrition_plan_meals (meal_id);

CREATE TABLE fitlife.daily_intakes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES fitlife.users ON DELETE CASCADE,
  intake_date date NOT NULL,
  consumed_foods jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(consumed_foods) = 'array'),
  total_nutrients jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(total_nutrients) = 'object'),
  target_nutrients jsonb NOT NULL DEFAULT '{"calories":2000,"protein":150,"carbohydrates":250,"fats":65}' CHECK (jsonb_typeof(target_nutrients) = 'object'),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, intake_date)
);

CREATE TABLE fitlife.chats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES fitlife.users ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('workout-recommendation', 'nutrition-recommendation', 'fitness-advice')),
  content jsonb NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX chats_owner_created_idx ON fitlife.chats (user_id, created_at);
CREATE INDEX chats_owner_type_created_idx ON fitlife.chats (user_id, type, created_at DESC);

CREATE TABLE fitlife.testimonials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES fitlife.users ON DELETE CASCADE,
  content text NOT NULL CHECK (length(btrim(content)) BETWEEN 1 AND 1000),
  rating double precision NOT NULL CHECK (rating BETWEEN 1 AND 5),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  role text NOT NULL DEFAULT 'Member',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX testimonials_owner_created_idx ON fitlife.testimonials (user_id, created_at DESC);
CREATE INDEX testimonials_status_created_idx ON fitlife.testimonials (status, created_at DESC);

CREATE TABLE fitlife.contact_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  email text NOT NULL CHECK (length(btrim(email)) > 0),
  subject text NOT NULL CHECK (length(btrim(subject)) > 0),
  message text NOT NULL CHECK (length(btrim(message)) > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE fitlife.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE fitlife.exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE fitlife.workouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE fitlife.workout_exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE fitlife.food_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE fitlife.meals ENABLE ROW LEVEL SECURITY;
ALTER TABLE fitlife.meal_foods ENABLE ROW LEVEL SECURITY;
ALTER TABLE fitlife.nutrition_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE fitlife.nutrition_plan_meals ENABLE ROW LEVEL SECURITY;
ALTER TABLE fitlife.daily_intakes ENABLE ROW LEVEL SECURITY;
ALTER TABLE fitlife.chats ENABLE ROW LEVEL SECURITY;
ALTER TABLE fitlife.testimonials ENABLE ROW LEVEL SECURITY;
ALTER TABLE fitlife.contact_messages ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON SCHEMA fitlife FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA fitlife FROM PUBLIC;
DO $private$
DECLARE browser_role text;
BEGIN
  FOREACH browser_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = browser_role) THEN
      EXECUTE format('REVOKE ALL ON SCHEMA fitlife FROM %I', browser_role);
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA fitlife FROM %I', browser_role);
    END IF;
  END LOOP;
END;
$private$;
