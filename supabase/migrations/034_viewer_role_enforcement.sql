-- 034: refuerzo de RLS para el rol de lectura (Ronda I)
--
-- Auditoría previa (ver informe): TODAS las políticas de escritura
-- (INSERT/UPDATE/DELETE) de las tablas del plan — places, trip_days,
-- trip_destinations, trips, accommodations, flights, trip_bookings,
-- diary_entries, trip_checklist_items, trip_expenses/trip_settlements,
-- trip_attachments, trip_entry_docs — YA exigían is_trip_owner OR
-- is_trip_editor (nunca is_trip_collaborator a secas). El bug reportado
-- ("un viewer puede mover/borrar tarjetas") era 100% de FRONTEND: no existía
-- gating de rol en la UI, así que un viewer veía y podía "usar" los mismos
-- controles que un editor. Su drag/delete parecía funcionar (estado
-- optimista) pero nunca persistía: un UPDATE/DELETE cuyo WHERE queda filtrado
-- por RLS devuelve éxito con 0 filas afectadas (Postgrest no lo trata como
-- error), así que el cliente no se enteraba del fallo hasta recargar.
--
-- El ÚNICO cambio real de política que hace falta es la excepción de la
-- lista de deseos: hoy places_insert exige owner/editor para CUALQUIER
-- inserción, así que ni siquiera el "Añadir a la lista de deseos" (petición
-- explícita del usuario para el rol lector) funciona para un viewer. La
-- lista de deseos vive en `places` con trip_day_id IS NULL — se abre el
-- INSERT a cualquier colaborador aceptado SOLO en ese caso; asignarla a un
-- día sigue siendo un UPDATE de trip_day_id, que sigue exigiendo editor.

DROP POLICY IF EXISTS "places_insert" ON places;
CREATE POLICY "places_insert" ON places FOR INSERT
  WITH CHECK (
    is_trip_owner(trip_id)
    OR is_trip_editor(trip_id)
    OR (trip_day_id IS NULL AND is_trip_collaborator(trip_id))
  );

-- Nota: place_votes / place_comments (028_place_social.sql) ya permiten
-- is_trip_collaborator sin restricción — opinar no es editar el plan, se
-- deja tal cual, no hace falta tocarlas.
