---
title: PRD — Requisitos de Producto
type: prd
status: vivo
created: 2026-08-03
tags: [tabi, prd, requisitos]
---

# PRD

> [!note] Naturaleza de este PRD
> Tabi ya está construido y en producción: esto es el **inventario contractual** de lo
> que hace (y de lo que decidimos que NO haga aún), no una lista de deseos.

## Objetivos y métricas

| Objetivo | Métrica |
|---|---|
| Planificación realista end-to-end | El viaje Japón nov-2026 se planifica y ejecuta 100% en Tabi |
| Velocidad percibida (vs Wanderlog) | Arranque APK < 3s con splash animado; interacciones < 150ms |
| Conversión futura | 10-20 early adopters pidiendo Pro → activar Stripe |

## Requisitos funcionales (estado real)

### Viajes e itinerario ✅
- Viajes con destinos múltiples, fechas, portada (Unsplash), moneda y presupuesto.
- Días con paradas ordenables (drag con long-press en móvil), 11 categorías, fotos,
  notas por parada y notas de tramo.
- Creación asistida por IA (Claude) con wishlist respetada; sugerencias por día.
- "+ agregar aquí" con atajo **"Ir al hotel"** (hotel de la noche).
- Optimizar ruta por cercanía con Deshacer — desde el itinerario **y** desde el sheet del mapa.

### Tiempos ✅ (diferencial — detalle en [[Motor-de-Tiempos]])
- Dos tiempos por parada: llegada estimada `~HH:MM` + estancia editable (presets).
- Estancias imputadas por IA con caché global compartida; defaults por categoría.
- Inicio y fin del día configurables por viaje y por día.
- Tiempos de tramo reales (Google) por modo + aproximación instantánea por velocidad.
- Avisos: "No cabe hoy", "Cierra HH:MM · llegas tarde / vas justo", cerrado permanente.
- Sugeridor de saltos protegiendo ⭐, con acciones **A deseos / Otro día / Ignorar**.
- **Modo en vivo** (día de hoy): ancla en hora actual + GPS opcional ("~12 min desde tu posición").

### Mapa ✅
- Pines numerados por día, ruta del día enfatizada, sincronía itinerario↔mapa (día activo incluido).
- Búsqueda: overlay móvil (fix del congelado) / dropdown inline desktop (headless Places New).
- Ficha con pestañas **Acerca de / Fotos / Reseñas**, zoom, prev/next, foto auto-reparable.
- Photo spots compartidos (capa opcional), "Comer cerca", "Cómo llegar" (GPS o parada previa).

### Transporte y hospedaje ✅
- Sección Transporte: vuelo / tren / **shinkansen** / bus + coche de alquiler (reservas);
  parseo de email de confirmación por IA (freemium: pegar texto).
- Hospedaje multi-ciudad; día de transición correcto (checkout mañana / check-in tarde).
- Reservas genéricas (tours, entradas, restaurantes) con adjuntos.

### Gastos y presupuesto ✅
- Todo cuesta: paradas, hoteles, transportes y reservas — con **reparto ÷N** (pre-relleno
  con las personas del viaje) y edición desde la tarjeta ya guardada.
- Presupuesto **personal** (mi gasto) con toggle "Viaje entero"; desglose por categoría y día.
- Ledger separado estilo Splitwise (quién pagó qué) — no se mezcla con el plan.

### Colaboración ✅
- Invitación por enlace; roles **owner / admin / editor / viewer** con gating de UI completo
  y RLS en BD ([[Esquema-Backend]]).
- Lector: ver + wishlist + votos/comentarios. Diario multi-autor. Tiempo real (Supabase Realtime).

### Compartir y nativo ✅
- Enlace público de solo lectura (`/share/[token]`), recap, plantillas `/explore` (opt-in).
- APK Capacitor: splash animado → `/launch`, OAuth vía Custom Tabs, teclado `resize: body`,
  notificaciones locales, GPS nativo.

## Requisitos no funcionales

- **Coste de APIs acotado**: cuotas por usuario + caches compartidas ([[TRD]] §Costes).
- **Resiliencia**: features con tabla nueva degradan con aviso de migración; backfills de
  auto-reparación (coords, fotos, estancias) con guard de 2h.
- **Accesibilidad/motion**: `prefers-reduced-motion` colapsa animaciones; focus visible.
- **Sin dependencias nuevas** cuando sea evitable (el npm local del equipo está roto —
  ver [[Riesgos]]).

## Alcance por fases

| Fase | Contenido | Estado |
|---|---|---|
| MVP + P0 Wanderlog | Todo lo de arriba | ✅ hecho |
| Sprints jul-ago 2026 | Rondas W→K (ver [[Plan-de-Implementacion]]) | ✅ hecho |
| Monetización | `/pricing` estática ya; Stripe + enforcement duro | ⏳ con demanda |
| Gamificación F1-F2 | Badges/niveles/XP; photo spots ampliados | ⏳ post-rodaje |
| B2B Agencia | Plantillas de agencia con branding | ⏳ v2 |
| Fuera de alcance v1 | Turn-by-turn con voz, OAuth Gmail, senderismo real, English-first | — |
