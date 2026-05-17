-- Note about the segment leading TO each place (transport tip, instructions, etc.)
ALTER TABLE places
  ADD COLUMN IF NOT EXISTS segment_note TEXT;
