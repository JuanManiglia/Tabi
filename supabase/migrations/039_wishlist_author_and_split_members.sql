-- 039: autor de deseos/lugares + reparto de gasto por participantes.
-- Aplicada a mano en Supabase (SQL Editor), mismo patrón que 030/031/032/036;
-- este archivo es el registro en el repo. El código DEGRADA sin ella
-- aplicada (added_by/participantes simplemente no disponibles, ver R6/R7).
--
-- (1) places.added_by: quién creó el lugar/deseo. NULL = histórico (creado
--     antes de esta migración, o el dato se perdió) — se trata como el dueño
--     del viaje en el código, mismo fallback que paid_by (036). ON DELETE
--     SET NULL: si el autor borra su cuenta, el lugar no desaparece, solo
--     pierde la atribución.
--
-- (2) expense_split_members: quién participa en un gasto GRUPAL concreto.
--     Hasta ahora is_shared+split_count (033) reparte entre "split_count"
--     personas mundo pero no puede decir CUÁLES — myGroupShare y
--     porPersona.compartidos daban el mismo número a todo el mundo (ver
--     comentarios en lib/trips/budget.ts, Ronda O). parent_type/parent_id
--     genérico para poder cubrir cualquier tabla con coste (places,
--     accommodations, flights, trip_bookings) sin cuatro tablas casi
--     idénticas — hoy solo 'place' tiene UI para editarlo (ExpenseSheet,
--     R7); el resto queda listo para cuando CostEditor lo adopte, sin
--     necesitar otra migración.
--     Sin filas para un parent_id = comportamiento actual (se reparte entre
--     TODOS, vía split_count) — compatibilidad explícita, no hace falta
--     backfill.

ALTER TABLE places ADD COLUMN added_by UUID REFERENCES users(id) ON DELETE SET NULL;

CREATE TABLE expense_split_members (
  parent_type TEXT NOT NULL CHECK (parent_type IN ('place', 'accommodation', 'flight', 'trip_booking')),
  parent_id   UUID NOT NULL,
  trip_id     UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (parent_type, parent_id, user_id)
);
CREATE INDEX expense_split_members_parent_idx ON expense_split_members(parent_type, parent_id);
CREATE INDEX expense_split_members_trip_idx   ON expense_split_members(trip_id);

ALTER TABLE expense_split_members ENABLE ROW LEVEL SECURITY;

-- Mismo patrón que trip_collaborators/place_votes (003/028): funciones
-- SECURITY DEFINER anti-recursión. Cualquier miembro del viaje LEE (hace
-- falta para pintar el reparto ajeno); escribir (insert/delete de filas de
-- participantes) exige poder editar el plan, no basta con ser viewer —
-- mismo criterio que updatePlaceExpense/canEdit en el resto de la app.
CREATE POLICY "expense_split_members_select" ON expense_split_members FOR SELECT
  USING (is_trip_owner(trip_id) OR is_trip_collaborator(trip_id));

CREATE POLICY "expense_split_members_insert" ON expense_split_members FOR INSERT
  WITH CHECK (is_trip_owner(trip_id) OR is_trip_editor(trip_id));

CREATE POLICY "expense_split_members_delete" ON expense_split_members FOR DELETE
  USING (is_trip_owner(trip_id) OR is_trip_editor(trip_id));
