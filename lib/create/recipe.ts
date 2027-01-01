// La "receta" de un viaje: lo que el usuario respondió más una lista ordenada de
// cambios. El borrador se recalcula siempre desde la receta, así que deshacer un
// cambio es quitarlo de la lista. Módulo PURO y determinista, sin mutar la entrada.
import { cityOf } from './cities'
import { byCityOrder, orderCities, placeScore } from './deck'
import { buildDraft, type Draft } from './draft'
import type { CatalogDish, CatalogPlace, Pace, Taste } from './types'

export type ChangeBody =
  | { kind: 'tripDays'; days: number }
  | { kind: 'cityDays'; city: string; days: number }
  | { kind: 'removeCity'; city: string }
  | { kind: 'removeDay'; city: string; placeIds: string[]; days: number } // días que le quedan a la ciudad
  | { kind: 'removeStop'; city: string; placeId: string }
  | { kind: 'moveStop'; city: string; placeId: string; day: number }     // día dentro de la ciudad, desde 1
  | { kind: 'addStop'; city: string; placeId: string; day: number }
  | { kind: 'keepStop'; city: string; placeId: string; day: number }    // una sugerencia que pasa a ser elegida
export type Change = ChangeBody & { id: string; at: number; by: 'user' | 'ai'; why?: string }

export type Recipe = {
  v: 1
  days: number; pace: Pace; startDate: string | null; tastes: Taste[]
  cities: string[]            // ciudades elegidas al deslizar
  likedIds: string[]; rejectedIds: string[]; likedDishIds: string[]
  // Las recetas guardadas antes no traen estos dos
  rejectedDishIds?: string[]  // platos que no quiere que se le sugieran, en orden
  keptDishIds?: string[]      // sugeridos que se quedó: pasan a elegidos sin cambiar de día
  changes: Change[]
}

export type Applied = {
  draft: Draft
  skipped: string[]                       // ids de cambios que ya no aplican
  where: Record<string, number | null>    // id de cambio → número de día del viaje donde está hoy su lugar, o null
}

const MIN_TRIP_DAYS = 2
const MAX_TRIP_DAYS = 30

const isCount = (n: number) => Math.floor(n) === n && n >= 1
const cmpStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

export function applyRecipe(recipe: Recipe, catalog: { places: CatalogPlace[]; dishes: CatalogDish[] }): Applied {
  const byId = new Map<string, CatalogPlace>()
  for (const p of catalog.places) byId.set(p.id, p)

  let total = recipe.days
  let cities = recipe.cities.slice()
  let fixes: { city: string; days: number }[] = []
  const excluded = new Set<string>()
  const removed = new Set<string>() // paradas quitadas una a una: dejan hueco
  const pins = new Map<string, number>()
  const added = new Set<string>()
  const skipped = new Set<string>()
  const kept = new Map<string, number>() // sugerencia que se queda → día dentro de su ciudad
  const lastPin = new Map<string, string>() // lugar → último cambio que lo fijó

  const inTrip = (city: string) => cities.indexOf(city) >= 0
  const fixCity = (city: string, days: number) => {
    fixes = fixes.filter(f => f.city !== city)
    fixes.push({ city, days })
  }
  const exclude = (id: string) => {
    excluded.add(id)
    pins.delete(id)
    kept.delete(id)
  }

  // Aplica un cambio al estado; false si no es válido (y entonces no toca nada)
  const apply = (c: Change): boolean => {
    switch (c.kind) {
      case 'tripDays':
        if (!isCount(c.days) || c.days < MIN_TRIP_DAYS || c.days > MAX_TRIP_DAYS) return false
        total = c.days
        return true
      case 'cityDays':
        if (!inTrip(c.city) || !isCount(c.days)) return false
        fixCity(c.city, c.days)
        return true
      case 'removeCity':
        if (!inTrip(c.city) || !cities.some(k => k !== c.city)) return false
        cities = cities.filter(k => k !== c.city)
        fixes = fixes.filter(f => f.city !== c.city)
        return true
      case 'removeDay':
        if (!inTrip(c.city) || !isCount(c.days)) return false
        c.placeIds.forEach(exclude)
        fixCity(c.city, c.days)
        return true
      case 'removeStop':
        if (!byId.has(c.placeId)) return false
        removed.add(c.placeId)
        pins.delete(c.placeId)
        kept.delete(c.placeId)
        return true
      case 'moveStop':
      case 'addStop': {
        const place = byId.get(c.placeId)
        if (!place || place.city !== c.city || !inTrip(c.city) || !isCount(c.day)) return false
        if (c.kind === 'moveStop' && (excluded.has(c.placeId) || removed.has(c.placeId))) return false
        if (c.kind === 'addStop') {
          excluded.delete(c.placeId)
          removed.delete(c.placeId)
          added.add(c.placeId)
        }
        pins.set(c.placeId, c.day)
        kept.delete(c.placeId) // manda el día nuevo
        lastPin.set(c.placeId, c.id)
        return true
      }
      case 'keepStop': {
        const place = byId.get(c.placeId)
        if (!place || place.city !== c.city || !inTrip(c.city) || !isCount(c.day)) return false
        if (excluded.has(c.placeId) || removed.has(c.placeId)) return false
        kept.set(c.placeId, c.day)
        lastPin.set(c.placeId, c.id)
        return true
      }
      default:
        return false
    }
  }
  for (const c of recipe.changes) if (!apply(c)) skipped.add(c.id)

  // Siempre queda una ciudad libre que absorbe o cede días: solo cuentan los
  // fijados más recientes.
  const free = cities.length - 1
  const cityDays: Record<string, number> = {}
  if (free > 0) for (const f of fixes.slice(-free)) cityDays[f.city] = f.days

  const livePins: Record<string, number> = {}
  pins.forEach((day, id) => {
    if (!excluded.has(id) && !removed.has(id) && inTrip(byId.get(id)!.city)) livePins[id] = day
  })

  const rejected = new Set(recipe.rejectedIds)
  const likedIds = new Set(recipe.likedIds)
  added.forEach(id => likedIds.add(id))
  const likedDishes = new Set(recipe.likedDishIds)
  // Elegir manda sobre haber rechazado antes
  const rejectedDishes = (recipe.rejectedDishIds ?? []).filter(id => !likedDishes.has(id))
  // Un sugerido que se queda se reparte como si siguiera sugerido y solo pierde
  // la marca; si así no aparece en ningún día, entra como un elegido más.
  let held = new Set<string>((recipe.keptDishIds ?? []).filter(id => likedDishes.has(id)))
  const extras = catalog.places
    .filter(p => !likedIds.has(p.id) && !rejected.has(p.id))
    .sort((a, b) => placeScore(b, recipe.tastes) - placeScore(a, recipe.tastes) || a.rank - b.rank || cmpStr(a.slug, b.slug))

  const build = (pinned: Record<string, number>) => buildDraft({
    liked: catalog.places.filter(p => likedIds.has(p.id)),
    extras,
    days: total,
    pace: recipe.pace,
    startDate: recipe.startDate,
    cities: orderCities(cities),
    cityDays,
    excluded: Array.from(excluded),
    removed: Array.from(removed),
    pins: pinned,
    dishes: catalog.dishes.filter(d => likedDishes.has(d.id) && !held.has(d.id)),
    allDishes: catalog.dishes,
    rejectedDishes,
  })
  let pinsUsed = livePins
  let draft = build(pinsUsed)

  // Quedarse una sugerencia no mueve nada: el reparto se hace igual y solo pierde
  // la marca. Si un cambio posterior la saca de su día, entonces se fija en él.
  const lost: Record<string, number> = {}
  kept.forEach((day, id) => {
    const city = byId.get(id)!.city
    if (!inTrip(city)) return
    const there = draft.days.filter(d => d.city === city)[day - 1]
    if (!there || !there.stops.some(s => s.place.id === id)) lost[id] = day
  })
  if (Object.keys(lost).length > 0) {
    pinsUsed = { ...livePins, ...lost }
    draft = build(pinsUsed)
  }
  while (held.size > 0) {
    const shown = new Set<string>()
    for (const day of draft.days) for (const d of day.eat) shown.add(d.id)
    const still = Array.from(held).filter(id => shown.has(id))
    if (still.length === held.size) break
    held = new Set(still)
    draft = build(pinsUsed)
  }
  for (const day of draft.days) {
    if (!day.eatSuggested) continue
    const marked = day.eatSuggested.filter(id => !held.has(id))
    if (marked.length > 0) day.eatSuggested = marked
    else delete day.eatSuggested
  }
  for (const day of draft.days) day.stops = day.stops.map(s => (kept.has(s.place.id) ? { place: s.place, suggested: false } : s))

  for (const id of draft.pinsIgnored) {
    const change = lastPin.get(id)
    if (change !== undefined) skipped.add(change)
  }

  const dayOf = new Map<string, number>()
  for (const day of draft.days) for (const s of day.stops) dayOf.set(s.place.id, day.number)
  const where: Record<string, number | null> = {}
  for (const c of recipe.changes) {
    where[c.id] = (c.kind === 'moveStop' || c.kind === 'addStop' || c.kind === 'keepStop') && !skipped.has(c.id)
      ? dayOf.get(c.placeId) ?? null
      : null
  }

  const ordered = recipe.changes.map(c => c.id).filter((id, i, all) => skipped.has(id) && all.indexOf(id) === i)
  return { draft, skipped: ordered, where }
}

// Texto de un cambio para el historial
export function changeLabel(change: ChangeBody, catalog: { places: CatalogPlace[] }): string {
  const cityName = (key: string) => cityOf(key)?.name ?? key
  const placeName = (id: string) => catalog.places.find(p => p.id === id)?.name ?? 'Lugar'
  const dayCount = (n: number) => (n === 1 ? '1 día' : `${n} días`)
  switch (change.kind) {
    case 'tripDays': return `Viaje de ${dayCount(change.days)}`
    case 'cityDays': return `${cityName(change.city)}: ${dayCount(change.days)}`
    case 'removeCity': return `Quitaste ${cityName(change.city)}`
    case 'removeDay': return `Quitaste un día de ${cityName(change.city)}`
    case 'removeStop': return `Quitaste ${placeName(change.placeId)}`
    case 'moveStop': return `${placeName(change.placeId)} al día ${change.day} de ${cityName(change.city)}`
    case 'addStop': return `Añadiste ${placeName(change.placeId)} al día ${change.day} de ${cityName(change.city)}`
    case 'keepStop': return `Te quedas con ${placeName(change.placeId)}`
  }
}

// Cambios que hacen falta para que quepa todo lo elegido
export function extendChanges(draft: Draft): ChangeBody[] {
  if (!(draft.needTotal > draft.days.length)) return []
  const cityChanges = draft.cityDays
    .filter(c => c.needDays > 0)
    .sort((a, b) => byCityOrder(a.city, b.city))
    .map((c): ChangeBody => ({ kind: 'cityDays', city: c.city, days: c.days + c.needDays }))
  return [{ kind: 'tripDays', days: draft.needTotal }, ...cityChanges]
}

// Alargar hasta que quepa todo de verdad. Al dar días entran ciudades que antes
// no cabían y piden los suyos, así que un solo paso se queda corto: se repite
// hasta que no falte nada. Devuelve null si ya cabe todo; si haría falta pasar
// del máximo, los días que harían falta y ningún cambio.
export function extendToFit(
  recipe: Recipe, catalog: { places: CatalogPlace[]; dishes: CatalogDish[] },
): { days: number; changes: ChangeBody[] } | null {
  let bodies: ChangeBody[] = []
  let days = 0
  for (let guard = 0; guard < MAX_TRIP_DAYS; guard++) {
    const trial = bodies.map((b, i) => ({ ...b, id: `fit${i}`, at: 0, by: 'user' }) as Change)
    const draft = applyRecipe({ ...recipe, changes: recipe.changes.concat(trial) }, catalog).draft
    const step = extendChanges(draft)
    if (step.length === 0) break
    days = draft.needTotal
    if (days > MAX_TRIP_DAYS) return { days, changes: [] }
    bodies = bodies.concat(step)
  }
  if (bodies.length === 0) return null
  // De cada tipo de cambio solo vale el último
  const keyOf = (b: ChangeBody) => (b.kind === 'cityDays' ? `c:${b.city}` : b.kind)
  const changes = bodies.filter((b, i) => !bodies.slice(i + 1).some(x => keyOf(x) === keyOf(b)))
  return { days, changes }
}
