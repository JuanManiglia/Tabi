---
title: Arquitectura
type: trd
status: vivo
created: 2026-08-03
tags: [tabi, arquitectura, diagramas]
---

# Arquitectura

## Vista de sistema

```mermaid
flowchart LR
  subgraph Cliente
    APK[APK Capacitor\nWebView → /launch] --> WEB[Next.js App\nVercel]
    PWA[Navegador / PWA] --> WEB
  end
  WEB -- Server Actions --> SB[(Supabase\nPostgres + RLS + Realtime + Storage)]
  WEB -- Maps JS / Places New --> GM[Google Maps Platform]
  ACT[Server Actions] -- Directions legacy\nPlaces New (fotos/horarios/reseñas) --> GM
  ACT -- Haiku --> AI[Anthropic API]
  ACT --> SB
  SB -. Realtime (UPDATE places) .-> WEB
  subgraph Caches compartidas en Postgres
    RC[(route_cache)]
    PH[(place_hours)]
    PD[(place_dwell)]
  end
  ACT --- RC & PH & PD
```

## Responsabilidades por componente

| Componente | Responsabilidad |
|---|---|
| `TripDetailView` | **Fuente única** de estado compartido: items, segmentModes/Durations, stays, flights, optimizador, rol (`canEdit`), día activo. Threading a todas las secciones |
| `ItineraryBoard` / `DayColumn` | Lista por días, drag&drop, cronograma del día, sugeridor, banners |
| `PlaceItem` | Tarjeta de parada (sin estado espejo — parchea items vía callbacks) |
| `MapPanel` | Mapa, capas de ruta por día (callbacks en refs), ficha con pestañas, búsqueda |
| `MobileMapDaySheet` | Sheet del día en móvil: chips, resumen, conectores, optimizar, GPS vivo |
| `lib/trips/schedule.ts` | Motor puro de tiempos ([[Motor-de-Tiempos]]) |
| `lib/trips/daySuggestor.ts` | Sugeridor de saltos determinista |
| `lib/trips/budget.ts` | Matemática del presupuesto (mi gasto vs viaje entero) |
| `app/actions/*` | Toda mutación y llamada externa (cuota + caches + errores legibles) |
| `app/(app)/trips/[id]/page.tsx` | Server: carga inicial + cómputo de `myRole` |
| `middleware.ts` | Auth gate + rutas públicas (`/launch`, share, invite…) |

## Secuencia: añadir una parada (con estancia imputada)

```mermaid
sequenceDiagram
  participant U as Usuario
  participant C as Cliente (AddPlaceInline/Mapa)
  participant A as Server Actions
  participant G as Google
  participant AI as Claude
  participant DB as Supabase

  U->>C: elige lugar (autocomplete headless)
  C->>A: createPlace(...)
  A->>DB: INSERT place
  C->>A: estimateDurationForPlace(id)
  A->>DB: ¿place_dwell[google_place_id]?
  alt cache hit
    DB-->>A: minutos
  else miss
    A->>AI: estima estancia (título+categoría)
    A->>DB: upsert place_dwell (global)
  end
  A->>DB: UPDATE duration_min (source='ai')
  DB-->>C: Realtime UPDATE → chip "⏱ ~45 min"
  Note over C: estimateArrivals recalcula la cadena del día
```

## Reglas de oro (post-mortems destilados)

> [!danger] Las tres reglas que nacieron de incidentes reales
> 1. **Nada inline hacia el subárbol del mapa** (bucle infinito de julio): callbacks
>    con `useCallback`, objetos como constantes, y las capas de ruta guardan callbacks
>    en refs.
> 2. **Un dato compartido vive UNA vez** (tiempos inconsistentes): si dos pantallas lo
>    necesitan, sube a `TripDetailView`.
> 3. **Verificación visual antes de desplegar UI auth-gated** (mapa invisible, panel
>    transparente): debug-page + headless browser, y limpiar antes de commitear.
