import { haversineKm } from './schedule'
import { sortOrderBetween } from './ordering'

export interface InsertionPlace {
  id: string
  title: string
  lat: number | null
  lng: number | null
  sort_order: number
}

export interface Insertion {
  /** Parada tras la que cae el punto nuevo; null = al principio del día (o día vacío). */
  afterPlaceId: string | null
  /** sort_order FLOAT8 resultante (media entre vecinos, primero - 1, último + 1). */
  sortOrder: number
  /** Título de la parada anterior; null = al principio / día vacío. */
  anchorTitle: string | null
}

/** Valor de sort_order para insertar tras `places[index]` (index -1 = al principio). */
export function sortOrderAfter(places: Array<{ sort_order: number }>, index: number): number {
  const prev = index >= 0 ? places[index].sort_order : null
  const next = index + 1 < places.length ? places[index + 1].sort_order : null
  return sortOrderBetween(prev, next)
}

function insertionAfter(places: InsertionPlace[], index: number): Insertion {
  const anchor = index >= 0 ? places[index] : null
  return { afterPlaceId: anchor?.id ?? null, sortOrder: sortOrderAfter(places, index), anchorTitle: anchor?.title ?? null }
}

/**
 * Dónde insertar `point` en un día (paradas en su orden actual) para que la
 * ruta crezca lo menos posible: elige el hueco (principio, entre consecutivas o
 * final) que minimiza el aumento de distancia total (haversine). Solo cuentan
 * las paradas con coordenadas; con menos de 2 → al final. Una parada sin
 * coordenadas entre dos con ellas queda del lado que le toque (se inserta justo
 * tras la parada con coordenadas anterior).
 */
export function nearestInsertion(dayPlaces: InsertionPlace[], point: { lat: number; lng: number }): Insertion {
  const located = dayPlaces
    .map((p, index) => ({ p, index }))
    .filter(x => x.p.lat != null && x.p.lng != null)
  const end = dayPlaces.length - 1
  if (located.length < 2) return insertionAfter(dayPlaces, end)

  const d = (a: InsertionPlace, b: { lat: number; lng: number }) =>
    haversineKm({ lat: a.lat!, lng: a.lng! }, b)

  // gap g = insertar antes de located[g] (g = 0 principio, g = n al final)
  let bestGap = located.length
  let bestCost = d(located[located.length - 1].p, point)
  const startCost = d(located[0].p, point)
  if (startCost < bestCost) { bestCost = startCost; bestGap = 0 }
  for (let g = 1; g < located.length; g++) {
    const a = located[g - 1].p
    const b = located[g].p
    const cost = d(a, point) + d(b, point) - d(a, { lat: b.lat!, lng: b.lng! })
    if (cost < bestCost) { bestCost = cost; bestGap = g }
  }
  if (bestGap === 0) return insertionAfter(dayPlaces, -1)
  return insertionAfter(dayPlaces, located[bestGap - 1].index)
}
