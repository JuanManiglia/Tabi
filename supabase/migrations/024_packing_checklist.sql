-- Checklist de equipaje (y listas de preparación en general) por viaje.
-- Los ítems los crea el usuario a mano o la IA (generatePackingList) según
-- destino, fechas y clima típico. Cualquier miembro marca/desmarca.

CREATE TABLE IF NOT EXISTS public.trip_checklist_items (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id     UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  label       TEXT NOT NULL,
  group_label TEXT,                          -- "Documentos", "Ropa", "Salud y aseo", "Tecnología", "Otros"
  checked     BOOLEAN NOT NULL DEFAULT false,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS trip_checklist_trip_idx ON public.trip_checklist_items(trip_id);

ALTER TABLE public.trip_checklist_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tcl_select ON public.trip_checklist_items;
DROP POLICY IF EXISTS tcl_insert ON public.trip_checklist_items;
DROP POLICY IF EXISTS tcl_update ON public.trip_checklist_items;
DROP POLICY IF EXISTS tcl_delete ON public.trip_checklist_items;
CREATE POLICY tcl_select ON public.trip_checklist_items FOR SELECT TO authenticated
  USING (is_trip_owner(trip_id) OR is_trip_collaborator(trip_id));
CREATE POLICY tcl_insert ON public.trip_checklist_items FOR INSERT TO authenticated
  WITH CHECK (is_trip_owner(trip_id) OR is_trip_editor(trip_id));
CREATE POLICY tcl_update ON public.trip_checklist_items FOR UPDATE TO authenticated
  USING (is_trip_owner(trip_id) OR is_trip_editor(trip_id));
CREATE POLICY tcl_delete ON public.trip_checklist_items FOR DELETE TO authenticated
  USING (is_trip_owner(trip_id) OR is_trip_editor(trip_id));
