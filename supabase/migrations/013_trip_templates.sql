-- Trip templates: agencies publish routes, users clone them
ALTER TABLE trips
  ADD COLUMN is_template        BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN template_description TEXT;

CREATE INDEX ON trips(is_template, is_public) WHERE is_template = TRUE AND is_public = TRUE;
