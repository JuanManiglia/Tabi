-- 043: historial por día (Ronda S7 — "Comparar versiones").
-- Registro en el repo; se aplica a mano en Supabase (SQL Editor), mismo patrón
-- que 030/031/039/040/042.
--
-- Cada vez que se acepta un día (o paradas sueltas) desde Comparar versiones,
-- o se restaura una versión anterior, se guarda ANTES una foto del día: las
-- filas de `places` tal cual estaban, como jsonb. "Restaurar" la devuelve sin
-- perder nada (ver app/actions/compare.ts: applyDayPlan / restoreDaySnapshot).
--
-- `source` deja la puerta abierta a que "Optimizar ruta" (y ediciones manuales)
-- guarden también su foto en una ronda futura; hoy solo escriben 'compare' y
-- 'restore'.
--
-- El código DEGRADA sin esta migración: aplicar un día sigue funcionando, solo
-- que sin historial (la pantalla avisa de que falta aplicarla).

CREATE TABLE IF NOT EXISTS public.trip_day_snapshots (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id     UUID NOT NULL REFERENCES public.trips(id)     ON DELETE CASCADE,
  trip_day_id UUID NOT NULL REFERENCES public.trip_days(id) ON DELETE CASCADE,
  label       TEXT NOT NULL,
  source      TEXT NOT NULL CHECK (source IN ('compare', 'restore', 'optimize', 'manual')),
  places      JSONB NOT NULL,
  created_by  UUID,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS trip_day_snapshots_day_idx
  ON public.trip_day_snapshots (trip_day_id, created_at DESC);

ALTER TABLE public.trip_day_snapshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tds_select ON public.trip_day_snapshots;
DROP POLICY IF EXISTS tds_insert ON public.trip_day_snapshots;
DROP POLICY IF EXISTS tds_delete ON public.trip_day_snapshots;

-- Cualquier miembro del viaje puede ver el historial...
CREATE POLICY tds_select ON public.trip_day_snapshots FOR SELECT TO authenticated
  USING (is_trip_owner(trip_id) OR is_trip_collaborator(trip_id));
-- ...pero solo quien edita el plan guarda y borra versiones.
CREATE POLICY tds_insert ON public.trip_day_snapshots FOR INSERT TO authenticated
  WITH CHECK (is_trip_owner(trip_id) OR is_trip_editor(trip_id));
CREATE POLICY tds_delete ON public.trip_day_snapshots FOR DELETE TO authenticated
  USING (is_trip_owner(trip_id) OR is_trip_editor(trip_id));
