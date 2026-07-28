# Plan: buscador que congela + tiempos realistas + paradas prioritarias

> Diseñado con Fable (entrevista /grill-me, 2026-07-28). Ejecutar con Opus/Sonnet.
> Regla de la casa: typecheck antes de cada commit; commit con `git commit -F <archivo>`
> (el heredoc de PowerShell rompe con `/` en el mensaje); esperar el check-run
> "Vercel Production" antes de confirmar al usuario.

## Decisiones cerradas en la entrevista

| Tema | Decisión |
|---|---|
| Congelado del buscador | Se congela **al tocar la barra** (antes de escribir) → culpa del resize del teclado nativo (WebView) con el mapa fullscreen detrás, no del widget. |
| Fix buscador | **Las dos cosas**: overlay de búsqueda propio YA (sin APK) + config del teclado en la próxima recompilación de APK. |
| Duraciones | **Defaults por categoría** (inmediato) + botón **"Ajustar duraciones con IA"** que rellena `duration_min` solo donde está NULL (lo manual siempre manda). |
| Fin del día | Límite **por viaje** (default 22:00, editable) **+ override por día**. |
| Prioridad | Estrella ⭐ **binaria en DB** (migración), compartida con colaboradores. Toggle en tarjeta del itinerario y ficha del mapa. |
| Sugeridor de saltos | **Determinista decide, IA solo redacta el porqué** (capa IA = v1.1, opcional). El sugeridor **nunca** propone saltar una ⭐. |
| Acción al aceptar | Menú por parada: **[→ A deseos] [→ Otro día ▾] [Ignorar]**. Nada se borra. |

## Orden de entrega (cada bloque = commit + deploy propio)

1. **W1 — Overlay de búsqueda** (el bug, máximo dolor)
2. **W2 — Duraciones por categoría + fin del día** (motor + config + UI de desborde)
3. **W3 — ⭐ + sugeridor de saltos** (depende de W2)
4. **W4 — Botón "Ajustar duraciones con IA"**
5. **v1.1 — IA redacta el porqué de las sugerencias** (opcional, no bloquea)
6. **W5 — Teclado en la próxima APK** (cuando el usuario recompile)

---

## W1 — Overlay de búsqueda (fix del congelado)

**Causa raíz:** `Keyboard.resize: 'native'` redimensiona el WebView al abrir el teclado;
el mapa fullscreen (hasta 17 `DayRouteLayer` con polilíneas) se repinta durante la
animación del teclado → se atasca el hilo. Además `PlaceSearchInput`
(`components/map/MapPanel.tsx` ~1333) usa el widget **legacy deprecado**
`places.Autocomplete` pegado al input.

**Diseño:**
- Nuevo `components/map/SearchOverlay.tsx`:
  - Pantalla completa `fixed inset-0` con `bg-surface` **sólido** (z por encima del mapa),
    input propio con `autoFocus`, botón cerrar/atrás.
  - Sugerencias **headless**: `google.maps.places.AutocompleteSuggestion.fetchAutocompleteSuggestions`
    (Places New, disponible con `useMapsLibrary('places')`) con `AutocompleteSessionToken`
    (billing por sesión) y debounce ~250 ms. Fallback si no existe en el runtime:
    `AutocompleteService.getPlacePredictions` (headless, sin widget DOM).
  - Al elegir: `prediction.toPlace()` + `place.fetchFields({ fields: ['id','displayName','formattedAddress','location','types'] })`
    → construir `SelectedPlace` (mismo shape actual) → `onSelect` → cerrar overlay.
  - Mientras el overlay está abierto, ocultar el contenedor del mapa con `visibility: hidden`
    (cinturón extra: si el teclado redimensiona, repinta un listado barato, no el mapa).
- En `MapPanel`: la barra de búsqueda pasa a ser un **botón con pinta de input**
  (readOnly, al tocar abre el overlay). Borrar `PlaceSearchInput` y el widget legacy.
  Mismo overlay en desktop (consistencia; el freeze es móvil pero el widget deprecado se va igual).

**Verificación:** página debug temporal + navegador headless (patrón ya usado:
`app/debug-*/page.tsx` + bypass en middleware + `/browse` + borrar después).
Probar: abrir overlay, escribir "senso", elegir sugerencia → se abre la ficha.

## W2 — Duraciones por categoría + fin del día

**Motor (`lib/trips/schedule.ts`, lógica pura + asserts en Node):**
- `DWELL_BY_CATEGORY: Record<PlaceCategory, number>` — vive en `schedule.ts` (sin imports
  de UI): attraction 90, nature 60, food 75, hotel 20, transport 20, event 120,
  shopping 40, nightlife 90, sport 120, wellness 90, custom 45.
- `SchedulePlace` gana `category`. El fallback de visita pasa de 60 fijo a
  `DWELL_BY_CATEGORY[category] ?? 45`.
- `estimateArrivals` devuelve además el desborde:
  `{ arrivals: Record<string, number>, overflowIds: Set<string> }` donde una parada
  desborda si `arrival > dayEndMin`. Actualizar los 2 llamadores
  (`DayColumn`, `MobileMapDaySheet`) y los asserts.

**Config del límite (migración 030, junto con ⭐ de W3):**
```sql
alter table trips     add column day_end_min int not null default 1320; -- 22:00
alter table trip_days add column day_end_min int;                        -- override, nullable
alter table places    add column starred boolean not null default false;
```
- Ajustes del viaje (`TripSettingsView`): selector "Fin del día" (time input → minutos).
- Cabecera del día (`DayColumn`): menú pequeño con override por día ("Este día termina a las…").
- El límite efectivo del día = `trip_days.day_end_min ?? trips.day_end_min`.

**UI de desborde:**
- Paradas con `overflowIds`: en vez de hora absurda, pill **"no cabe hoy"** (neutra).
- El banner-resumen del día lo pinta el sugeridor de W3 (no duplicar banners).
- La hora estimada en `PlaceItem` muestra `(estimado)` en el title cuando la duración
  viene del default de categoría (pulido menor, opcional).

## W3 — ⭐ prioridad + sugeridor de saltos

**⭐ (DB ya en migración 030):**
- Server action `togglePlaceStarred(placeId, starred)` con update optimista.
- UI: estrella en `PlaceItem` (fila superior, ámbar al activo), en la ficha del mapa
  (fila de acciones) y visible en `MobileMapDaySheet`.

**Motor `lib/trips/daySuggestor.ts` (puro, testeado con asserts):**
```ts
type SkipSuggestion =
  | { kind: 'closed';         placeId: string; closeMin: number; arrivalMin: number }
  | { kind: 'overflow';       placeId: string; arrivalMin: number }
  | { kind: 'rescue-starred'; targetId: string; closeMin: number
      skipIds: string[]       // no-⭐ anteriores a quitar, mayor duración primero
      newArrivalMin: number }

suggestSkips(input: {
  places: Array<{ id; category; duration_min; starred; start_time }>
  segmentDurations: Record<string, number | null>
  closingByPlaceId: Record<string, number>   // ya existe (useClosedPlaces)
  dayEndMin: number
  nowMin?: number; visitedIds?: Set<string>  // coherente con el modo en vivo
}): SkipSuggestion[]
```
Reglas v1:
1. **closed**: `arrival >= closing` y no-⭐ → sugerir saltar.
2. **rescue-starred**: una ⭐ llega tarde → greedy: quitar no-⭐ ANTERIORES (mayor
   duración primero), recomputando cadena, hasta `arrival <= closing − 15` o quedarse
   sin candidatas. Emitir con `skipIds` + hora resultante.
3. **overflow**: `arrival > dayEndMin` → sugerir saltar/mover (las ⭐ en overflow
   intentan rescue antes de rendirse).
4. Dedup por parada; prioridad rescue > closed > overflow. Una ⭐ jamás aparece en `skipIds`.

**UI — `SkipSuggestionsBanner` por día** (mismo lenguaje visual que `DaySuggestions`):
- Colapsado: `⚠ No llegas a ⭐ Senso-ji · sobran 5 paradas — Ver sugerencia`.
- Expandido: fila por parada con **[→ A deseos] [→ Otro día ▾] [Ignorar]**.
  - A deseos: `addToWishlist` + quitar del día (acciones existentes).
  - Otro día: selector de día; reusar la server action que ya usa el drag entre días.
  - Ignorar: dismiss en localStorage (patrón de `DaySuggestions`).
- v1: textos con plantilla determinista. v1.1: endpoint IA (Haiku) que redacta 1 frase
  de porqué por sugerencia (cacheada); no bloquea nada.

## W4 — Botón "Ajustar duraciones con IA"

- Server action `estimateDurationsAI(tripId, dayId?)`: manda `{title, category, address}`
  de las paradas con `duration_min IS NULL` a Claude Haiku → minutos por parada
  (clamp 10–240) → escribe `duration_min`. Con cuota (`enforceQuota('ai')` según patrón
  existente) y toast-resumen ("14 duraciones ajustadas").
- Entradas: menú de la cabecera del día + opción "todo el viaje" en ajustes.
- No pisa nunca una duración puesta a mano (solo NULL).

## W5 — Teclado (próxima recompilación de APK)

- En `capacitor.config.ts` y `android/app/src/main/assets/capacitor.config.json`:
  probar `Keyboard.resize: 'body'` primero (menos agresivo); si sigue el jank, `'none'`.
- Al probar: verificar inputs de la parte baja (notas, formularios) con teclado abierto;
  si `'none'`, añadir `scrollIntoView` al enfocar los que queden tapados.
- Recompilar: `cd android && .\gradlew.bat assembleRelease` → APK en
  `android\app\release\app-release.apk` (firmada). El overlay de W1 hace de red:
  aunque la config tarde, el buscador ya no congela.

## Verificación global

- `npx tsc --noEmit` limpio antes de cada commit.
- Asserts Node para `schedule.ts` (dwell por categoría, overflow) y `daySuggestor.ts`
  (closed, rescue greedy, ⭐ intocable, dedup).
- Overlay y banner: página debug + `/browse` headless (borrar debug + revertir middleware).
- Migración 030: el usuario la aplica en Supabase antes del deploy de W3 (avisarle).
- Deploy: esperar check-run "Vercel Production" = success antes de confirmar.
