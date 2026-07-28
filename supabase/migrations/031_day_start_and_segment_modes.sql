-- 031: inicio del día configurable + modo de trayecto persistente
-- Se aplica a mano en Supabase (SQL Editor), mismo patrón que 030; este
-- archivo es el registro en el repo. Soporta: hora de inicio del día por
-- viaje con override por día (simétrico a day_end_min de la 030, usado como
-- defaultStartMin en el cronograma en vez del 09:00 hardcodeado) y el modo
-- de trayecto (a pie / tren / bus / coche / bici) elegido para el tramo que
-- sale de una parada, para que sobreviva a recargas y se comparta con
-- colaboradores en vez de vivir solo en estado de cliente.

alter table trips     add column day_start_min int not null default 540; -- 09:00 (min desde medianoche)
alter table trip_days add column day_start_min int;                       -- override por día, nullable
alter table places    add column next_mode text;                          -- modo del tramo que sale de esta parada; NULL = a pie (por defecto)
