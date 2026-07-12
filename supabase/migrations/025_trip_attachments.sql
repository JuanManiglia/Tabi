-- Adjuntos de reservas (billetes, PDFs de entradas, confirmaciones) en un
-- bucket PRIVADO `trip-docs`. La ruta de cada archivo es `<trip_id>/<file>`,
-- y las políticas de Storage cuelgan de la pertenencia al viaje (mismos
-- helpers RLS que el resto). El acceso de lectura es vía URLs firmadas.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'trip-docs', 'trip-docs', false, 10485760,  -- 10 MB
  ARRAY['application/pdf','image/jpeg','image/png','image/webp','image/heic']
)
ON CONFLICT (id) DO UPDATE
  SET file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Metadatos: a qué reserva pertenece cada archivo.
CREATE TABLE IF NOT EXISTS public.trip_attachments (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id     UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  parent_type TEXT NOT NULL CHECK (parent_type IN ('flight','accommodation','place','trip')),
  parent_id   UUID,                -- NULL = documento general del viaje
  file_path   TEXT NOT NULL,       -- ruta dentro del bucket trip-docs
  file_name   TEXT NOT NULL,
  mime_type   TEXT,
  size_bytes  INTEGER,
  created_by  UUID NOT NULL DEFAULT auth.uid(),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS trip_attachments_trip_idx   ON public.trip_attachments(trip_id);
CREATE INDEX IF NOT EXISTS trip_attachments_parent_idx ON public.trip_attachments(parent_type, parent_id);

ALTER TABLE public.trip_attachments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ta_select ON public.trip_attachments;
DROP POLICY IF EXISTS ta_insert ON public.trip_attachments;
DROP POLICY IF EXISTS ta_delete ON public.trip_attachments;
CREATE POLICY ta_select ON public.trip_attachments FOR SELECT TO authenticated
  USING (is_trip_owner(trip_id) OR is_trip_collaborator(trip_id));
CREATE POLICY ta_insert ON public.trip_attachments FOR INSERT TO authenticated
  WITH CHECK (is_trip_owner(trip_id) OR is_trip_editor(trip_id));
CREATE POLICY ta_delete ON public.trip_attachments FOR DELETE TO authenticated
  USING (is_trip_owner(trip_id) OR is_trip_editor(trip_id));

-- Storage: el primer segmento de la ruta es el trip_id → mismas reglas.
DROP POLICY IF EXISTS "trip-docs read"   ON storage.objects;
DROP POLICY IF EXISTS "trip-docs insert" ON storage.objects;
DROP POLICY IF EXISTS "trip-docs delete" ON storage.objects;
CREATE POLICY "trip-docs read" ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'trip-docs'
    AND (is_trip_owner(((storage.foldername(name))[1])::uuid)
      OR is_trip_collaborator(((storage.foldername(name))[1])::uuid))
  );
CREATE POLICY "trip-docs insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'trip-docs'
    AND (is_trip_owner(((storage.foldername(name))[1])::uuid)
      OR is_trip_editor(((storage.foldername(name))[1])::uuid))
  );
CREATE POLICY "trip-docs delete" ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'trip-docs'
    AND (is_trip_owner(((storage.foldername(name))[1])::uuid)
      OR is_trip_editor(((storage.foldername(name))[1])::uuid))
  );
