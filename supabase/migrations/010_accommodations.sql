CREATE TABLE accommodations (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id          UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  name             VARCHAR(300) NOT NULL,
  address          TEXT,
  lat              FLOAT8,
  lng              FLOAT8,
  check_in_date    DATE NOT NULL,
  check_out_date   DATE NOT NULL,
  check_in_time    TIME,
  check_out_time   TIME,
  confirmation_no  VARCHAR(100),
  cost             DECIMAL(10,2),
  notes            TEXT,
  photo_url        TEXT,
  created_at       TIMESTAMPTZ DEFAULT now(),
  CONSTRAINT stay_dates_valid CHECK (check_out_date > check_in_date)
);

CREATE INDEX ON accommodations(trip_id);
CREATE INDEX ON accommodations(trip_id, check_in_date);

ALTER TABLE accommodations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "stays_select" ON accommodations FOR SELECT
  USING (is_trip_owner(trip_id) OR is_trip_public(trip_id) OR is_trip_collaborator(trip_id));

CREATE POLICY "stays_insert" ON accommodations FOR INSERT
  WITH CHECK (is_trip_owner(trip_id) OR is_trip_editor(trip_id));

CREATE POLICY "stays_update" ON accommodations FOR UPDATE
  USING (is_trip_owner(trip_id) OR is_trip_editor(trip_id));

CREATE POLICY "stays_delete" ON accommodations FOR DELETE
  USING (is_trip_owner(trip_id) OR is_trip_editor(trip_id));
