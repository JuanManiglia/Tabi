-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Users (managed by Supabase Auth, this table is the public profile)
CREATE TABLE users (
  id         UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email      VARCHAR(300) UNIQUE NOT NULL,
  name       VARCHAR(200),
  avatar_url TEXT,
  google_id  VARCHAR(200),
  plan       VARCHAR(20) DEFAULT 'free',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Trips
CREATE TABLE trips (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title             VARCHAR(200) NOT NULL,
  cover_url         TEXT,
  cover_attribution TEXT,
  start_date        DATE,
  end_date          DATE,
  currency          VARCHAR(3) DEFAULT 'EUR',
  budget            DECIMAL(10,2),
  notes             TEXT,
  is_public         BOOLEAN DEFAULT FALSE,
  share_token       VARCHAR(64) UNIQUE DEFAULT encode(gen_random_bytes(32), 'hex'),
  created_at        TIMESTAMPTZ DEFAULT now(),
  updated_at        TIMESTAMPTZ DEFAULT now()
);

-- Trip Destinations
CREATE TABLE trip_destinations (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id     UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  city        VARCHAR(200) NOT NULL,
  country     VARCHAR(100) NOT NULL,
  lat         DECIMAL(9,6),
  lng         DECIMAL(9,6),
  arrival     DATE,
  departure   DATE,
  timezone    VARCHAR(50),
  sort_order  FLOAT8 DEFAULT 0
);

-- Trip Days
CREATE TABLE trip_days (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id    UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  day_number INT NOT NULL,
  date       DATE,
  title      VARCHAR(200),
  notes      TEXT,
  UNIQUE(trip_id, day_number)
);

-- Trip Collaborators
CREATE TABLE trip_collaborators (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id        UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  user_id        UUID REFERENCES users(id) ON DELETE SET NULL,
  email          VARCHAR(300),
  role           VARCHAR(20) DEFAULT 'editor',
  status         VARCHAR(20) DEFAULT 'pending',
  invite_token   VARCHAR(64) UNIQUE DEFAULT encode(gen_random_bytes(32), 'hex'),
  invite_expires TIMESTAMPTZ DEFAULT now() + interval '7 days',
  invited_at     TIMESTAMPTZ DEFAULT now(),
  accepted_at    TIMESTAMPTZ
);

-- User Badges
CREATE TABLE user_badges (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  badge     VARCHAR(50) NOT NULL,
  earned_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id, badge)
);

-- updated_at trigger for trips
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trips_updated_at
  BEFORE UPDATE ON trips
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Row Level Security
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE trip_destinations ENABLE ROW LEVEL SECURITY;
ALTER TABLE trip_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE trip_collaborators ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_badges ENABLE ROW LEVEL SECURITY;

-- Users: each user sees and edits only their own profile
CREATE POLICY "users_own" ON users
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- Trips: owner and accepted collaborators can view
CREATE POLICY "trips_select" ON trips FOR SELECT
  USING (
    owner_id = auth.uid()
    OR is_public = TRUE
    OR EXISTS (
      SELECT 1 FROM trip_collaborators
      WHERE trip_id = trips.id
        AND user_id = auth.uid()
        AND status = 'accepted'
    )
  );

CREATE POLICY "trips_insert" ON trips FOR INSERT
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY "trips_update" ON trips FOR UPDATE
  USING (
    owner_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM trip_collaborators
      WHERE trip_id = trips.id
        AND user_id = auth.uid()
        AND status = 'accepted'
        AND role IN ('editor', 'admin')
    )
  );

CREATE POLICY "trips_delete" ON trips FOR DELETE
  USING (owner_id = auth.uid());

-- Trip destinations: same access as trips
CREATE POLICY "trip_destinations_access" ON trip_destinations
  USING (
    EXISTS (
      SELECT 1 FROM trips
      WHERE id = trip_destinations.trip_id
        AND (owner_id = auth.uid() OR is_public = TRUE)
    )
    OR EXISTS (
      SELECT 1 FROM trip_collaborators
      WHERE trip_id = trip_destinations.trip_id
        AND user_id = auth.uid()
        AND status = 'accepted'
    )
  );

-- Trip days: same access as trips
CREATE POLICY "trip_days_access" ON trip_days
  USING (
    EXISTS (
      SELECT 1 FROM trips
      WHERE id = trip_days.trip_id
        AND (owner_id = auth.uid() OR is_public = TRUE)
    )
    OR EXISTS (
      SELECT 1 FROM trip_collaborators
      WHERE trip_id = trip_days.trip_id
        AND user_id = auth.uid()
        AND status = 'accepted'
    )
  );

-- Trip collaborators RLS by role
CREATE POLICY "trip_collaborators_select" ON trip_collaborators FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM trips
      WHERE id = trip_collaborators.trip_id
        AND owner_id = auth.uid()
    )
    OR user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM trip_collaborators tc2
      WHERE tc2.trip_id = trip_collaborators.trip_id
        AND tc2.user_id = auth.uid()
        AND tc2.status = 'accepted'
    )
  );

-- Only admin and owner can invite (insert) collaborators
CREATE POLICY "trip_collaborators_insert" ON trip_collaborators FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM trips
      WHERE id = trip_collaborators.trip_id
        AND owner_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM trip_collaborators tc2
      WHERE tc2.trip_id = trip_collaborators.trip_id
        AND tc2.user_id = auth.uid()
        AND tc2.status = 'accepted'
        AND tc2.role = 'admin'
    )
  );

-- Only admin and owner can change roles (update)
CREATE POLICY "trip_collaborators_update" ON trip_collaborators FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM trips
      WHERE id = trip_collaborators.trip_id
        AND owner_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM trip_collaborators tc2
      WHERE tc2.trip_id = trip_collaborators.trip_id
        AND tc2.user_id = auth.uid()
        AND tc2.status = 'accepted'
        AND tc2.role = 'admin'
    )
  );

-- Trigger: create user profile on registration
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO users (id, email, name, avatar_url)
  VALUES (
    NEW.id,
    NEW.email,
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'avatar_url'
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();
