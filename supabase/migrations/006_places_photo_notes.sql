-- Add photo_url for Google Places photo storage
ALTER TABLE places ADD COLUMN IF NOT EXISTS photo_url TEXT;
