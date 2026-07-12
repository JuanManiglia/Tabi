-- Ledger de gastos del grupo (estilo Splitwise): quién pagó cada gasto, entre
-- quiénes se reparte, y liquidaciones ("Ana pagó 34€ a Juan"). Los saldos se
-- calculan en el cliente a partir de estas dos tablas.
--
-- Convive con los costes del plan (places.cost / accommodations.cost /
-- flights.cost): el tab Presupuesto sigue sumando el PLAN; este ledger
-- registra los pagos REALES del grupo.

CREATE TABLE IF NOT EXISTS public.trip_expenses (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id         UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  place_id        UUID REFERENCES public.places(id) ON DELETE CASCADE,  -- enlace opcional a un lugar
  title           TEXT NOT NULL,
  amount          NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
  paid_by         UUID NOT NULL,                    -- auth.users id del pagador
  participant_ids UUID[] NOT NULL DEFAULT '{}',     -- entre quiénes se reparte
  expense_date    DATE,
  created_by      UUID NOT NULL DEFAULT auth.uid(),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Un lugar tiene como mucho UN gasto en el ledger (espeja places.cost).
CREATE UNIQUE INDEX IF NOT EXISTS trip_expenses_place_uniq ON public.trip_expenses(place_id) WHERE place_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS trip_expenses_trip_idx ON public.trip_expenses(trip_id);

CREATE TABLE IF NOT EXISTS public.trip_settlements (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id    UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  from_user  UUID NOT NULL,   -- quien paga la deuda
  to_user    UUID NOT NULL,   -- quien la recibe
  amount     NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  created_by UUID NOT NULL DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (from_user <> to_user)
);
CREATE INDEX IF NOT EXISTS trip_settlements_trip_idx ON public.trip_settlements(trip_id);

ALTER TABLE public.trip_expenses    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_settlements ENABLE ROW LEVEL SECURITY;

-- Lectura: cualquier miembro del viaje. Escritura: owner o editor+.
DROP POLICY IF EXISTS te_select ON public.trip_expenses;
DROP POLICY IF EXISTS te_insert ON public.trip_expenses;
DROP POLICY IF EXISTS te_update ON public.trip_expenses;
DROP POLICY IF EXISTS te_delete ON public.trip_expenses;
CREATE POLICY te_select ON public.trip_expenses FOR SELECT TO authenticated
  USING (is_trip_owner(trip_id) OR is_trip_collaborator(trip_id));
CREATE POLICY te_insert ON public.trip_expenses FOR INSERT TO authenticated
  WITH CHECK (is_trip_owner(trip_id) OR is_trip_editor(trip_id));
CREATE POLICY te_update ON public.trip_expenses FOR UPDATE TO authenticated
  USING (is_trip_owner(trip_id) OR is_trip_editor(trip_id));
CREATE POLICY te_delete ON public.trip_expenses FOR DELETE TO authenticated
  USING (is_trip_owner(trip_id) OR is_trip_editor(trip_id));

DROP POLICY IF EXISTS ts_select ON public.trip_settlements;
DROP POLICY IF EXISTS ts_insert ON public.trip_settlements;
DROP POLICY IF EXISTS ts_delete ON public.trip_settlements;
CREATE POLICY ts_select ON public.trip_settlements FOR SELECT TO authenticated
  USING (is_trip_owner(trip_id) OR is_trip_collaborator(trip_id));
CREATE POLICY ts_insert ON public.trip_settlements FOR INSERT TO authenticated
  WITH CHECK (is_trip_owner(trip_id) OR is_trip_editor(trip_id));
CREATE POLICY ts_delete ON public.trip_settlements FOR DELETE TO authenticated
  USING (is_trip_owner(trip_id) OR is_trip_editor(trip_id));
