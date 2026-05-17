CREATE TABLE diary_entries (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id    UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  day_id     UUID REFERENCES trip_days(id) ON DELETE SET NULL,
  place_id   UUID REFERENCES places(id) ON DELETE SET NULL,
  author_id  UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content    TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX ON diary_entries(trip_id);
CREATE INDEX ON diary_entries(trip_id, day_id);
CREATE INDEX ON diary_entries(place_id);

ALTER TABLE diary_entries ENABLE ROW LEVEL SECURITY;

-- All trip members can read entries
CREATE POLICY "diary_select" ON diary_entries FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM trips WHERE id = diary_entries.trip_id AND owner_id = auth.uid())
    OR EXISTS (SELECT 1 FROM trips WHERE id = diary_entries.trip_id AND is_public = TRUE)
    OR EXISTS (
      SELECT 1 FROM trip_collaborators
      WHERE trip_id = diary_entries.trip_id
        AND user_id = auth.uid()
        AND status = 'accepted'
    )
  );

-- Trip members can insert their own entries
CREATE POLICY "diary_insert" ON diary_entries FOR INSERT
  WITH CHECK (
    author_id = auth.uid()
    AND (
      EXISTS (SELECT 1 FROM trips WHERE id = diary_entries.trip_id AND owner_id = auth.uid())
      OR EXISTS (
        SELECT 1 FROM trip_collaborators
        WHERE trip_id = diary_entries.trip_id
          AND user_id = auth.uid()
          AND status = 'accepted'
          AND role IN ('editor', 'admin')
      )
    )
  );

-- Authors can only edit their own entries
CREATE POLICY "diary_update" ON diary_entries FOR UPDATE
  USING (
    author_id = auth.uid()
    AND (
      EXISTS (SELECT 1 FROM trips WHERE id = diary_entries.trip_id AND owner_id = auth.uid())
      OR EXISTS (
        SELECT 1 FROM trip_collaborators
        WHERE trip_id = diary_entries.trip_id
          AND user_id = auth.uid()
          AND status = 'accepted'
          AND role IN ('editor', 'admin')
      )
    )
  );

-- Authors can delete their own entries
CREATE POLICY "diary_delete" ON diary_entries FOR DELETE
  USING (
    author_id = auth.uid()
    AND (
      EXISTS (SELECT 1 FROM trips WHERE id = diary_entries.trip_id AND owner_id = auth.uid())
      OR EXISTS (
        SELECT 1 FROM trip_collaborators
        WHERE trip_id = diary_entries.trip_id
          AND user_id = auth.uid()
          AND status = 'accepted'
          AND role IN ('editor', 'admin')
      )
    )
  );

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION update_diary_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER diary_entries_updated_at
  BEFORE UPDATE ON diary_entries
  FOR EACH ROW EXECUTE FUNCTION update_diary_updated_at();
