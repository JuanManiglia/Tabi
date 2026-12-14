-- 049: avisos push del grupo en vivo (Tabi 2.0, decisión V15).
-- Registro en el repo; se aplica a mano en Supabase (SQL Editor). Idempotente.
-- El código DEGRADA sin esta migración: sin tablas, la app no registra el móvil
-- y /api/live-notify responde { sent: 0 }.
--
-- push_tokens: una fila por móvil (token de Expo). Si el token ya era de otra
-- cuenta (mismo móvil, otra sesión), pasa a quien lo registra ahora: los avisos
-- van a la cuenta que está dentro. Nadie escribe directo: solo las funciones.
--
-- trip_live_mutes: quien deja de seguir al guía no recibe sus avisos.
-- Cada usuario solo ve las suyas por RLS, así que /api/live-notify las lee con
-- el cliente de servicio.

create table if not exists public.push_tokens (
  token      text primary key,
  user_id    uuid not null references public.users(id) on delete cascade,
  platform   text not null default 'android',
  updated_at timestamptz not null default now()
);

create index if not exists push_tokens_user_idx on public.push_tokens (user_id);

alter table public.push_tokens enable row level security;

drop policy if exists push_tokens_select on public.push_tokens;
create policy push_tokens_select on public.push_tokens for select to authenticated
  using (user_id = auth.uid());

drop policy if exists push_tokens_delete on public.push_tokens;
create policy push_tokens_delete on public.push_tokens for delete to authenticated
  using (user_id = auth.uid());

-- Registra (o reasigna) el token al usuario que llama.
create or replace function public.register_push_token(p_token text, p_platform text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'sin sesión' using errcode = '42501';
  end if;
  if p_token is null or length(p_token) < 10 or length(p_token) > 300 then
    raise exception 'token no válido' using errcode = '22023';
  end if;

  insert into public.push_tokens (token, user_id, platform, updated_at)
  values (p_token, v_uid, coalesce(nullif(p_platform, ''), 'android'), now())
  on conflict (token)
  do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end;
$$;

-- Borra el token solo si es del usuario que llama.
create or replace function public.unregister_push_token(p_token text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'sin sesión' using errcode = '42501';
  end if;
  delete from public.push_tokens where token = p_token and user_id = auth.uid();
end;
$$;

revoke all on function public.register_push_token(text, text) from public, anon;
revoke all on function public.unregister_push_token(text) from public, anon;
grant execute on function public.register_push_token(text, text) to authenticated;
grant execute on function public.unregister_push_token(text) to authenticated;

create table if not exists public.trip_live_mutes (
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  primary key (trip_id, user_id)
);

alter table public.trip_live_mutes enable row level security;

drop policy if exists tlm_select on public.trip_live_mutes;
create policy tlm_select on public.trip_live_mutes for select to authenticated
  using (user_id = auth.uid() and (is_trip_owner(trip_id) or is_trip_collaborator(trip_id)));

drop policy if exists tlm_insert on public.trip_live_mutes;
create policy tlm_insert on public.trip_live_mutes for insert to authenticated
  with check (user_id = auth.uid() and (is_trip_owner(trip_id) or is_trip_collaborator(trip_id)));

drop policy if exists tlm_delete on public.trip_live_mutes;
create policy tlm_delete on public.trip_live_mutes for delete to authenticated
  using (user_id = auth.uid() and (is_trip_owner(trip_id) or is_trip_collaborator(trip_id)));

-- Cuota diaria de avisos (kind 'notify'): 047 restringe los tipos en la tabla y
-- en la función, así que se amplían aquí.
alter table public.api_usage drop constraint if exists api_usage_kind_check;
alter table public.api_usage add constraint api_usage_kind_check
  check (kind in ('card', 'guide', 'search', 'notify'));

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
  if p_kind not in ('card', 'guide', 'search', 'notify') then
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
