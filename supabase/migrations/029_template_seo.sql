-- SEO y social de plantillas: contador real de copias + likes.
-- clone_count vive en el propio trip plantilla; como quien clona no puede
-- actualizar el trip de otro (RLS), el incremento va por RPC SECURITY DEFINER
-- acotado a plantillas públicas.

ALTER TABLE public.trips ADD COLUMN IF NOT EXISTS clone_count INTEGER NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.bump_clone_count(p_trip UUID)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  UPDATE trips SET clone_count = clone_count + 1
  WHERE id = p_trip AND is_template = true AND is_public = true;
END;
$$;
GRANT EXECUTE ON FUNCTION public.bump_clone_count(UUID) TO authenticated;

-- Likes de plantillas: 1 por usuario. Lectura pública (la página de detalle
-- es indexable y anónima); dar/quitar like requiere sesión.
CREATE TABLE IF NOT EXISTS public.template_likes (
  trip_id    UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (trip_id, user_id)
);

ALTER TABLE public.template_likes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tlk_select ON public.template_likes;
DROP POLICY IF EXISTS tlk_insert ON public.template_likes;
DROP POLICY IF EXISTS tlk_delete ON public.template_likes;
CREATE POLICY tlk_select ON public.template_likes FOR SELECT TO anon, authenticated
  USING (is_trip_public(trip_id));
CREATE POLICY tlk_insert ON public.template_likes FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND is_trip_public(trip_id));
CREATE POLICY tlk_delete ON public.template_likes FOR DELETE TO authenticated
  USING (user_id = auth.uid());
