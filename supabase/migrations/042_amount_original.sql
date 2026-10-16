-- Ronda S4 — importe original visible. Un coste tecleado en otra moneda
-- (p. ej. 3450 JPY en un viaje en EUR) se guarda convertido en `cost` (el
-- presupuesto suma una sola moneda) y aqui se conserva lo que escribio la
-- persona para mostrar "¥ 3.450 · € 21,50" en la tarjeta.
-- NULL = tecleado ya en la moneda del viaje (comportamiento de siempre).
--
-- Aditiva y opcional: la app escribe estas columnas en una UPDATE aparte y
-- best-effort, asi que sin esta migracion todo se guarda igual (sin el original).

ALTER TABLE public.places         ADD COLUMN IF NOT EXISTS amount_original   NUMERIC(12,2);
ALTER TABLE public.places         ADD COLUMN IF NOT EXISTS currency_original TEXT;

ALTER TABLE public.accommodations ADD COLUMN IF NOT EXISTS amount_original   NUMERIC(12,2);
ALTER TABLE public.accommodations ADD COLUMN IF NOT EXISTS currency_original TEXT;

ALTER TABLE public.flights        ADD COLUMN IF NOT EXISTS amount_original   NUMERIC(12,2);
ALTER TABLE public.flights        ADD COLUMN IF NOT EXISTS currency_original TEXT;

ALTER TABLE public.trip_bookings  ADD COLUMN IF NOT EXISTS amount_original   NUMERIC(12,2);
ALTER TABLE public.trip_bookings  ADD COLUMN IF NOT EXISTS currency_original TEXT;
