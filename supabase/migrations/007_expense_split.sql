-- Split expense tracking per place
ALTER TABLE places
  ADD COLUMN IF NOT EXISTS is_shared   BOOLEAN  NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS split_count SMALLINT NOT NULL DEFAULT 1 CHECK (split_count >= 1);
