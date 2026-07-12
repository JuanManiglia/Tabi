-- Caché compartida y duradera de horarios de apertura (Google Places New,
-- fieldMask=regularOpeningHours). Misma filosofía que route_cache: el primer
-- usuario que planifica un sitio paga la consulta una vez; después es gratis
-- para todos. Se refresca a los 30 días (los horarios cambian poco).
-- Alimenta la detección de conflictos: "este museo cierra el día que lo tienes".

CREATE TABLE IF NOT EXISTS public.place_hours (
  place_id   TEXT PRIMARY KEY,        -- google_place_id
  hours      JSONB,                   -- { periods, weekdayDescriptions } o null si el sitio no publica horarios
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.place_hours ENABLE ROW LEVEL SECURITY;

-- Horarios de sitios públicos: cualquier usuario autenticado lee y alimenta la
-- caché. UPDATE permitido para el refresco a los 30 días.
DROP POLICY IF EXISTS ph_select ON public.place_hours;
DROP POLICY IF EXISTS ph_insert ON public.place_hours;
DROP POLICY IF EXISTS ph_update ON public.place_hours;
CREATE POLICY ph_select ON public.place_hours FOR SELECT TO authenticated USING (true);
CREATE POLICY ph_insert ON public.place_hours FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY ph_update ON public.place_hours FOR UPDATE TO authenticated USING (true);
