-- 037: caché compartida de resúmenes IA de reseñas ("Aspectos destacados")
-- Se aplica a mano en Supabase (SQL Editor), mismo patrón que 030-032/027;
-- este archivo es el registro en el repo. El código DEGRADA sin esta tabla
-- (la pestaña Reseñas simplemente no pinta el bloque) porque se aplicará
-- después de mergear el commit.
--
-- Motivo: resumir las reseñas de Google con Haiku cuesta lo mismo lo mire
-- quien lo mire — un lugar con reseñas no cambia de un viaje a otro. Misma
-- filosofía que place_dwell (032) y place_hours (027): el primer viaje que
-- pasa por un lugar paga el resumen una vez, el resto lo reusa gratis.
-- TTL lógico de 90 días (regenerar si created_at es más viejo) — sin cron,
-- basta comparar created_at al leer.

create table if not exists public.place_review_summaries (
  google_place_id text primary key,
  summary         text not null,
  lang            text not null default 'es',
  model           text not null,
  created_at      timestamptz not null default now()
);

alter table public.place_review_summaries enable row level security;

-- Misma política que place_dwell/place_hours: caché pública de sitios
-- reales, sin restricción de propietario — cualquier usuario autenticado
-- lee y alimenta la caché compartida.
drop policy if exists prs_select on public.place_review_summaries;
drop policy if exists prs_insert on public.place_review_summaries;
drop policy if exists prs_update on public.place_review_summaries;
create policy prs_select on public.place_review_summaries for select to authenticated using (true);
create policy prs_insert on public.place_review_summaries for insert to authenticated with check (true);
create policy prs_update on public.place_review_summaries for update to authenticated using (true);
