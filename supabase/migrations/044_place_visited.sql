-- 044: "visitado" pasa a ser estado del viaje (Tabi 2.0, decisión V15).
-- Registro en el repo; se aplica a mano en Supabase (SQL Editor), mismo patrón
-- que 040/042/043.
--
-- Hasta ahora "visitado" vivía solo en el localStorage de cada móvil
-- (`tabi:visited:<placeId>`), así que cuando el guía del grupo marcaba una
-- parada, a los demás no les cambiaba nada. Con estas dos columnas la marca
-- viaja por el mismo canal que el resto de cambios de `places` (Realtime ya
-- escucha esa tabla en useRealtimeItinerary).
--
--   visited_at  NULL = pendiente; con fecha = visitada en ese momento.
--   visited_by  quién la marcó (para "Juan marcó Kiyomizu-dera").
--
-- Sin política nueva: marcar visitado es un UPDATE de `places`, que ya exige
-- owner/editor (034). Un lector sigue sin poder marcar.
--
-- Aditiva y opcional: ningún SELECT explícito debe nombrar estas columnas
-- hasta que la migración esté aplicada (lección de la 040) — leer con '*'.

ALTER TABLE public.places ADD COLUMN IF NOT EXISTS visited_at TIMESTAMPTZ;
ALTER TABLE public.places ADD COLUMN IF NOT EXISTS visited_by UUID REFERENCES public.users(id) ON DELETE SET NULL;
