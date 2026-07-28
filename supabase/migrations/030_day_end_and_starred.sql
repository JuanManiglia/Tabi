-- 030: fin del día configurable + paradas prioritarias
-- Aplicada a mano en Supabase el 2026-07-28 (SQL Editor); este archivo es el
-- registro en el repo. Soporta: límite "fin del día" por viaje con override por
-- día (avisos de "no cabe hoy" y sugerencias de saltar paradas) y la estrella
-- de parada imprescindible (el sugeridor nunca propone saltar una starred).

alter table trips     add column day_end_min int not null default 1320; -- 22:00 (min desde medianoche)
alter table trip_days add column day_end_min int;                        -- override por día, nullable
alter table places    add column starred boolean not null default false; -- ⭐ imprescindible
