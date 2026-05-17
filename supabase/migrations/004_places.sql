-- Places (activities, attractions, meals, hotels, transport, etc. within a day)
-- trip_day_id is nullable → place lives in the "wish list" (unassigned) when NULL

CREATE TABLE places (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id        UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  trip_day_id    UUID REFERENCES trip_days(id) ON DELETE SET NULL,
  title          VARCHAR(300) NOT NULL,
  category       VARCHAR(20) DEFAULT 'custom'
                   CHECK (category IN ('attraction','nature','food','hotel','transport','event','shopping','custom')),
  notes          TEXT,
  address        TEXT,
  start_time     TIME,
  end_time       TIME,
  duration_min   INT,
  cost           DECIMAL(10,2),
  sort_order     FLOAT8 DEFAULT 0,
  created_at     TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX ON places(trip_id);
CREATE INDEX ON places(trip_day_id, sort_order);

ALTER TABLE places ENABLE ROW LEVEL SECURITY;

CREATE POLICY "places_select" ON places FOR SELECT
  USING (is_trip_owner(trip_id) OR is_trip_public(trip_id) OR is_trip_collaborator(trip_id));

CREATE POLICY "places_insert" ON places FOR INSERT
  WITH CHECK (is_trip_owner(trip_id) OR is_trip_editor(trip_id));

CREATE POLICY "places_update" ON places FOR UPDATE
  USING (is_trip_owner(trip_id) OR is_trip_editor(trip_id));

CREATE POLICY "places_delete" ON places FOR DELETE
  USING (is_trip_owner(trip_id) OR is_trip_editor(trip_id));
