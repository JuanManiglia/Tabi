-- 036: gastos personales por colaborador + presupuesto individual (Ronda O).
--
-- (1) paid_by en las 4 tablas con coste: de quién es un gasto NO compartido.
--     NULL = del dueño del viaje (fallback en código; así los gastos antiguos
--     no necesitan backfill y siguen contando como hasta ahora). Un gasto
--     compartido (is_shared) se sigue repartiendo ÷split_count entre todos,
--     independientemente de paid_by.
--
-- (2) trip_member_budgets: presupuesto POR PERSONA y viaje. El anillo de
--     "Mi gasto" de cada colaborador mide contra SU fila; "Viaje entero"
--     contra la suma (solo si todos los miembros definieron la suya).
--     Se siembra con el presupuesto actual del viaje como presupuesto del
--     dueño — nada se pierde. trips.budget queda como columna heredada
--     (el código deja de leerla al desplegar la ronda).

ALTER TABLE places         ADD COLUMN paid_by UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE accommodations ADD COLUMN paid_by UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE flights        ADD COLUMN paid_by UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE trip_bookings  ADD COLUMN paid_by UUID REFERENCES users(id) ON DELETE SET NULL;

CREATE TABLE trip_member_budgets (
  trip_id    UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  budget     NUMERIC(12,2) NOT NULL CHECK (budget >= 0),
  updated_at TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY (trip_id, user_id)
);

ALTER TABLE trip_member_budgets ENABLE ROW LEVEL SECURITY;

-- Todos los miembros del viaje VEN todos los presupuestos (hace falta para la
-- suma grupal); cada uno solo ESCRIBE el suyo. Funciones SECURITY DEFINER de
-- la 003 (patrón anti-recursión de la casa).
CREATE POLICY "member_budgets_select" ON trip_member_budgets FOR SELECT
  USING (is_trip_owner(trip_id) OR is_trip_collaborator(trip_id));

CREATE POLICY "member_budgets_insert" ON trip_member_budgets FOR INSERT
  WITH CHECK (user_id = auth.uid() AND (is_trip_owner(trip_id) OR is_trip_collaborator(trip_id)));

CREATE POLICY "member_budgets_update" ON trip_member_budgets FOR UPDATE
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "member_budgets_delete" ON trip_member_budgets FOR DELETE
  USING (user_id = auth.uid());

-- Siembra: el presupuesto del viaje pasa a ser el presupuesto personal del dueño.
INSERT INTO trip_member_budgets (trip_id, user_id, budget)
SELECT id, owner_id, budget FROM trips
WHERE budget IS NOT NULL AND budget > 0
ON CONFLICT (trip_id, user_id) DO NOTHING;
