-- Run this entire file in Supabase → SQL Editor → New query

-- ─── Tables ───────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT,
  sex TEXT,
  age INTEGER,
  weight NUMERIC,
  height_ft INTEGER,
  height_in INTEGER,
  activity_level TEXT,
  goal TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS targets (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  calories INTEGER DEFAULT 2000,
  protein INTEGER DEFAULT 150,
  carbs INTEGER DEFAULT 225,
  fat INTEGER DEFAULT 65,
  water INTEGER DEFAULT 2500,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS food_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  date DATE NOT NULL,
  name TEXT NOT NULL,
  calories INTEGER DEFAULT 0,
  protein NUMERIC DEFAULT 0,
  carbs NUMERIC DEFAULT 0,
  fat NUMERIC DEFAULT 0,
  serving_size NUMERIC DEFAULT 1,
  serving_unit TEXT DEFAULT 'serving',
  meal_type TEXT DEFAULT 'snack',
  entry_timestamp TIMESTAMPTZ DEFAULT NOW(),
  image_uri TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS weight_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  date DATE NOT NULL,
  weight_lbs NUMERIC NOT NULL,
  logged_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, date)
);

CREATE TABLE IF NOT EXISTS settings (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  api_key TEXT,
  meal_reminders JSONB DEFAULT '[]',
  has_completed_onboarding BOOLEAN DEFAULT FALSE,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── Indexes ──────────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS food_logs_user_date ON food_logs(user_id, date);
CREATE INDEX IF NOT EXISTS weight_logs_user_date ON weight_logs(user_id, date);

-- ─── Row Level Security ───────────────────────────────────────────────────────

ALTER TABLE profiles   ENABLE ROW LEVEL SECURITY;
ALTER TABLE targets    ENABLE ROW LEVEL SECURITY;
ALTER TABLE food_logs  ENABLE ROW LEVEL SECURITY;
ALTER TABLE weight_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE settings   ENABLE ROW LEVEL SECURITY;

-- Each user can only read/write their own rows
CREATE POLICY "own profile"      ON profiles     FOR ALL USING (auth.uid() = id)      WITH CHECK (auth.uid() = id);
CREATE POLICY "own targets"      ON targets      FOR ALL USING (auth.uid() = id)      WITH CHECK (auth.uid() = id);
CREATE POLICY "own food logs"    ON food_logs    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own weight logs"  ON weight_logs  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own settings"     ON settings     FOR ALL USING (auth.uid() = id)      WITH CHECK (auth.uid() = id);
