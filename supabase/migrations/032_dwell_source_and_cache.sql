-- 032: origen de la duración de visita + caché compartida de estancia por lugar
-- Se aplica a mano en Supabase (SQL Editor), mismo patrón que 030/031; este
-- archivo es el registro en el repo.
--
-- Motivo: la estancia efectiva (duration_min ?? default de categoría) ya
-- alimenta la cadena de horas del cronograma, pero no se mostraba ni se podía
-- editar — el usuario veía llegadas "mágicas" sin ver de dónde salían los
-- minutos. duration_source distingue si duration_min es una edición manual
-- del usuario ('manual'), una imputación de la IA ('ai') o simplemente no
-- existe todavía (NULL → se usa el default de categoría). place_dwell es la
-- caché compartida y duradera de estancias imputadas por IA: el primer viaje
-- que pasa por un lugar paga la consulta a Haiku una vez, el resto la reusa
-- gratis (misma filosofía que place_hours/route_cache).

alter table places add column duration_source text; -- 'manual' | 'ai' | NULL (default de categoría)

create table if not exists public.place_dwell (
  place_id   text primary key,        -- google_place_id
  minutes    int not null,
  fetched_at timestamptz not null default now()
);

alter table public.place_dwell enable row level security;

-- Misma política que place_hours (027): estancia de sitios públicos, sin
-- restricción de propietario — cualquier usuario autenticado lee y alimenta
-- la caché compartida.
drop policy if exists pd_select on public.place_dwell;
drop policy if exists pd_insert on public.place_dwell;
drop policy if exists pd_update on public.place_dwell;
create policy pd_select on public.place_dwell for select to authenticated using (true);
create policy pd_insert on public.place_dwell for insert to authenticated with check (true);
create policy pd_update on public.place_dwell for update to authenticated using (true);
