-- 041: estaciones con nombre completo en flights (hotfix Ronda S).
-- Aplicada a mano en Supabase (SQL Editor); este archivo es el registro.
--
-- Causa real del "No se pudo guardar" al añadir un tren: departure_airport y
-- arrival_airport eran VARCHAR(10) (migración 011, pensadas para códigos IATA
-- como "MAD"), pero desde que Transporte admite tren/shinkansen/bus/ferry el
-- campo se etiqueta "Estación / Aeropuerto" y recibe nombres como
-- "Hakone-Yumoto" (13 caracteres) → Postgres: "value too long for type
-- character varying(10)". Se ensanchan (ALTER TYPE a mayor longitud es seguro
-- con datos existentes). flight_number también, para "Hikari 507" o "Nozomi
-- 21" con holgura.

ALTER TABLE flights ALTER COLUMN departure_airport TYPE VARCHAR(120);
ALTER TABLE flights ALTER COLUMN arrival_airport   TYPE VARCHAR(120);
ALTER TABLE flights ALTER COLUMN flight_number     TYPE VARCHAR(40);
