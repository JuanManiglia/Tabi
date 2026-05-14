-- Fix infinite recursion in RLS policies.
-- Root cause: trips_select queries trip_collaborators, and
-- trip_collaborators_select queries trips → infinite cycle.
-- Solution: SECURITY DEFINER helper functions that bypass RLS for subqueries.

CREATE OR REPLACE FUNCTION is_trip_owner(p_trip_id UUID)
RETURNS BOOLEAN
LANGUAGE sql SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.trips
    WHERE id = p_trip_id AND owner_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION is_trip_collaborator(p_trip_id UUID)
RETURNS BOOLEAN
LANGUAGE sql SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.trip_collaborators
    WHERE trip_id = p_trip_id
      AND user_id = auth.uid()
      AND status = 'accepted'
  );
$$;

CREATE OR REPLACE FUNCTION is_trip_editor(p_trip_id UUID)
RETURNS BOOLEAN
LANGUAGE sql SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.trip_collaborators
    WHERE trip_id = p_trip_id
      AND user_id = auth.uid()
      AND status = 'accepted'
      AND role IN ('editor', 'admin')
  );
$$;

CREATE OR REPLACE FUNCTION is_trip_admin(p_trip_id UUID)
RETURNS BOOLEAN
LANGUAGE sql SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.trip_collaborators
    WHERE trip_id = p_trip_id
      AND user_id = auth.uid()
      AND status = 'accepted'
      AND role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION is_trip_public(p_trip_id UUID)
RETURNS BOOLEAN
LANGUAGE sql SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.trips
    WHERE id = p_trip_id AND is_public = TRUE
  );
$$;

-- ─── Recreate trips policies ───────────────────────────────────────────────

DROP POLICY IF EXISTS "trips_select" ON trips;
DROP POLICY IF EXISTS "trips_update" ON trips;

CREATE POLICY "trips_select" ON trips FOR SELECT
  USING (
    owner_id = auth.uid()
    OR is_public = TRUE
    OR is_trip_collaborator(id)
  );

CREATE POLICY "trips_update" ON trips FOR UPDATE
  USING (
    owner_id = auth.uid()
    OR is_trip_editor(id)
  );

-- ─── Recreate trip_destinations policies ──────────────────────────────────

DROP POLICY IF EXISTS "trip_destinations_select" ON trip_destinations;
DROP POLICY IF EXISTS "trip_destinations_insert" ON trip_destinations;
DROP POLICY IF EXISTS "trip_destinations_update" ON trip_destinations;
DROP POLICY IF EXISTS "trip_destinations_delete" ON trip_destinations;

CREATE POLICY "trip_destinations_select" ON trip_destinations FOR SELECT
  USING (
    is_trip_owner(trip_id)
    OR is_trip_public(trip_id)
    OR is_trip_collaborator(trip_id)
  );

CREATE POLICY "trip_destinations_insert" ON trip_destinations FOR INSERT
  WITH CHECK (is_trip_owner(trip_id) OR is_trip_editor(trip_id));

CREATE POLICY "trip_destinations_update" ON trip_destinations FOR UPDATE
  USING (is_trip_owner(trip_id) OR is_trip_editor(trip_id));

CREATE POLICY "trip_destinations_delete" ON trip_destinations FOR DELETE
  USING (is_trip_owner(trip_id) OR is_trip_editor(trip_id));

-- ─── Recreate trip_days policies ──────────────────────────────────────────

DROP POLICY IF EXISTS "trip_days_select" ON trip_days;
DROP POLICY IF EXISTS "trip_days_insert" ON trip_days;
DROP POLICY IF EXISTS "trip_days_update" ON trip_days;
DROP POLICY IF EXISTS "trip_days_delete" ON trip_days;

CREATE POLICY "trip_days_select" ON trip_days FOR SELECT
  USING (
    is_trip_owner(trip_id)
    OR is_trip_public(trip_id)
    OR is_trip_collaborator(trip_id)
  );

CREATE POLICY "trip_days_insert" ON trip_days FOR INSERT
  WITH CHECK (is_trip_owner(trip_id) OR is_trip_editor(trip_id));

CREATE POLICY "trip_days_update" ON trip_days FOR UPDATE
  USING (is_trip_owner(trip_id) OR is_trip_editor(trip_id));

CREATE POLICY "trip_days_delete" ON trip_days FOR DELETE
  USING (is_trip_owner(trip_id) OR is_trip_editor(trip_id));

-- ─── Recreate trip_collaborators policies ─────────────────────────────────

DROP POLICY IF EXISTS "trip_collaborators_select" ON trip_collaborators;
DROP POLICY IF EXISTS "trip_collaborators_insert" ON trip_collaborators;
DROP POLICY IF EXISTS "trip_collaborators_update" ON trip_collaborators;
DROP POLICY IF EXISTS "trip_collaborators_delete" ON trip_collaborators;

CREATE POLICY "trip_collaborators_select" ON trip_collaborators FOR SELECT
  USING (
    user_id = auth.uid()
    OR is_trip_owner(trip_id)
    OR is_trip_collaborator(trip_id)
  );

CREATE POLICY "trip_collaborators_insert" ON trip_collaborators FOR INSERT
  WITH CHECK (is_trip_owner(trip_id) OR is_trip_admin(trip_id));

CREATE POLICY "trip_collaborators_update" ON trip_collaborators FOR UPDATE
  USING (
    is_trip_owner(trip_id)
    OR is_trip_admin(trip_id)
    OR (user_id = auth.uid() AND status = 'pending')
  )
  WITH CHECK (
    is_trip_owner(trip_id)
    OR is_trip_admin(trip_id)
    OR (user_id = auth.uid() AND status = 'accepted')
  );

CREATE POLICY "trip_collaborators_delete" ON trip_collaborators FOR DELETE
  USING (
    is_trip_owner(trip_id)
    OR user_id = auth.uid()
    OR is_trip_admin(trip_id)
  );
