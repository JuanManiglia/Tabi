-- Add nightlife, sport, wellness categories
-- PostgreSQL names the inline CHECK as <table>_<column>_check

ALTER TABLE places
  DROP CONSTRAINT IF EXISTS places_category_check;

ALTER TABLE places
  ADD CONSTRAINT places_category_check
    CHECK (category IN (
      'attraction','nature','food','hotel','transport',
      'event','shopping','nightlife','sport','wellness','custom'
    ));
