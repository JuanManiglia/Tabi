CREATE TABLE flights (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id           UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  airline           VARCHAR(100),
  flight_number     VARCHAR(20),
  departure_airport VARCHAR(10),
  departure_city    VARCHAR(150),
  departure_date    DATE,
  departure_time    TIME,
  arrival_airport   VARCHAR(10),
  arrival_city      VARCHAR(150),
  arrival_date      DATE,
  arrival_time      TIME,
  confirmation_no   VARCHAR(100),
  cost              DECIMAL(10,2),
  notes             TEXT,
  sort_order        INTEGER NOT NULL DEFAULT 0,
  created_at        TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX ON flights(trip_id);
CREATE INDEX ON flights(trip_id, departure_date);

ALTER TABLE flights ENABLE ROW LEVEL SECURITY;

CREATE POLICY "flights_select" ON flights FOR SELECT
  USING (is_trip_owner(trip_id) OR is_trip_public(trip_id) OR is_trip_collaborator(trip_id));

CREATE POLICY "flights_insert" ON flights FOR INSERT
  WITH CHECK (is_trip_owner(trip_id) OR is_trip_editor(trip_id));

CREATE POLICY "flights_update" ON flights FOR UPDATE
  USING (is_trip_owner(trip_id) OR is_trip_editor(trip_id));

CREATE POLICY "flights_delete" ON flights FOR DELETE
  USING (is_trip_owner(trip_id) OR is_trip_editor(trip_id));
