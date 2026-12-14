-- 051: horario de visita puesto a mano en una parada (minutos desde medianoche).
-- Manda sobre el horario de Google y el de la guía: sirve para el pabellón
-- principal de un templo, la última entrada de un museo, etc.

alter table public.places
  add column if not exists visit_open_min smallint,
  add column if not exists visit_close_min smallint;

alter table public.places drop constraint if exists places_visit_hours_check;
alter table public.places add constraint places_visit_hours_check check (
  (visit_open_min is null and visit_close_min is null)
  or (visit_open_min between 0 and 1439 and visit_close_min between 1 and 1440 and visit_open_min < visit_close_min)
);
