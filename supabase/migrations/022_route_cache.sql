-- Shared, durable route cache. A non-transit route between two fixed points
-- never changes, so once ANY user computes it we store the geometry + duration
-- here and never pay Google Directions for it again — for anyone, on any device.
-- (The per-device localStorage cache is an L1 in front of this L2.)
--
-- This is the main lever against "paying while barely using the app": opening a
-- multi-day trip used to re-bill every segment on every fresh device. Now the
-- first person to open a given route pays once; everyone after is free forever.

CREATE TABLE IF NOT EXISTS public.route_cache (
  key        TEXT PRIMARY KEY,      -- "<origin>><dest>|<MODE>" (place_id or lat,lng)
  result     JSONB,                 -- RouteResult, or JSON null when Google found no route
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.route_cache ENABLE ROW LEVEL SECURITY;

-- Route geometry is not sensitive: any signed-in user may read and populate the
-- cache. Writes only ever ADD entries (no update/delete), so one user cannot
-- corrupt another's routes.
DROP POLICY IF EXISTS route_cache_read   ON public.route_cache;
DROP POLICY IF EXISTS route_cache_insert ON public.route_cache;
CREATE POLICY route_cache_read   ON public.route_cache FOR SELECT TO authenticated USING (true);
CREATE POLICY route_cache_insert ON public.route_cache FOR INSERT TO authenticated WITH CHECK (true);
