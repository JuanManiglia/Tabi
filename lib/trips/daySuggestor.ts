// Sugeridor determinista de saltos: a partir del cronograma estimado
// (estimateArrivals de ./schedule) detecta paradas que no van a llegar a
// tiempo y propone qué hacer. Lógica pura (sin red ni UI), testeable.
//
// Convención (coherente con W2a/W2b): solo se evalúan paradas ESTIMADAS (sin
// hora fija) — igual que el aviso "no cabe hoy" de schedule.ts, una hora fija
// puesta a mano es una decisión explícita del usuario y queda fuera del
// sugeridor.

import { estimateArrivals, DWELL_BY_CATEGORY, type EstimateOpts } from './schedule'
import { type PlaceCategory } from './places'

export type SuggestorPlace = {
  id: string
  category: PlaceCategory
  duration_min: number | null
  starred: boolean
  start_time: string | null
}

export type SkipSuggestion =
  | { kind: 'closed'; placeId: string; closeMin: number; arrivalMin: number }
  | { kind: 'overflow'; placeId: string; arrivalMin: number }
  | {
      kind: 'rescue-starred'
      targetId: string
      closeMin: number
      /** No-⭐ anteriores a quitar, mayor duración primero. Nunca vacío. */
      skipIds: string[]
      newArrivalMin: number
    }

export type SuggestSkipsInput = {
  places: SuggestorPlace[]
  segmentDurations: Record<string, number | null>
  /** Hora de cierre (min desde medianoche) por parada — ya existe (useClosedPlaces). */
  closingByPlaceId: Record<string, number>
  dayEndMin: number
  /** Inicio del día (min desde medianoche) — mismo hilo que dayEndMin (trip_days ?? trips). */
  defaultStartMin?: number
  /** Modo EN VIVO: mismas opciones que estimateArrivals, para que el sugeridor
   *  razone sobre "lo que queda del día" y no sobre paradas ya visitadas. */
  nowMin?: number
  visitedIds?: Set<string>
}

const RESCUE_MARGIN_MIN = 15
const durationOf = (p: SuggestorPlace) => p.duration_min ?? DWELL_BY_CATEGORY[p.category] ?? 45

export function suggestSkips(input: SuggestSkipsInput): SkipSuggestion[] {
  const { places, segmentDurations, closingByPlaceId, dayEndMin, defaultStartMin, nowMin, visitedIds } = input
  const opts: EstimateOpts = { nowMin, visitedIds, dayEndMin, defaultStartMin }
  const { arrivals, overflowIds } = estimateArrivals(places, segmentDurations, opts)

  const suggestions: SkipSuggestion[] = []
  // Dedup por parada: una vez "manejada" (parte de un rescate, o ya emitida
  // como closed/overflow) no vuelve a aparecer en otra sugerencia.
  const handled = new Set<string>()

  // ── 1. rescue-starred: cada ⭐ que llega tarde a su cierre O desborda el
  //       día intenta un rescate antes de rendirse. ──
  for (const target of places) {
    if (!target.starred || handled.has(target.id)) continue
    const arrival = arrivals[target.id]
    if (arrival == null) continue // hora fija o indeterminada: fuera del sugeridor

    const closeMin = closingByPlaceId[target.id]
    const deadline =
      closeMin != null && arrival >= closeMin ? closeMin :
      overflowIds.has(target.id) ? dayEndMin :
      null
    if (deadline == null) continue // llega bien, no hace falta rescate

    const idx = places.findIndex(p => p.id === target.id)
    const candidates = places
      .slice(0, idx)
      .filter(p => !p.starred && !handled.has(p.id) && !visitedIds?.has(p.id))
      .sort((a, b) => durationOf(b) - durationOf(a)) // mayor duración primero

    const skipIds: string[] = []
    let newArrivalMin = arrival
    for (const c of candidates) {
      skipIds.push(c.id)
      const trial = places.filter(p => !skipIds.includes(p.id))
      const { arrivals: trialArrivals } = estimateArrivals(trial, segmentDurations, opts)
      const trialArrival = trialArrivals[target.id]
      if (trialArrival != null) newArrivalMin = trialArrival
      if (trialArrival != null && trialArrival <= deadline - RESCUE_MARGIN_MIN) break
    }

    if (skipIds.length > 0) {
      suggestions.push({ kind: 'rescue-starred', targetId: target.id, closeMin: deadline, skipIds, newArrivalMin })
      skipIds.forEach(id => handled.add(id))
      handled.add(target.id)
    }
  }

  // ── 2. closed: no-⭐, llega cuando ya cerró. ──
  for (const p of places) {
    if (p.starred || handled.has(p.id)) continue
    const arrival = arrivals[p.id]
    if (arrival == null) continue
    const closeMin = closingByPlaceId[p.id]
    if (closeMin == null) continue
    if (arrival >= closeMin) {
      suggestions.push({ kind: 'closed', placeId: p.id, closeMin, arrivalMin: arrival })
      handled.add(p.id)
    }
  }

  // ── 3. overflow: no-⭐, no cabe en el día (y no era ya un cierre). ──
  for (const p of places) {
    if (p.starred || handled.has(p.id)) continue
    if (!overflowIds.has(p.id)) continue
    const arrival = arrivals[p.id]
    if (arrival == null) continue
    suggestions.push({ kind: 'overflow', placeId: p.id, arrivalMin: arrival })
    handled.add(p.id)
  }

  return suggestions
}

/** Nº de paradas afectadas por las sugerencias (un rescate con varias
 *  skipIds cuenta cada una) — para badges compactos tipo "⚠ N sugerencias". */
export function countSkipSuggestions(suggestions: SkipSuggestion[]): number {
  let n = 0
  for (const s of suggestions) n += s.kind === 'rescue-starred' ? s.skipIds.length : 1
  return n
}
