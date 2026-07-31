-- 033: reparto de gasto para hospedaje, transporte y reservas
-- Aplicada a mano en Supabase (SQL Editor), mismo patrón que 030/031/032; este
-- archivo es el registro en el repo.
--
-- Motivo: `places` ya soporta gasto compartido (is_shared + split_count,
-- editado desde ExpenseSheet) pero accommodations/flights/trip_bookings no —
-- un hotel o un vuelo pagado entre varios se contaba entero como gasto
-- "personal" en el presupuesto. Mismas columnas y mismo significado: is_shared
-- marca que el coste se reparte entre split_count personas (por defecto 1 =
-- sin repartir).

alter table accommodations add column is_shared   boolean not null default false;
alter table accommodations add column split_count int     not null default 1;

alter table flights        add column is_shared   boolean not null default false;
alter table flights        add column split_count int     not null default 1;

alter table trip_bookings  add column is_shared   boolean not null default false;
alter table trip_bookings  add column split_count int     not null default 1;
