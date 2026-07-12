-- Reservas genéricas: alquiler de coche, tours/actividades, entradas con
-- hora, restaurantes y otras. Complementan a `flights` (transporte) y
-- `accommodations` (hospedaje) — mismos patrones de RLS.

CREATE TABLE IF NOT EXISTS public.trip_bookings (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id         UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  kind            TEXT NOT NULL CHECK (kind IN ('car','tour','ticket','restaurant','other')),
  title           TEXT NOT NULL,
  booking_date    DATE,
  booking_time    TIME,
  end_date        DATE,        -- alquiler de coche: fecha de devolución
  location        TEXT,
  confirmation_no TEXT,
  cost            NUMERIC(12,2),
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS trip_bookings_trip_idx ON public.trip_bookings(trip_id);

ALTER TABLE public.trip_bookings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tb_select ON public.trip_bookings;
DROP POLICY IF EXISTS tb_insert ON public.trip_bookings;
DROP POLICY IF EXISTS tb_update ON public.trip_bookings;
DROP POLICY IF EXISTS tb_delete ON public.trip_bookings;
CREATE POLICY tb_select ON public.trip_bookings FOR SELECT TO authenticated
  USING (is_trip_owner(trip_id) OR is_trip_collaborator(trip_id));
CREATE POLICY tb_insert ON public.trip_bookings FOR INSERT TO authenticated
  WITH CHECK (is_trip_owner(trip_id) OR is_trip_editor(trip_id));
CREATE POLICY tb_update ON public.trip_bookings FOR UPDATE TO authenticated
  USING (is_trip_owner(trip_id) OR is_trip_editor(trip_id));
CREATE POLICY tb_delete ON public.trip_bookings FOR DELETE TO authenticated
  USING (is_trip_owner(trip_id) OR is_trip_editor(trip_id));

-- Los adjuntos también aplican a estas reservas.
ALTER TABLE public.trip_attachments DROP CONSTRAINT IF EXISTS trip_attachments_parent_type_check;
ALTER TABLE public.trip_attachments ADD CONSTRAINT trip_attachments_parent_type_check
  CHECK (parent_type IN ('flight','accommodation','place','trip','booking'));
