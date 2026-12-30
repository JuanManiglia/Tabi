// Mazo de lugares para deslizar: elige y ordena una muestra del catálogo según
// los gustos. Módulo PURO y determinista (sin azar): la misma entrada siempre
// da el mismo mazo, para que la prueba y la app coincidan.
import { cityOf } from './cities'
import type { CatalogDish, CatalogPlace, Taste } from './types'

// Puntos por rank. Se exporta porque el borrador (draft.ts) usa la misma escala
// para decidir qué ciudad se cae cuando no caben todas.
export const RANK_POINTS: Record<1 | 2 | 3, number> = { 1: 6, 2: 3, 3: 1 }
const LIKED_TASTE_POINTS = 4
// Tope de una ciudad en el mazo: que Tokio no se coma toda la baraja.
const MAX_CITY_SHARE = 0.45

export function placeScore(place: CatalogPlace, liked: readonly Taste[]): number {
  const likedSet = new Set(liked)
  let score = RANK_POINTS[place.rank]
  for (const t of place.tastes) if (likedSet.has(t)) score += LIKED_TASTE_POINTS
  return score
}

type Scored = { place: CatalogPlace; score: number }

const bySlug = (a: Scored, b: Scored) => (a.place.slug < b.place.slug ? -1 : a.place.slug > b.place.slug ? 1 : 0)

export function pickDeck(catalog: CatalogPlace[], liked: Taste[], opts?: { size?: number }): CatalogPlace[] {
  const size = Math.max(0, Math.floor(opts?.size ?? 30))
  const n = Math.min(size, catalog.length)
  if (n === 0) return []

  const scored: Scored[] = catalog.map(place => ({ place, score: placeScore(place, liked) }))

  // Prioridad de entrada: los imprescindibles primero (por puntuación), luego el
  // resto por puntuación. Desempate por slug para que no dependa del orden de entrada.
  const priority = [...scored].sort((a, b) => {
    const ra = a.place.rank === 1 ? 0 : 1
    const rb = b.place.rank === 1 ? 0 : 1
    return ra - rb || b.score - a.score || bySlug(a, b)
  })

  // El tope solo tiene sentido si hay más de una ciudad; con una sola, se llena el mazo.
  const cityCount = new Set(catalog.map(c => c.city)).size
  const cap = cityCount > 1 ? Math.max(1, Math.floor(n * MAX_CITY_SHARE)) : n

  const chosen: Scored[] = []
  const skipped: Scored[] = []
  const perCity = new Map<string, number>()
  for (const s of priority) {
    if (chosen.length >= n) break
    const used = perCity.get(s.place.city) ?? 0
    if (used < cap) {
      chosen.push(s)
      perCity.set(s.place.city, used + 1)
    } else {
      skipped.push(s)
    }
  }
  // Si las demás ciudades no tienen candidatos suficientes, el tope cede: es
  // preferible un mazo completo a uno corto.
  for (const s of skipped) {
    if (chosen.length >= n) break
    chosen.push(s)
  }

  // Cada ciudad ordenada de mayor a menor puntuación
  const lists = new Map<string, Scored[]>()
  for (const s of chosen) {
    const l = lists.get(s.place.city) ?? []
    l.push(s)
    lists.set(s.place.city, l)
  }
  for (const l of Array.from(lists.values())) l.sort((a, b) => b.score - a.score || bySlug(a, b))

  // Intercalado: en cada paso sale de la ciudad con más lugares pendientes,
  // salvo la anterior si hay otra disponible. Así ninguna ciudad hace rachas largas.
  const out: CatalogPlace[] = []
  let prev: string | null = null
  while (out.length < chosen.length) {
    const open = Array.from(lists.entries()).filter(([, l]) => l.length > 0)
    const options = open.length > 1 ? open.filter(([k]) => k !== prev) : open
    options.sort(([ka, la], [kb, lb]) => lb.length - la.length || lb[0].score - la[0].score || (ka < kb ? -1 : ka > kb ? 1 : 0))
    const [key, list] = options[0]
    out.push(list.shift()!.place)
    prev = key
  }
  return out
}

// ── Mazo ciudad por ciudad ───────────────────────────────────────────────────

export type CityCard = { kind: 'place'; place: CatalogPlace } | { kind: 'dish'; dish: CatalogDish }

const cmpKey = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

// Ciudades fuera de CITIES (el catálogo puede crecer antes) van al final, por clave.
const orderOf = (key: string) => cityOf(key)?.order ?? Number.MAX_SAFE_INTEGER

export const byCityOrder = (a: string, b: string) => orderOf(a) - orderOf(b) || cmpKey(a, b)

// Ciudades elegidas en orden de ruta (CityMeta.order; las desconocidas al final por clave).
export function orderCities(keys: string[]): string[] {
  return keys.slice().sort(byCityOrder)
}

// Cada cuántos lugares sale un plato
const PLACES_PER_DISH = 3
// Tope de lugares de más en un viaje con días de sobra
const MAX_SPARE_PLACES = 6

// Cartas de UNA ciudad, en el orden en que se enseñan.
export function buildCityDeck(input: {
  city: string; places: CatalogPlace[]; dishes: CatalogDish[]; tastes: Taste[]; days: number; cityCount: number
}): CityCard[] {
  const { city, tastes } = input
  const top = (p: CatalogPlace) => (p.rank === 1 ? 0 : 1)
  const places = input.places
    .filter(p => p.city === city && p.passing !== true)
    .sort((a, b) => top(a) - top(b) || placeScore(b, tastes) - placeScore(a, tastes) || cmpKey(a.slug, b.slug))

  // Cuanto más pide la ciudad, más cartas; y si al viaje le sobran días (más de
  // tres por ciudad) se enseña algo más para poder llenarlos.
  const nights = cityOf(city)?.minNights ?? 1
  const base = nights >= 3 ? 12 : nights === 2 ? 9 : 6
  const spare = Math.max(0, input.days - 3 * input.cityCount)
  const shown = places.slice(0, base + Math.min(MAX_SPARE_PLACES, Math.floor(spare / 2)))

  const dishes = input.dishes
    .filter(d => d.city === city)
    .sort((a, b) => a.rank - b.rank || cmpKey(a.slug, b.slug))
    .slice(0, tastes.indexOf('comida') >= 0 ? 4 : 2)

  const out: CityCard[] = []
  let next = 0
  shown.forEach((place, i) => {
    out.push({ kind: 'place', place })
    if ((i + 1) % PLACES_PER_DISH === 0 && next < dishes.length) out.push({ kind: 'dish', dish: dishes[next++] })
  })
  for (const dish of dishes.slice(next)) out.push({ kind: 'dish', dish })
  return out
}
