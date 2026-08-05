-- 035: perfiles visibles entre miembros de un mismo viaje.
--
-- Problema: "users_own" (001) solo permite leer TU propia fila de users, así
-- que todo nombre ajeno resolvía a NULL: los colaboradores salían como
-- "Usuario", el propietario no se podía mostrar al invitado, y los nombres en
-- gastos compartidos quedaban vacíos.
--
-- Solución: política SELECT adicional (las políticas se combinan con OR) que
-- permite leer el perfil de cualquier usuario con el que compartes al menos un
-- viaje (como dueño o colaborador aceptado, en cualquier combinación). Se usa
-- una función SECURITY DEFINER —mismo patrón que 003— para que la subconsulta
-- sobre trips/trip_collaborators no dispare recursión de RLS.

CREATE OR REPLACE FUNCTION shares_trip_with(target_user UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.trips t
    WHERE
      -- yo soy miembro del viaje…
      (
        t.owner_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM public.trip_collaborators c
          WHERE c.trip_id = t.id
            AND c.user_id = auth.uid()
            AND c.status  = 'accepted'
        )
      )
      -- …y el usuario objetivo también
      AND (
        t.owner_id = target_user
        OR EXISTS (
          SELECT 1 FROM public.trip_collaborators c2
          WHERE c2.trip_id = t.id
            AND c2.user_id = target_user
            AND c2.status  = 'accepted'
        )
      )
  );
$$;

DROP POLICY IF EXISTS "users_select_shared" ON users;
CREATE POLICY "users_select_shared" ON users FOR SELECT
  USING (shares_trip_with(id));
