---
title: Esquema de Backend
type: trd
status: vivo
created: 2026-08-03
tags: [tabi, supabase, schema, rls]
---

# Esquema de Backend (Supabase)

> [!note] Estado
> Migraciones **001–040** aplicadas en producción (las recientes se aplican a mano en
> el SQL Editor y se registran en `supabase/migrations/`).

## Modelo de datos (núcleo)

```mermaid
erDiagram
  trips ||--o{ trip_days : tiene
  trips ||--o{ trip_destinations : tiene
  trips ||--o{ places : tiene
  trip_days ||--o{ places : ordena
  trips ||--o{ accommodations : hospeda
  trips ||--o{ flights : transporta
  trips ||--o{ trip_bookings : reserva
  trips ||--o{ trip_collaborators : comparte
  trips ||--o{ diary_entries : narra
  trips ||--o{ trip_checklist_items : prepara
  places ||--o{ place_votes : recibe
  places ||--o{ place_comments : recibe

  trips { uuid id PK; uuid owner_id; text title; date start_date; date end_date; numeric budget; text currency; int day_end_min; int day_start_min; bool is_public }
  trip_days { uuid id PK; int day_number; date date; text title; int day_end_min; int day_start_min }
  places { uuid id PK; uuid trip_day_id FK "NULL = wishlist"; text title; text category; float8 sort_order; float lat; float lng; text google_place_id; time start_time; int duration_min; text duration_source; text next_mode; bool starred; numeric cost; bool is_shared; int split_count; text notes; text segment_note; text photo_url }
  accommodations { uuid id PK; text name; date check_in_date; date check_out_date; time check_in_time; time check_out_time; numeric cost; bool is_shared; int split_count }
  flights { uuid id PK; text transport_type "flight|train|shinkansen|bus"; date departure_date; numeric cost; bool is_shared; int split_count }
  trip_bookings { uuid id PK; text kind "car|tour|ticket|restaurant|other"; numeric cost; bool is_shared; int split_count }
  trip_collaborators { uuid id PK; uuid user_id; text role "viewer|editor|admin"; text status "pending|accepted"; text token }
```

**Tablas de soporte:** `subscriptions` + `user_quota` (freemium), `trip_expenses`/`trip_settlements`
(ledger Splitwise), `trip_attachments` (Storage), `photo_spots`, `place_votes`/`place_comments`
(social 028), y las **caches globales**: `route_cache`, `place_hours`, `place_dwell`.

## Convenciones de dominio

- **Wishlist** = `places.trip_day_id IS NULL` (D8).
- **Orden** = `sort_order FLOAT8` (fractional indexing con dnd-kit).
- **Modo del tramo saliente** = `places.next_mode` de la parada origen (D11).
- **Estancia** = `duration_min` + `duration_source` (`manual`/`ai`/NULL=default categoría) (D12).
- Añadir columnas → **actualizar también** `lib/supabase/types.ts` y los selects
  explícitos (wishlist, clonar/exportar) — fuente clásica de gaps.

## Modelo RLS de roles

Funciones (`003_fix_rls_recursion.sql`): `is_trip_owner`, `is_trip_admin`,
`is_trip_editor` (editor+admin), `is_trip_collaborator` (cualquier aceptado), `is_trip_public`.

| Operación | Quién |
|---|---|
| SELECT del viaje y todo su contenido | owner + colaborador aceptado (+ público si `is_public` en share) |
| INSERT/UPDATE/DELETE del plan (places, days, stays, flights, bookings, notas, checklist, diario…) | owner + editor |
| **Excepción wishlist** (034) | INSERT en `places` con `trip_day_id IS NULL` → cualquier colaborador aceptado |
| Participantes del reparto (039) | SELECT cualquier miembro; INSERT/DELETE owner + editor |
| Votos y comentarios (028) | cualquier colaborador aceptado (opinar ≠ editar) |
| Invitar / expulsar colaboradores | owner + admin (ni editores) |

> [!warning] Trampa conocida de PostgREST
> Un UPDATE/DELETE filtrado por RLS responde **éxito con 0 filas** (sin error). La UI
> optimista debe asumirlo: de ahí el gating de interfaz por rol (Ronda I) además del RLS.

## Historial de migraciones (hitos)

| Nº | Qué añadió |
|---|---|
| 001–013 | Núcleo: trips/days/places, colaboradores, RLS base |
| 007/008 | Gastos con split en places; 11 categorías |
| 019 | `transport_type` en flights (text sin CHECK → Shinkansen entró gratis) |
| 023 | Ledger (expenses/settlements) |
| 025/026 | Adjuntos + reservas genéricas |
| 027/028 | `place_hours` + social (votos/comentarios) |
| 030 | `day_end_min` (viaje/día) + `starred` |
| 031 | `day_start_min` + `next_mode` |
| 032 | `duration_source` + **`place_dwell`** (caché global de estancias) |
| 033 | `is_shared`/`split_count` en stays/flights/bookings |
| 034 | Excepción wishlist para viewers en `places_insert` |
| 035 | `users_select_shared`: perfil legible entre miembros de un mismo viaje |
| 036 | `paid_by` en las 4 tablas con coste + `trip_member_budgets` (presupuesto por persona) |
| 037 | `place_review_summaries` (caché IA compartida de reseñas) |
| 038 | `trip_attachments.trip_day_id` + `doc_type` (sección Documentos) |
| 039 | `places.added_by` + `expense_split_members` (participantes del reparto) |
| 040 | `split_mode` ('personal'\|'group'\|'per_person') en places/accommodations/flights/trip_bookings |
