# Tabi — Roadmap de mejoras (vs Wanderlog)

> Generado del análisis completo del código el 2026-07-11.
> Objetivo: ser "un Wanderlog mejor" — cerrar los huecos de paridad y explotar
> los diferenciadores que Wanderlog no tiene, sin añadir coste recurrente de APIs.

## Dónde estamos

Paridad o ventaja ya conseguida: itinerario drag & drop con optimizar ruta +
deshacer, mapa con pins por día y transit paso a paso, colaboradores en tiempo
real (roles + QR), hoteles/vuelos con parseo de emails por IA, wishlist,
plantillas públicas con auto-publicación, share links, asistente IA que genera
el viaje entero. Diferenciadores que Wanderlog NO tiene: diario de viaje,
photo spots comunitarios, gamificación con unlock de Pro, guía "antes de ir"
con docs de entrada (ESTA/Visit Japan Web).

---

## 🔴 P0 — Paridad con Wanderlog

| # | Mejora | Esfuerzo | Coste API | Estado |
|---|--------|----------|-----------|--------|
| 1 | **Clima por día** en el itinerario (Open-Meteo, sin key). Pronóstico real ≤16 días + clima típico histórico (≈, media 3 años) más allá | 1-2 d | Gratis | ✅ Hecho |
| 2 | **Export PDF + .ics + "abrir día en Google Maps"**: vista imprimible `/trips/[id]/print`, calendario .ics (días, vuelos, check-ins) y deep link por día | 2-3 d | Gratis | ✅ Hecho |
| 3 | **Conversión de divisas** (frankfurter.dev — BCE, sin key): selector de moneda en ExpenseSheet, conversión al guardar, moneda auto-detectada del ticket | 1 d | Gratis | ✅ Hecho |
| 4 | **Ledger de gastos con saldos** — "Saldos del grupo" en Presupuesto: gastos con quién pagó/entre quiénes, netos, deudas simplificadas y liquidar. Migración 023. v1.1 pendiente: pagador en gastos de lugar | 3-4 d | Gratis | ✅ Hecho |
| 5 | **Checklist de equipaje** en "Antes de viajar": generación por IA según destino/temporada/duración, grupos, progreso, añadir a mano. Migración 024 | 2-3 d | IA ya pagada | ✅ Hecho |
| 6 | **Adjuntar archivos a reservas** — billetes/PDFs en vuelos y hospedaje, bucket privado `trip-docs` con RLS por viaje + URLs firmadas. Migración 025. (Gate Pro pendiente de Stripe) | 2 d | Storage Supabase | ✅ Hecho |
| 7 | **Reservas genéricas** — sección "Reservas" propia (tour, entrada con hora, restaurante, otra) + coche de alquiler bajo Transporte; con lugar, confirmación, coste y adjuntos. Migración 026 | 2 d | Gratis | ✅ Hecho |

Notas de implementación:
- **#2**: print stylesheet + `window.print()` para PDF; `.ics` es texto plano
  (lugares con hora → VEVENT); enlace `google.com/maps/dir/` con las paradas del día.
- **#4**: tabla `expenses` (payer_id, participants, amount, currency) + vista de
  saldos. Los campos actuales `cost`/`is_shared`/`split_count` en places se
  migran o conviven.

## 🟠 P1 — Diferenciadores (superar a Wanderlog)

| # | Mejora | Esfuerzo | Notas |
|---|--------|----------|-------|
| 8 | **Detección de conflictos de horario** — chip "Suele cerrar este día" en el lugar + contador en la cabecera del día. Horarios en caché compartida `place_hours` (30d, migración 027). Pendiente: días sobrecargados | 2-3 d | ✅ Hecho (1 consulta por sitio, global) |
| 9 | **Modo "Hoy"** — sección visible solo con viaje en curso (y abre por defecto): siguiente parada con distancia GPS estimada + "Cómo llegar" (deep link), clima de hoy, transporte/hotel del día, visitados con progreso. Sin coste de APIs. Pendiente: XP por visita | 4-5 d | ✅ Hecho |
| 10 | **Votaciones y comentarios** — 👍/👎 por lugar en la wishlist (orden por votos netos, optimista) + hilo corto de comentarios en bottom sheet. Viewers también votan. Migración 028 | 3 d | ✅ Hecho |
| 11 | **Recap compartible** — `/recap/[token]` público (mismo token que share): hero, stats (días/lugares/km), croquis SVG de la ruta por días (sin mapa de pago), día a día, mosaico de fotos, CTA a Tabi + OG metadata. Enlace en Compartir | 3-4 d | ✅ Hecho — P1 COMPLETO |

## 🟡 P2 — Crecimiento e infraestructura

| # | Mejora | Esfuerzo | Notas |
|---|--------|----------|-------|
| 12 | **i18n inglés** — v1 pragmática sin dependencias (cookie + Accept-Language, diccionarios `{es,en}` por componente, switcher ES/EN): landing, login, recap y chrome de plantillas. Interior de la app sigue en español hasta demanda real | 2-3 d | ✅ Hecho (superficies públicas) |
| 13 | **SEO en plantillas** — detalle indexable `/templates/[id]` (día a día en texto, OG metadata), contador real "copiada N veces" (RPC), likes con corazón, sitemap.xml + robots.txt. Migración 029 | 2-3 d | ✅ Hecho |
| 14 | **Analytics** — cliente propio sobre la API de PostHog (sin posthog-js, ~1KB, sendBeacon): pageviews + 12 eventos de features. No-op sin `NEXT_PUBLIC_POSTHOG_KEY`. Pendiente: Sentry (error tracking) | 0.5 d | ✅ Hecho (falta crear cuenta PostHog + env var) |
| 15 | **Web push** — APARCADO: requiere VAPID + librería `web-push` (npm local roto) + un emisor programado que no existe; la APK ya cubre notificaciones locales nativas. Retomar cuando haya usuarios que vivan en el navegador | 2 d | ⏸️ Aparcado con criterio |
| 16 | **Rendimiento del mapa** — rutas por día ESCALONADAS: día 1 al instante, resto cada 1,2s, salto de prioridad al seleccionar un lugar; línea recta como placeholder y las rutas calculadas nunca se ocultan. El split del archivo queda como deuda menor | 1-2 d | ✅ Hecho |
| 17 | **Stripe checkout** | — | Solo cuando ~10+ early adopters pidan Pro (criterio ya fijado) |

## ❌ Aparcado (decisiones ya tomadas)

- Reescritura nativa (React Native) — esperar tracción real (~500+ usuarios).
- FASE 3 gamificación (leaderboards/streaks) — esperar 100+ usuarios activos.
- OAuth Gmail automático — revisión de Google tarda semanas; el pegado de email cubre el 80%.
- Mapas offline — inviable en web con Google Maps JS; para la fase nativa.
- Rutas de senderismo con routing real — necesita OSM/Wikiloc; v1 por IA cuando toque.

## Orden de ejecución sugerido

1 Clima → 2 Export PDF/.ics/GMaps → 3 Divisas → 4 Ledger gastos → 5 Checklist IA
→ 6 Conflictos de horario → 7 Votos+comentarios → 8 Analytics → 9 Modo Hoy → 10 Recap.

Con los P0 completos Tabi es objetivamente superior a Wanderlog en features, en
español, y con diferenciadores propios — sin sumar coste recurrente de APIs.
