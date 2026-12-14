-- 048: grupo en vivo y modo guía (Tabi 2.0, decisión V15).
-- Registro en el repo; se aplica a mano en Supabase (SQL Editor), mismo patrón
-- que 044/047.
--
-- Una fila por viaje con quién hace de guía del grupo ahora mismo:
--
--   guide_user_id  NULL = nadie guía; con valor = ese miembro lleva al grupo.
--   guide_since    desde cuándo (para "Juan guía desde las 10:30").
--
-- Los demás móviles escuchan la fila por Realtime y, si siguen al guía, ven
-- avanzar el plan a su ritmo.
--
-- RLS: leer, cualquier miembro (dueño o colaborador aceptado); escribir, dueño
-- o editor, los mismos que pueden marcar una parada como visitada (034/044).
-- No hay DELETE: dejar de guiar es poner guide_user_id a NULL, y la fila se va
-- sola con el viaje (ON DELETE CASCADE).
--
-- Aditiva y opcional: la app degrada a "sin guía" si la tabla aún no existe.

create table if not exists public.trip_live (
  trip_id        uuid primary key references public.trips(id) on delete cascade,
  guide_user_id  uuid references public.users(id) on delete set null,
  guide_since    timestamptz,
  updated_at     timestamptz not null default now()
);

alter table public.trip_live enable row level security;

drop policy if exists trip_live_select on public.trip_live;
create policy trip_live_select on public.trip_live for select
  using (is_trip_owner(trip_id) or is_trip_collaborator(trip_id));

drop policy if exists trip_live_insert on public.trip_live;
create policy trip_live_insert on public.trip_live for insert
  with check (is_trip_owner(trip_id) or is_trip_editor(trip_id));

drop policy if exists trip_live_update on public.trip_live;
create policy trip_live_update on public.trip_live for update
  using (is_trip_owner(trip_id) or is_trip_editor(trip_id))
  with check (is_trip_owner(trip_id) or is_trip_editor(trip_id));

-- Realtime: añadir la tabla a la publicación solo si aún no está.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'trip_live'
  ) then
    alter publication supabase_realtime add table public.trip_live;
  end if;
end $$;
