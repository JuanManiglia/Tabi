-- 038: vínculo opcional a un día + tipo de documento para trip_attachments
-- Se aplica a mano en Supabase (SQL Editor), mismo patrón que 025/026 y el
-- resto; este archivo es el registro en el repo.
--
-- Motivo (Ronda R, R3 — sección "Documentos" agrupada): la tabla y el bucket
-- privado `trip-docs` YA EXISTÍAN (025_trip_attachments.sql, extendido en
-- 026 para 'booking') — AttachmentList ya sube/lista/borra adjuntos por
-- reserva individual (vuelo/alojamiento/reserva). Lo que falta para la
-- sección agrupada nueva:
--   1. trip_day_id: un documento SUELTO (parent_type='trip', sin reserva
--      concreta detrás — el billete de un vuelo que aún no está en el
--      itinerario, o cualquier PDF general) puede vincularse a un día del
--      viaje SIN necesitar una fila en flights/accommodations/bookings.
--      Independiente de parent_type/parent_id a propósito: un adjunto de
--      una reserva concreta también podría llevar su propio trip_day_id si
--      hiciera falta más adelante, aunque hoy solo lo escribe el flujo de
--      subida general de la sección Documentos.
--   2. doc_type: para agrupar "Vuelos / Trenes / Hoteles / Otros" en la
--      sección nueva sin depender de parent_type (que describe qué ENTIDAD
--      es dueña del archivo, no qué tipo de documento es — un 'booking'
--      puede ser un tren o un coche de alquiler). NULL en filas viejas (pre
--      esta migración) — el código infiere un tipo razonable de parent_type
--      como fallback, ver listAllTripAttachments en app/actions/attachments.ts.

ALTER TABLE public.trip_attachments
  ADD COLUMN IF NOT EXISTS trip_day_id UUID REFERENCES public.trip_days(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS doc_type TEXT CHECK (doc_type IN ('flight','train','hotel','other'));

CREATE INDEX IF NOT EXISTS trip_attachments_day_idx ON public.trip_attachments(trip_day_id);
