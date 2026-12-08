-- 047: límite diario por usuario para las rutas de la app nativa que cuestan dinero
-- Se aplica a mano en Supabase (SQL Editor); este archivo es el registro en el repo.
-- El código DEGRADA sin esta migración: si la función no existe, las rutas no limitan.
--
-- Motivo: /api/place-card, /api/place-guide-card y /api/place-search consultan
-- Google Places y Claude con la clave del servidor. Exigen sesión, pero sin un tope
-- un usuario registrado podría forzar consultas sin límite. La cuota de la web
-- (enforceQuota) depende de la sesión por cookies, que la app no usa.
--
-- Se cuenta solo lo que genera gasto (lugares nuevos, guías generadas, búsquedas),
-- no las lecturas de la caché compartida.

create table if not exists public.api_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day     date not null default current_date,
  kind    text not null check (kind in ('card', 'guide', 'search')),
  count   int  not null default 0,
  primary key (user_id, day, kind)
);

alter table public.api_usage enable row level security;

-- Cada usuario puede ver su propio consumo; nadie escribe directamente: solo la función.
drop policy if exists au_select on public.api_usage;
create policy au_select on public.api_usage for select to authenticated using (user_id = auth.uid());

-- Suma p_n al contador de hoy del usuario que llama si no supera p_limit.
-- Devuelve true si se permite (y lo anota) y false si se rechaza (no anota nada).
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
  if p_kind not in ('card', 'guide', 'search') then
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
