---
title: Motor de Tiempos (deep-dive)
type: trd
status: vivo
created: 2026-08-03
tags: [tabi, tiempos, schedule, gps]
---

# Motor de Tiempos

> [!tip] Por qué merece doc propio
> Es el diferencial de Tabi ([[Problema-y-Usuarios]]): convierte la lista bonita en un
> plan **que cabe o avisa**. Vive como lógica pura en `lib/trips/schedule.ts` +
> `daySuggestor.ts`, con suite vitest.

## Las tres capas

```mermaid
flowchart TD
  A[Estancia por parada\nmanual > IA cacheada > categoría] --> B[Cadena de llegadas\nestimateArrivals]
  T[Trayectos por tramo\nreal Google > aproximado por modo] --> B
  B --> C[Capa de avisos\nno-cabe · cierres · sugeridor de saltos]
```

### 1 · Estancia (dwell)
`effectiveDwellMin(place)` — punto único de resolución:
1. `duration_min` **manual** (editor con presets; se muestra firme).
2. Imputada por **IA** (Haiku) — automática al abrir viaje (backfill, guard 2h) y al
   añadir lugar; con caché global `place_dwell` por `google_place_id` (**un pago por
   lugar, para todos los usuarios**). Se muestra con "~".
3. Default por **categoría** (transporte 5, comida 75, atracción 45…) con heurística de
   aeropuerto (nombre ~ /airport|aeropuerto|空港/ → 45).

### 2 · Trayectos por tramo
- **Real**: Directions de Google según el modo del tramo (`next_mode`), calculado por
  las capas del mapa y compartido como fuente única; al cambiar de modo se **invalida**
  el real viejo.
- **Aproximado instantáneo** (`approxTravelMin`): haversine × rodeo ÷ velocidad + espera,
  por modo y tramos de distancia. Ejemplos calibrados:

| Modo | Velocidad (por distancia) | Espera | Rodeo |
|---|---|---|---|
| A pie | 4.5 km/h | 0 | 1.3 |
| Bici | 13 | 0 | 1.3 |
| Coche | 28 / 50 / 80 (urbano→autovía) | 2-5 | 1.3 |
| Bus | 14 / 30 | 6-8 | 1.3 |
| Tren/Metro | 30 / 45 / 75 | 8-10 | 1.3 |
| **Shinkansen** | **220** | 15 | **1.15** |

Assert permanente: Tokio→Hiroshima ≈ **229 min** (Nozomi real ~230). La mezcla es
siempre `{...aproximado, ...real}` — lo real pisa.

### 3 · Cadena y avisos
`estimateArrivals(places, durations, opts)`:
- **Ancla**: primera parada con hora fija; sin ninguna → `day_start` del día/viaje.
- Encadena: llegada = salida anterior + trayecto; salida = llegada + estancia.
- `overflowIds`: llegada > `day_end` → pill **"No cabe hoy"**.
- Contra `place_hours`: **"Cierra HH:MM · llegas tarde / vas justo"** y cerrado permanente.

**Modo en vivo** (solo el día de HOY): ancla = hora actual en la primera parada **sin
visitar** (visitadas se saltan; horas fijas pasadas se ignoran); tick por minuto; el
evento `tabi:visited-change` recalcula. Con **GPS activo** (`useLiveGps`, opt-in,
posición bucketeada ~110m): `firstLegTravelMin` suma el trayecto desde tu posición —
aproximado al instante, refinado con ruta real client-side de ese único tramo.

## Sugeridor de saltos (`daySuggestor.ts`)

Determinista (la IA solo redactará el porqué en v1.1):
- `closed`: llegas tras el cierre (no-⭐) → saltar.
- `rescue-starred`: una ⭐ llega tarde → greedy quitando no-⭐ **anteriores** (mayor
  estancia primero, recomputando la cadena) hasta margen de 15 min.
- `overflow`: no cabe en el día (las ⭐ intentan rescate primero).
- Dedup rescue > closed > overflow; una ⭐ **jamás** aparece en `skipIds`.
- Acciones por parada: **A deseos / Otro día ▾ / Ignorar** (nada se borra).

## Invariantes que protegen los tests

1. Manual siempre gana a IA y a categoría.
2. Real siempre pisa aproximado; cambiar modo invalida el real viejo.
3. Cache-hit de `place_dwell` no llama a la IA.
4. ⭐ intocable para el sugeridor; visitadas fuera de candidatas en vivo.
5. `firstLegTravelMin` se aplica una sola vez (a la parada ancla).
6. El mismo Record de duraciones alimenta conector, llegadas, resumen y sugeridor
   (fuente única — el bug "2h25 aquí, 35min allá" no puede volver).
