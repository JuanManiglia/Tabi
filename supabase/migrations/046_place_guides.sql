-- Caché compartida y duradera de guías de lugar (texto de "qué es, historia, qué no
-- perderse, consejos"). Se genera UNA vez con Claude a partir de Wikipedia y se sirve
-- a todos los usuarios, así el coste del modelo se paga una sola vez por lugar.
-- Caduca a los 180 días (30 si el lugar salió "unknown"). Alimenta la ficha de la app nativa.

CREATE TABLE IF NOT EXISTS public.place_guides (
  google_place_id TEXT PRIMARY KEY,
  guide           JSONB NOT NULL,       -- PlaceGuide (lib/places/guide.ts)
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.place_guides ENABLE ROW LEVEL SECURITY;

-- Datos de sitios públicos: cualquier usuario autenticado lee y alimenta la
-- caché. UPDATE permitido para regenerar la guía cuando caduca.
DROP POLICY IF EXISTS pg_select ON public.place_guides;
DROP POLICY IF EXISTS pg_insert ON public.place_guides;
DROP POLICY IF EXISTS pg_update ON public.place_guides;
CREATE POLICY pg_select ON public.place_guides FOR SELECT TO authenticated USING (true);
CREATE POLICY pg_insert ON public.place_guides FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY pg_update ON public.place_guides FOR UPDATE TO authenticated USING (true);
