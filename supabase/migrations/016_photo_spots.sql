-- Photo Spots: community-contributed "best place to take a photo here" pins.
-- Visible on the map for everyone. Authors keep ownership and can delete.
CREATE TABLE photo_spots (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lat               DECIMAL(9,6)  NOT NULL,
  lng               DECIMAL(9,6)  NOT NULL,
  /** Public URL of the photo in Supabase Storage. */
  photo_url         TEXT          NOT NULL,
  /** Storage path (bucket/name) so we can clean up on delete. */
  photo_path        TEXT          NOT NULL,
  caption           VARCHAR(280),
  /** "sunrise" | "morning" | "noon" | "afternoon" | "sunset" | "blue_hour" | "night" | null */
  best_time_of_day  VARCHAR(20),
  tags              TEXT[]        NOT NULL DEFAULT '{}',
  /** Soft visibility flag: hidden when reports cross a threshold. */
  is_hidden         BOOLEAN       NOT NULL DEFAULT FALSE,
  visit_count       INTEGER       NOT NULL DEFAULT 0,
  created_at        TIMESTAMPTZ   NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ   NOT NULL DEFAULT now()
);

CREATE INDEX ON photo_spots (lat, lng) WHERE is_hidden = FALSE;
CREATE INDEX ON photo_spots (author_id);
CREATE INDEX ON photo_spots (created_at DESC) WHERE is_hidden = FALSE;

ALTER TABLE photo_spots ENABLE ROW LEVEL SECURITY;

-- Anyone authenticated can read visible spots
CREATE POLICY "photo_spots_select_visible" ON photo_spots
  FOR SELECT USING (is_hidden = FALSE);

-- Only the author can insert/update/delete their own spots
CREATE POLICY "photo_spots_insert_self" ON photo_spots
  FOR INSERT WITH CHECK (auth.uid() = author_id);

CREATE POLICY "photo_spots_update_self" ON photo_spots
  FOR UPDATE USING (auth.uid() = author_id);

CREATE POLICY "photo_spots_delete_self" ON photo_spots
  FOR DELETE USING (auth.uid() = author_id);

-- Visits: who marked which photo spot as visited (also unlocks the
-- "Fotógrafo Pro" badge after 10 unique visits).
CREATE TABLE photo_spot_visits (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  spot_id     UUID NOT NULL REFERENCES photo_spots(id) ON DELETE CASCADE,
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  /** Optional photo the visitor uploaded to prove they were there. */
  proof_photo_url  TEXT,
  proof_photo_path TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (spot_id, user_id)
);

CREATE INDEX ON photo_spot_visits (user_id);

ALTER TABLE photo_spot_visits ENABLE ROW LEVEL SECURITY;

CREATE POLICY "photo_spot_visits_select_self" ON photo_spot_visits
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "photo_spot_visits_insert_self" ON photo_spot_visits
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "photo_spot_visits_delete_self" ON photo_spot_visits
  FOR DELETE USING (auth.uid() = user_id);

-- Keep visit_count cached on the parent for cheap reads
CREATE OR REPLACE FUNCTION public.photo_spots_bump_visit_count()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE photo_spots SET visit_count = visit_count + 1 WHERE id = NEW.spot_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE photo_spots SET visit_count = GREATEST(visit_count - 1, 0) WHERE id = OLD.spot_id;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER photo_spot_visits_count
  AFTER INSERT OR DELETE ON photo_spot_visits
  FOR EACH ROW EXECUTE FUNCTION public.photo_spots_bump_visit_count();

-- Reports: lightweight moderation queue, no separate moderator role yet
CREATE TABLE photo_spot_reports (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  spot_id     UUID NOT NULL REFERENCES photo_spots(id) ON DELETE CASCADE,
  reporter_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason      VARCHAR(50) NOT NULL,
  notes       TEXT,
  resolved_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (spot_id, reporter_id)
);

CREATE INDEX ON photo_spot_reports (spot_id) WHERE resolved_at IS NULL;

ALTER TABLE photo_spot_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "photo_spot_reports_insert_self" ON photo_spot_reports
  FOR INSERT WITH CHECK (auth.uid() = reporter_id);

CREATE POLICY "photo_spot_reports_select_self" ON photo_spot_reports
  FOR SELECT USING (auth.uid() = reporter_id);

-- Auto-hide when 3 unresolved reports stack up (admin can manually unhide)
CREATE OR REPLACE FUNCTION public.photo_spots_auto_hide()
RETURNS TRIGGER AS $$
DECLARE
  v_count INT;
BEGIN
  SELECT COUNT(*) INTO v_count
    FROM photo_spot_reports
    WHERE spot_id = NEW.spot_id AND resolved_at IS NULL;
  IF v_count >= 3 THEN
    UPDATE photo_spots SET is_hidden = TRUE WHERE id = NEW.spot_id;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER photo_spot_reports_auto_hide
  AFTER INSERT ON photo_spot_reports
  FOR EACH ROW EXECUTE FUNCTION public.photo_spots_auto_hide();

-- Spatial helper: list photo spots near a lat/lng within ~radius_km kilometers.
-- Uses a simple bounding-box prefilter (no PostGIS needed) — good enough for the MVP.
CREATE OR REPLACE FUNCTION public.photo_spots_nearby(
  p_lat        DECIMAL,
  p_lng        DECIMAL,
  p_radius_km  DECIMAL DEFAULT 5,
  p_limit      INT     DEFAULT 30
)
RETURNS TABLE (
  id UUID, lat DECIMAL, lng DECIMAL, photo_url TEXT, caption TEXT,
  best_time_of_day TEXT, tags TEXT[], visit_count INT, author_id UUID,
  distance_km DECIMAL
)
LANGUAGE plpgsql STABLE SECURITY DEFINER AS $$
DECLARE
  -- 1 degree latitude ~= 111 km; longitude adjusts by cos(lat)
  v_lat_delta DECIMAL := p_radius_km / 111.0;
  v_lng_delta DECIMAL := p_radius_km / (111.0 * cos(radians(p_lat)));
BEGIN
  RETURN QUERY
    SELECT
      s.id, s.lat, s.lng, s.photo_url, s.caption,
      s.best_time_of_day::TEXT, s.tags, s.visit_count, s.author_id,
      (
        111.0 * sqrt(
          power((s.lat - p_lat), 2) +
          power((s.lng - p_lng) * cos(radians(p_lat)), 2)
        )
      )::DECIMAL AS distance_km
    FROM photo_spots s
    WHERE s.is_hidden = FALSE
      AND s.lat BETWEEN (p_lat - v_lat_delta) AND (p_lat + v_lat_delta)
      AND s.lng BETWEEN (p_lng - v_lng_delta) AND (p_lng + v_lng_delta)
    ORDER BY distance_km ASC
    LIMIT p_limit;
END;
$$;

GRANT EXECUTE ON FUNCTION public.photo_spots_nearby(DECIMAL, DECIMAL, DECIMAL, INT) TO authenticated;

-- ─── Storage bucket: needs to be created via Supabase dashboard OR this script ───
-- Run in the SQL editor; the storage.create_bucket helper requires the storage extension.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'photo-spots',
  'photo-spots',
  TRUE,                                                          -- public read
  5 * 1024 * 1024,                                               -- 5 MB max per photo
  ARRAY['image/jpeg','image/png','image/webp','image/avif']
)
ON CONFLICT (id) DO NOTHING;

-- Storage RLS: anyone can read, only owner can write/delete their own folder
CREATE POLICY "photo_spots_storage_read" ON storage.objects FOR SELECT
  USING (bucket_id = 'photo-spots');

CREATE POLICY "photo_spots_storage_insert" ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'photo-spots'
    AND (auth.uid())::TEXT = (storage.foldername(name))[1]
  );

CREATE POLICY "photo_spots_storage_delete" ON storage.objects FOR DELETE
  USING (
    bucket_id = 'photo-spots'
    AND (auth.uid())::TEXT = (storage.foldername(name))[1]
  );
