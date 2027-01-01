-- 064: álbum de comidas (dish_log): qué platos del catálogo ha probado cada
-- persona y qué nota les puso. Uno por usuario, no por viaje.
-- Registro en el repo; se aplica a mano en Supabase (SQL Editor). Idempotente.
-- La app DEGRADA sin esta migración: el álbum se queda guardado en el móvil.
--
-- Quitar un plato del álbum no borra la fila: se marca `deleted`, para que el
-- borrado llegue a los demás móviles de la misma cuenta. `updated_at` lo pone
-- la app (momento del cambio en el móvil) y decide qué versión gana.
-- `dish_id` es el id de catalog_dishes, sin clave ajena: un plato retirado del
-- catálogo no debe hacer fallar la subida del resto.

create table if not exists public.dish_log (
  user_id    uuid not null references auth.users(id) on delete cascade,
  dish_id    uuid not null,
  rating     smallint check (rating between 1 and 5),
  tasted_at  date not null,
  updated_at timestamptz not null default now(),
  deleted    boolean not null default false,
  primary key (user_id, dish_id)
);

alter table public.dish_log enable row level security;

drop policy if exists dish_log_select on public.dish_log;
create policy dish_log_select on public.dish_log for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists dish_log_insert on public.dish_log;
create policy dish_log_insert on public.dish_log for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists dish_log_update on public.dish_log;
create policy dish_log_update on public.dish_log for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists dish_log_delete on public.dish_log;
create policy dish_log_delete on public.dish_log for delete to authenticated
  using (auth.uid() = user_id);
