-- Trip-prep features + invite-by-token fix.
--
-- 1. QR / link invites returned "Enlace no válido" because the RLS SELECT policy
--    on trip_collaborators only lets the owner / accepted collaborators read a
--    row. A fresh invitee (often logged out, or a different account) could never
--    read the invite by its token, and could never accept it (the UPDATE policy
--    needs user_id = auth.uid(), which isn't set yet). Possession of the
--    unguessable token IS the authorization, so we expose two SECURITY DEFINER
--    functions that bypass RLS for the token lookup + acceptance.
-- 2. users.demo_seeded_at — so the demo trip is seeded at most once and never
--    re-created after the user deletes it or already has trips of their own.
-- 3. trip_entry_docs — stores the entry registration per trip (Visit Japan Web
--    QR, ESTA reference, etc.) so it's saved and handy on the arrival day.

-- ─── 1. Invite by token ────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION get_invite_by_token(p_token TEXT)
RETURNS TABLE (
  trip_id    UUID,
  trip_title TEXT,
  role       TEXT,
  status     TEXT,
  expires    TIMESTAMPTZ
)
LANGUAGE sql SECURITY DEFINER SET search_path = public
AS $$
  SELECT tc.trip_id,
         t.title::text,
         tc.role::text,
         tc.status::text,
         tc.invite_expires
  FROM trip_collaborators tc
  JOIN trips t ON t.id = tc.trip_id
  WHERE tc.invite_token = p_token
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION accept_invite_by_token(p_token TEXT)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_invite trip_collaborators;
  v_uid    UUID := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  SELECT * INTO v_invite FROM trip_collaborators WHERE invite_token = p_token;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invite not found';
  END IF;

  -- Already claimed by this user (idempotent re-accept)
  IF v_invite.status = 'accepted' AND v_invite.user_id = v_uid THEN
    RETURN v_invite.trip_id;
  END IF;

  IF v_invite.invite_expires < now() THEN
    RAISE EXCEPTION 'invite expired';
  END IF;

  UPDATE trip_collaborators
    SET user_id = v_uid, status = 'accepted', accepted_at = now()
    WHERE id = v_invite.id;

  RETURN v_invite.trip_id;
END;
$$;

GRANT EXECUTE ON FUNCTION get_invite_by_token(TEXT)    TO anon, authenticated;
GRANT EXECUTE ON FUNCTION accept_invite_by_token(TEXT) TO authenticated;

-- ─── 2. Demo seeding flag ──────────────────────────────────────────────────────

ALTER TABLE users ADD COLUMN IF NOT EXISTS demo_seeded_at TIMESTAMPTZ;

-- ─── 3. Entry documents (Visit Japan Web / ESTA / …) ───────────────────────────

CREATE TABLE IF NOT EXISTS trip_entry_docs (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id    UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  system     VARCHAR(40) NOT NULL,
  status     VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done')),
  qr_image   TEXT,
  reference  TEXT,
  notes      TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (trip_id, system)
);

CREATE INDEX IF NOT EXISTS trip_entry_docs_trip_id_idx ON trip_entry_docs(trip_id);

ALTER TABLE trip_entry_docs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "entry_docs_select" ON trip_entry_docs FOR SELECT
  USING (is_trip_owner(trip_id) OR is_trip_collaborator(trip_id) OR is_trip_public(trip_id));

CREATE POLICY "entry_docs_insert" ON trip_entry_docs FOR INSERT
  WITH CHECK (is_trip_owner(trip_id) OR is_trip_editor(trip_id));

CREATE POLICY "entry_docs_update" ON trip_entry_docs FOR UPDATE
  USING (is_trip_owner(trip_id) OR is_trip_editor(trip_id));

CREATE POLICY "entry_docs_delete" ON trip_entry_docs FOR DELETE
  USING (is_trip_owner(trip_id) OR is_trip_editor(trip_id));

CREATE TRIGGER trip_entry_docs_updated_at
  BEFORE UPDATE ON trip_entry_docs
  FOR EACH ROW EXECUTE FUNCTION update_diary_updated_at();
