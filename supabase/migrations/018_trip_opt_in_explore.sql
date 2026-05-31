-- Templates mining: per-trip opt-in to publish in /explore.
-- The reward is a higher places-per-trip cap for free users plus, once the trip
-- passes the scoring threshold, automatic publication as a public template + 30
-- days of Tabi Pro for the author.

ALTER TABLE trips
  ADD COLUMN opt_in_explore         BOOLEAN     NOT NULL DEFAULT FALSE,
  ADD COLUMN opt_in_explore_at      TIMESTAMPTZ,
  ADD COLUMN template_published_at  TIMESTAMPTZ;

CREATE INDEX ON trips (opt_in_explore) WHERE opt_in_explore = TRUE;
CREATE INDEX ON trips (template_published_at DESC) WHERE template_published_at IS NOT NULL;

-- Helper RPC: count clones derived from a template via a naive title heuristic.
-- Returns 0 today (we don't yet track clone parentage explicitly); reserved so
-- the API surface stays stable when we add real tracking.
CREATE OR REPLACE FUNCTION public.template_clone_count(p_trip UUID)
RETURNS INTEGER
LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT 0::INTEGER;
$$;

GRANT EXECUTE ON FUNCTION public.template_clone_count(UUID) TO authenticated;
