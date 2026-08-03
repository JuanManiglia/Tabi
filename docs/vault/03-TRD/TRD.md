---
title: TRD — Requisitos Técnicos
type: trd
status: vivo
created: 2026-08-03
tags: [tabi, trd, stack, costes]
---

# TRD

## Stack

| Capa | Elección | Nota |
|---|---|---|
| Frontend | Next.js 14 App Router + TypeScript + Tailwind | Server Actions como API; sin backend aparte |
| UI | framer-motion, dnd-kit, lucide, sonner | `Button` propio con loading=maleta |
| Datos/Auth | Supabase (Postgres + RLS + Realtime + Storage) | Google OAuth; RLS por roles ([[Esquema-Backend]]) |
| Mapas | Google Maps JS (@vis.gl/react-google-maps) + Places (New) + Directions (legacy) | Directions legacy por `transit_mode` (bus/rail) |
| IA | Claude Haiku (`claude-haiku-4-5`) vía SDK | Itinerarios, parseo de emails, estancias, packing |
| Nativo | Capacitor (Android APK, cascarón sobre URL de Vercel) | `/launch` como arranque; `Keyboard.resize: body` |
| Deploy | Vercel (push a main → prod) | Señal fiable: check-run "Vercel Production" |
| Analytics | PostHog vía cliente propio sin deps | Clave proyecto `phc_` |

## Decisiones técnicas clave (resumen — detalle en [[Decision-Log]])

- **Server Actions en vez de API REST propia** — menos superficie; errores relanzados
  legibles (D19).
- **Directions API legacy** para rutas por soporte de `transit_mode` (bus|rail);
  Places **New** para detalles/fotos/reseñas/autocomplete headless.
- **Estado compartido de fuente única** en `TripDetailView` + callbacks estables (D17).
- **Sin dependencias nuevas** cuando es evitable: PostHog, i18n y haptics se hicieron a
  mano (npm local roto — Vercel instala bien).
- **Lógica pura testeable en `lib/trips/`** (`schedule.ts`, `daySuggestor.ts`,
  `budget.ts`, `conflicts.ts`, `suggestions.ts`) con vitest (23 tests) + asserts ad-hoc
  por ronda.

## Modelo de costes de APIs

> [!warning] El coste variable es el producto
> Cada usuario dispara Google Maps (rutas, detalles, fotos, horarios) y Claude
> (itinerarios, estancias). Sin las capas de abajo, el freemium sería deficitario.

| Capa | Qué cachea | TTL / alcance |
|---|---|---|
| `route_cache` (Postgres) | Rutas no-transit calculadas | Permanente, **global entre usuarios** |
| Caché cliente (localStorage) | Rutas por tramo | 30 días estático / 10 min transit |
| `place_hours` (Postgres) | Horarios + businessStatus | 30 días, global |
| `place_dwell` (Postgres) | Estancias imputadas por IA | Sin caducidad, global |
| Memos en proceso | Todo lo anterior | 5 min – 7 días según tipo |
| `enforceQuota('maps'|'ai')` | Gasto por usuario/tier | Reset mensual |

Reglas: lo que pagó un usuario no se re-paga (D22); transit nunca se persiste durable
(los horarios cambian); respuestas "sin datos" también se cachean para no re-facturar.

## Preguntas abiertas

- **Stripe**: ¿checkout propio o Payment Links para el arranque? (decidir con demanda).
- **parseFlightEmail** no extrae el tipo de transporte (siempre 'flight') — gap menor.
- **TodaySection** calcula su distancia a pie aparte del [[Motor-de-Tiempos]] — unificar.
- **Directions legacy**: vigilar deprecación de Google; plan B = Routes API v2 (pierde
  `transit_mode` fino → habría que filtrar pasos).
- **iOS**: Capacitor está listo, falta Mac/cuenta de developer para empaquetar.
