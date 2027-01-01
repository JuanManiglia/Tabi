-- Punto de guía: un lugar por el que pasa la ruta sin detenerse.
-- Es una fila normal de `places` con duration_min = 0 e is_via = true: entra en
-- los tramos del día, pero no cuenta como parada. Las filas existentes quedan
-- como paradas. Idempotente.
alter table places add column if not exists is_via boolean not null default false;

-- Que la API vea la columna sin esperar a recargar el esquema.
notify pgrst, 'reload schema';
