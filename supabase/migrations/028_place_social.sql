-- Votaciones y comentarios del grupo sobre lugares (pensado para la lista de
-- deseos: "¿templo o mercado?"). Cualquier miembro del viaje —incluido el rol
-- viewer— puede votar y comentar: opinar es participar, no editar el plan.

CREATE TABLE IF NOT EXISTS public.place_votes (
  place_id   UUID NOT NULL REFERENCES public.places(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL DEFAULT auth.uid(),
  trip_id    UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  value      SMALLINT NOT NULL CHECK (value IN (-1, 1)),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (place_id, user_id)
);
CREATE INDEX IF NOT EXISTS place_votes_trip_idx ON public.place_votes(trip_id);

CREATE TABLE IF NOT EXISTS public.place_comments (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  place_id   UUID NOT NULL REFERENCES public.places(id) ON DELETE CASCADE,
  trip_id    UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  author_id  UUID NOT NULL DEFAULT auth.uid(),
  content    TEXT NOT NULL CHECK (char_length(content) BETWEEN 1 AND 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS place_comments_place_idx ON public.place_comments(place_id);
CREATE INDEX IF NOT EXISTS place_comments_trip_idx  ON public.place_comments(trip_id);

ALTER TABLE public.place_votes    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.place_comments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pv_select ON public.place_votes;
DROP POLICY IF EXISTS pv_insert ON public.place_votes;
DROP POLICY IF EXISTS pv_update ON public.place_votes;
DROP POLICY IF EXISTS pv_delete ON public.place_votes;
CREATE POLICY pv_select ON public.place_votes FOR SELECT TO authenticated
  USING (is_trip_owner(trip_id) OR is_trip_collaborator(trip_id));
CREATE POLICY pv_insert ON public.place_votes FOR INSERT TO authenticated
  WITH CHECK ((is_trip_owner(trip_id) OR is_trip_collaborator(trip_id)) AND user_id = auth.uid());
CREATE POLICY pv_update ON public.place_votes FOR UPDATE TO authenticated
  USING (user_id = auth.uid());
CREATE POLICY pv_delete ON public.place_votes FOR DELETE TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS pc_select ON public.place_comments;
DROP POLICY IF EXISTS pc_insert ON public.place_comments;
DROP POLICY IF EXISTS pc_delete ON public.place_comments;
CREATE POLICY pc_select ON public.place_comments FOR SELECT TO authenticated
  USING (is_trip_owner(trip_id) OR is_trip_collaborator(trip_id));
CREATE POLICY pc_insert ON public.place_comments FOR INSERT TO authenticated
  WITH CHECK ((is_trip_owner(trip_id) OR is_trip_collaborator(trip_id)) AND author_id = auth.uid());
-- Borra el autor... o el dueño del viaje (moderación).
CREATE POLICY pc_delete ON public.place_comments FOR DELETE TO authenticated
  USING (author_id = auth.uid() OR is_trip_owner(trip_id));
