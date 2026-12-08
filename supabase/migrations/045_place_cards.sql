-- Caché compartida y duradera de fichas de lugar (Google Places New: fotos,
-- valoración, horario, resumen, web, teléfono). Misma filosofía que place_hours:
-- el primer usuario que abre un lugar paga la consulta una vez; después es
-- gratis para todos. Se refresca a los 30 días. Alimenta la ficha de la app nativa.

CREATE TABLE IF NOT EXISTS public.place_cards (
  google_place_id TEXT PRIMARY KEY,
  card            JSONB NOT NULL,       -- PlaceCard (lib/places/card.ts)
  fetched_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.place_cards ENABLE ROW LEVEL SECURITY;

-- Datos de sitios públicos: cualquier usuario autenticado lee y alimenta la
-- caché. UPDATE permitido para el refresco a los 30 días.
DROP POLICY IF EXISTS pc_select ON public.place_cards;
DROP POLICY IF EXISTS pc_insert ON public.place_cards;
DROP POLICY IF EXISTS pc_update ON public.place_cards;
CREATE POLICY pc_select ON public.place_cards FOR SELECT TO authenticated USING (true);
CREATE POLICY pc_insert ON public.place_cards FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY pc_update ON public.place_cards FOR UPDATE TO authenticated USING (true);
