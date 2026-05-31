-- User progress: XP, level, temporary Pro unlocks from gamification.
-- Earned badges live in the existing user_badges table (migration 001).
CREATE TABLE user_progress (
  user_id          UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  xp               INTEGER NOT NULL DEFAULT 0,
  level            INTEGER NOT NULL DEFAULT 1,
  pro_unlock_until TIMESTAMPTZ,
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX ON user_progress(level);
CREATE INDEX ON user_progress(xp DESC);

ALTER TABLE user_progress ENABLE ROW LEVEL SECURITY;

-- Read: anyone can read another user's progress (powering public profile pages)
CREATE POLICY "user_progress_select_all" ON user_progress
  FOR SELECT USING (TRUE);

-- Write: only the row owner can update via authenticated session, plus a service-role
-- bypass for backend server actions / triggers.
CREATE POLICY "user_progress_insert_self" ON user_progress
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "user_progress_update_self" ON user_progress
  FOR UPDATE USING (auth.uid() = user_id);

-- Auto-bootstrap a row when a new user is created (alongside the existing
-- handle_new_user trigger that fills the public.users row).
CREATE OR REPLACE FUNCTION public.bootstrap_user_progress()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO user_progress (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_user_created_bootstrap_progress
  AFTER INSERT ON users
  FOR EACH ROW EXECUTE FUNCTION public.bootstrap_user_progress();

-- Backfill rows for existing users
INSERT INTO user_progress (user_id)
SELECT id FROM users
ON CONFLICT DO NOTHING;

-- Stats RPC: returns the counters used to evaluate which badges a user has earned.
-- Single round-trip is cheaper than 8 separate queries from the server.
CREATE OR REPLACE FUNCTION public.user_progress_stats(p_user UUID)
RETURNS TABLE (
  place_count           INTEGER,
  food_count            INTEGER,
  nature_count          INTEGER,
  attraction_count      INTEGER,
  trip_count            INTEGER,
  completed_trip_count  INTEGER,
  template_count        INTEGER,
  country_count         INTEGER,
  city_count            INTEGER,
  longest_trip_days     INTEGER,
  collaborator_count    INTEGER
) LANGUAGE sql STABLE SECURITY DEFINER AS $$
  WITH
    owned_trip_ids AS (
      SELECT id FROM trips WHERE owner_id = p_user
    ),
    owned_place_categories AS (
      SELECT p.category
      FROM places p
      WHERE p.trip_id IN (SELECT id FROM owned_trip_ids)
    ),
    owned_destinations AS (
      SELECT DISTINCT country, city FROM trip_destinations
      WHERE trip_id IN (SELECT id FROM owned_trip_ids)
    )
  SELECT
    (SELECT COUNT(*)::INT FROM owned_place_categories),
    (SELECT COUNT(*)::INT FROM owned_place_categories WHERE category = 'food'),
    (SELECT COUNT(*)::INT FROM owned_place_categories WHERE category = 'nature'),
    (SELECT COUNT(*)::INT FROM owned_place_categories WHERE category = 'attraction'),
    (SELECT COUNT(*)::INT FROM owned_trip_ids),
    (SELECT COUNT(*)::INT FROM trips WHERE owner_id = p_user AND end_date IS NOT NULL AND end_date < CURRENT_DATE),
    (SELECT COUNT(*)::INT FROM trips WHERE owner_id = p_user AND is_template = TRUE AND is_public = TRUE),
    (SELECT COUNT(DISTINCT country)::INT FROM owned_destinations),
    (SELECT COUNT(*)::INT FROM owned_destinations),
    COALESCE((
      SELECT MAX(end_date - start_date + 1)::INT
      FROM trips
      WHERE owner_id = p_user AND start_date IS NOT NULL AND end_date IS NOT NULL
    ), 0),
    (SELECT COUNT(*)::INT FROM trip_collaborators tc
       JOIN trips t ON t.id = tc.trip_id
       WHERE t.owner_id = p_user AND tc.user_id <> p_user);
$$;

GRANT EXECUTE ON FUNCTION public.user_progress_stats(UUID) TO authenticated;
