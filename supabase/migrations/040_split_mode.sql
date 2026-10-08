-- 040: modo de reparto "Por persona" (cada viajero paga el mismo importe) —
-- Ronda S2. Aplicada a mano en Supabase (SQL Editor), mismo patrón que
-- 030/036/039; este archivo es el registro en el repo. El código escribe
-- split_mode en el MISMO update/insert que cost/is_shared (sin try/catch,
-- a diferencia de expense_split_members en la 039) porque esta migración se
-- aplica ANTES del deploy, como 036 con paid_by.
--
-- Tres modos, iguales en las 4 tablas con coste:
--   'personal'   — is_shared=false. Lo paga una persona (paid_by). (ya existía)
--   'group'      — is_shared=true. Un total que se divide ÷N. (ya existía)
--   'per_person' — is_shared=true. Cada participante SUMA el coste entero
--                  (un billete de avión es un precio POR CABEZA, no un total
--                  a repartir — bug real: vuelos de 910€ guardados como
--                  gasto personal del dueño, el resto del grupo veía 0€).
--
-- NULL = legacy, sin backfill: se deriva de is_shared en el código
-- (splitModeOf, lib/trips/budget.ts) — false→'personal', true→'group'. El
-- modo 'per_person' simplemente no existía antes de esta migración, así que
-- ningún gasto antiguo necesita convertirse a él.

ALTER TABLE places         ADD COLUMN split_mode TEXT CHECK (split_mode IN ('personal', 'group', 'per_person'));
ALTER TABLE accommodations ADD COLUMN split_mode TEXT CHECK (split_mode IN ('personal', 'group', 'per_person'));
ALTER TABLE flights        ADD COLUMN split_mode TEXT CHECK (split_mode IN ('personal', 'group', 'per_person'));
ALTER TABLE trip_bookings  ADD COLUMN split_mode TEXT CHECK (split_mode IN ('personal', 'group', 'per_person'));

-- Backfill (hotfix Ronda S): los transportes YA guardados sin reparto
-- (is_shared=false, split_mode NULL) pasan a 'per_person' — un billete es
-- un precio por cabeza y así lo esperaba el fundador ("los vuelos tienen que
-- sumarse a cada uno igual"). Los demás tipos de gasto no se tocan.
UPDATE flights SET split_mode = 'per_person' WHERE split_mode IS NULL AND is_shared = false;
