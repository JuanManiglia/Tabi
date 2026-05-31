-- Extend user_progress_stats to count photo_spots created + visited.
-- Used by reevaluateBadges to award photo_spot_first and photographer_pro.
-- Must DROP first: PostgreSQL refuses to CREATE OR REPLACE when the return
-- row type changes (we're adding two new OUT columns).

DROP FUNCTION IF EXISTS public.user_progress_stats(UUID);

CREATE FUNCTION public.user_progress_stats(p_user UUID)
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
  collaborator_count    INTEGER,
  photo_spots_created   INTEGER,
  photo_spots_visited   INTEGER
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
       WHERE t.owner_id = p_user AND tc.user_id <> p_user),
    COALESCE((SELECT COUNT(*)::INT FROM photo_spots WHERE author_id = p_user AND is_hidden = FALSE), 0),
    COALESCE((SELECT COUNT(*)::INT FROM photo_spot_visits WHERE user_id = p_user), 0);
$$;
