-- Transport type for the (renamed) "Transporte" section: flight | train | bus.
-- Idempotent + additive so it's safe to run on a schema that may already be ahead
-- of the CLI migration history.
alter table flights
  add column if not exists transport_type text not null default 'flight';
