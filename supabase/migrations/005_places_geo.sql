-- Add coordinates and Google Place ID to places table
ALTER TABLE places ADD COLUMN lat DECIMAL(9,6);
ALTER TABLE places ADD COLUMN lng DECIMAL(9,6);
ALTER TABLE places ADD COLUMN google_place_id VARCHAR(300);
