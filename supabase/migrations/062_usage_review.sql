-- 062: cuota diaria de repasos de itinerario con IA (kind 'review') para /api/draft-review.
-- Registro en el repo; se aplica a mano en Supabase (SQL Editor). Idempotente.
-- El código DEGRADA sin esta migración: allowUsage no bloquea si la función falla
-- (aunque sin ella bump_api_usage devuelve false para 'review' y el repaso no se hace).
-- Conserva los tipos anteriores: card, guide, search, notify y route.

alter table public.api_usage drop constraint if exists api_usage_kind_check;
alter table public.api_usage add constraint api_usage_kind_check
  check (kind in ('card', 'guide', 'search', 'notify', 'route', 'review'));

create or replace function public.bump_api_usage(p_kind text, p_n int, p_limit int)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid   uuid := auth.uid();
  v_count int;
begin
  if v_uid is null or p_n is null or p_n < 1 or p_n > 50 or p_limit is null then
    return false;
  end if;
  if p_kind not in ('card', 'guide', 'search', 'notify', 'route', 'review') then
    return false;
  end if;

  select count into v_count
    from public.api_usage
   where user_id = v_uid and day = current_date and kind = p_kind;

  if coalesce(v_count, 0) + p_n > p_limit then
    return false;
  end if;

  insert into public.api_usage (user_id, day, kind, count)
  values (v_uid, current_date, p_kind, p_n)
  on conflict (user_id, day, kind)
  do update set count = public.api_usage.count + excluded.count;

  return true;
end;
$$;

revoke all on function public.bump_api_usage(text, int, int) from public;
grant execute on function public.bump_api_usage(text, int, int) to authenticated;
