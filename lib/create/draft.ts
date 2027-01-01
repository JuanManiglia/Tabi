// Borrador de viaje a partir de los lugares que el usuario ha deslizado a "me gusta".
// Módulo PURO y determinista: sin red, sin azar, sin fecha del sistema, y sin
// mutar la entrada. Los traslados no se calculan aquí: solo tiempo de visita.
import { cityOf } from './cities'
import { byCityOrder, orderCities, RANK_POINTS } from './deck'
import type { CatalogDish, CatalogPlace, Pace } from './types'

export type DraftStop = { place: CatalogPlace; suggested: boolean }
export type DraftDay = {
  number: number; date: string | null; city: string; title: string; stops: DraftStop[]; eat: CatalogDish[]
  eatSuggested?: string[]   // ids de `eat` que pone Tabi; no existe si no hay ninguno
}
// Días de cada ciudad del viaje, para los botones − y + del borrador
export type DraftCity = {
  city: string; days: number; excursion: boolean; base: string | null; fixed: boolean; canAdd: boolean; canRemoveDay: boolean
  left: CatalogPlace[]      // lugares elegidos de la ciudad que no cupieron
  needDays: number          // días de más para que quepan todos (0 si caben; máx. MAX_NEED_DAYS)
  dishesLeft: CatalogDish[] // platos gustados de la ciudad que no entraron en ningún día
}
export type Draft = {
  cities: { city: string; nights: number }[]
  days: DraftDay[]
  wishlist: CatalogPlace[]
  cityDays: DraftCity[]
  dishesLeft: CatalogDish[]
  needTotal: number        // días del viaje más los que faltan en cada ciudad
  pinsIgnored: string[]    // ids de lugares cuyo día fijado no se pudo respetar
  dropped: string[]        // ciudades con algo elegido que no entran en estos días, en orden de ruta
}

// Capacidad de un día según el ritmo (solo visita; los traslados los suma la app)
const CAPACITY: Record<Pace, { minutes: number; stops: number }> = {
  relajado: { minutes: 300, stops: 3 },
  equilibrado: { minutes: 390, stops: 4 },
  intenso: { minutes: 480, stops: 6 },
}

// Paradas normales que admite un día según el ritmo (las de paso no cuentan)
export const maxStops = (pace: Pace): number => CAPACITY[pace].stops

// Un extra normal solo se sugiere si está a esta distancia de alguna parada del día
export const NEAR_KM = 2.5
// Dos lugares elegidos solo comparten día si están a esta distancia de la semilla:
// sin tope, al quedar pocos se juntaban sitios de puntas opuestas de la ciudad.
export const DAY_RADIUS_KM = 3.5
// Una parada de paso entra si está a esta distancia de una parada normal del día...
export const PASSING_KM = 0.9
// ...o si el desvío al meterla entre dos paradas consecutivas no pasa de esto (km)
const DETOUR_KM = 0.6
export const MAX_PASSING = 2
// Hasta cuántos días de más se prueban al calcular lo que falta en una ciudad
const MAX_NEED_DAYS = 5

const DAY_MS = 86_400_000

function kmBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dLat = (a.lat - b.lat) * 111.32
  const dLng = (a.lng - b.lng) * 111.32 * Math.cos((a.lat * Math.PI) / 180)
  return Math.hypot(dLat, dLng)
}

const cmpStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
const byRankThenSlug = (a: CatalogPlace, b: CatalogPlace) => a.rank - b.rank || cmpStr(a.slug, b.slug)
const sumScore = (places: CatalogPlace[]) => places.reduce((s, p) => s + RANK_POINTS[p.rank], 0)
const sumStay = (places: CatalogPlace[]) => places.reduce((s, p) => s + p.stayMin, 0)

// Fecha 'YYYY-MM-DD' + offset de días, en UTC a mano: el resultado no puede
// depender de la zona horaria de la máquina.
function addDays(date: string, offset: number): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!m) return null
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) + offset * DAY_MS
  return new Date(t).toISOString().slice(0, 10)
}

// Reparte `total` días entre unidades: 1 a cada una y el resto en proporción a su
// peso (método del mayor resto; en empate, la primera). Requiere total >= weights.length.
function allocate(weights: number[], total: number): number[] {
  const n = weights.length
  const out = weights.map(() => 1)
  const extra = total - n
  if (extra <= 0) return out
  const sum = weights.reduce((s, w) => s + w, 0)
  // Sin pesos útiles (estancias 0) se reparte a partes iguales
  const w = sum > 0 ? weights : weights.map(() => 1)
  const wsum = sum > 0 ? sum : n
  const quotas = w.map(x => (x / wsum) * extra)
  const floors = quotas.map(Math.floor)
  floors.forEach((f, i) => { out[i] += f })
  const left = extra - floors.reduce((s, f) => s + f, 0)
  const order = quotas.map((q, i) => ({ i, frac: q - Math.floor(q) })).sort((a, b) => b.frac - a.frac || a.i - b.i)
  for (let k = 0; k < left; k++) out[order[k].i] += 1
  return out
}

// Como allocate, pero ninguna unidad recibe más días que su tope (candidatos
// normales). Los días sobrantes pasan a las demás con margen, en proporción a su
// peso. Si ninguna tiene margen, se quedan donde estaban.
function allocateCapped(weights: number[], caps: number[], total: number): number[] {
  const n = weights.length
  const fixed: (number | null)[] = weights.map(() => null)
  for (let guard = 0; guard <= n; guard++) {
    const free: number[] = []
    for (let i = 0; i < n; i++) if (fixed[i] === null) free.push(i)
    const fixedSum = fixed.reduce<number>((s, f) => s + (f ?? 0), 0)
    const part = allocate(free.map(i => weights[i]), total - fixedSum)
    const over = free.filter((i, k) => part[k] > Math.max(1, caps[i]))
    const result = fixed.map(f => f ?? 0)
    free.forEach((i, k) => { result[i] = part[k] })
    if (over.length === 0) return result
    // Si todas las libres se pasan del tope no hay a dónde mandar el sobrante
    if (over.length === free.length) return result
    for (const i of over) fixed[i] = Math.max(1, caps[i])
  }
  return allocate(weights, total)
}

// Como allocateCapped, pero cada unidad llega al menos a su suelo (los días que
// pide la ciudad para verse bien). Los días salen de la unidad con más holgura
// sobre su propio suelo; si nadie tiene holgura, se queda como estaba.
function allocateWithFloors(weights: number[], caps: number[], floors: number[], total: number): number[] {
  const out = allocateCapped(weights, caps, total)
  for (let guard = 0; guard < total * weights.length; guard++) {
    const need = out.findIndex((d, i) => d < floors[i])
    if (need < 0) break
    let donor = -1
    out.forEach((d, i) => {
      const spare = d - Math.max(1, floors[i])
      if (spare > 0 && (donor < 0 || spare > out[donor] - Math.max(1, floors[donor]))) donor = i
    })
    if (donor < 0) break
    out[donor] -= 1
    out[need] += 1
  }
  return out
}

type Cell = DraftStop

// Orden de un día: empieza por la parada más alejada del centroide (desempate por
// slug) y sigue por vecino más cercano (desempate por slug).
function orderStops(stops: Cell[]): Cell[] {
  if (stops.length <= 1) return stops.slice()
  const c = {
    lat: stops.reduce((s, x) => s + x.place.lat, 0) / stops.length,
    lng: stops.reduce((s, x) => s + x.place.lng, 0) / stops.length,
  }
  const rest = stops.slice()
  rest.sort((a, b) => kmBetween(c, b.place) - kmBetween(c, a.place) || cmpStr(a.place.slug, b.place.slug))
  const route = [rest.shift()!]
  while (rest.length > 0) {
    const last = route[route.length - 1].place
    rest.sort((a, b) => kmBetween(last, a.place) - kmBetween(last, b.place) || cmpStr(a.place.slug, b.place.slug))
    route.push(rest.shift()!)
  }
  return route
}

// Lugar → número de día dentro de su ciudad (1 = el primero)
type Pins = Record<string, number>

const hasPin = (pins: Pins, id: string) => Object.prototype.hasOwnProperty.call(pins, id)

// El pin solo vale si apunta a uno de los `n` días de la ciudad
function pinFits(pins: Pins, id: string, n: number): boolean {
  if (!hasPin(pins, id)) return false
  const d = pins[id]
  return Math.floor(d) === d && d >= 1 && d <= n
}

// Reparte los lugares de UNA ciudad en `n` días. Devuelve los días (ya ordenados)
// y los liked que no cupieron.
function planCity(
  places: CatalogPlace[], normalExtras: CatalogPlace[], passingExtras: CatalogPlace[], n: number, pace: Pace, pins: Pins,
  late: Set<string>, ghosts: Set<string>,
): { days: DraftStop[][]; left: CatalogPlace[] } {
  const cap = CAPACITY[pace]
  const sorted = [...places].sort(byRankThenSlug)

  // Mover una parada solo mueve esa parada. El reparto se hace primero como si
  // no hubiera nada fijado, y después cada fijado se lleva a su día, quepa o no:
  // así las demás paradas se quedan donde estaban.
  const pinned = sorted.filter(p => pinFits(pins, p.id, n))
  const pinnedIds = new Set<string>(pinned.map(p => p.id))
  // Una sugerencia fijada no estaba en el reparto de partida: entra solo al final
  const skip = (p: CatalogPlace) => pinnedIds.has(p.id) && late.has(p.id)

  // Primero se decide qué cabe en total: quedan fuera antes los de peor rank.
  const pool: CatalogPlace[] = []
  let left: CatalogPlace[] = []
  let minutes = 0
  for (const p of sorted) {
    if (skip(p)) continue
    // Una parada más larga que el día cuenta como un día entero, no más
    const stay = Math.min(p.stayMin, cap.minutes)
    if (pool.length < n * cap.stops && minutes + stay <= n * cap.minutes) {
      pool.push(p)
      minutes += stay
    } else {
      left.push(p)
    }
  }

  // 1. Agrupar por cercanía: semilla (mejor rank sin asignar) + los más cercanos
  // mientras quepan en paradas y minutos. Los días se llenan desde el primero.
  const days: Cell[][] = []
  for (let d = 0; d < n; d++) {
    if (pool.length === 0) {
      days.push([])
      continue
    }
    const group = [pool.shift()!]
    const seed = group[0]
    const near = [...pool].sort((a, b) => kmBetween(seed, a) - kmBetween(seed, b) || cmpStr(a.slug, b.slug))
    let used = sumStay(group)
    for (const p of near) {
      if (group.length >= cap.stops) break
      if (kmBetween(seed, p) > DAY_RADIUS_KM) break
      if (used + p.stayMin > cap.minutes) continue
      group.push(p)
      used += p.stayMin
      pool.splice(pool.indexOf(p), 1)
    }
    days.push(group.map(place => ({ place, suggested: false })))
  }
  // Lo que no entró por minutos y sigue sin sitio en los días siguientes se coloca
  // en el día más cercano con hueco; si ni así cabe, va a la wishlist.
  for (const p of pool) {
    let best = -1
    let bestKm = Infinity
    days.forEach((day, i) => {
      if (day.length === 0 || day.length >= cap.stops) return
      if (day.reduce((s, x) => s + x.place.stayMin, 0) + p.stayMin > cap.minutes) return
      const km = Math.min(...day.map(x => kmBetween(x.place, p)))
      if (km < bestKm) { bestKm = km; best = i }
    })
    if (best >= 0) days[best].push({ place: p, suggested: false })
    else left.push(p)
  }

  // Ahora sí: cada fijado sale de donde cayó (o de los que no cabían) y va a su día
  for (const p of pinned) {
    for (let d = 0; d < days.length; d++) days[d] = days[d].filter(s => s.place.id !== p.id)
    left = left.filter(x => x.id !== p.id)
    days[pins[p.id] - 1].push({ place: p, suggested: false })
  }
  // El hueco que deja un fijado lo aprovecha primero lo elegido que no cabía:
  // va al día con sitio que le quede más cerca, o a uno vacío.
  if (pinned.length > 0) {
    const waiting = left
    left = []
    for (const p of waiting) {
      let best = -1
      let bestKm = Infinity
      days.forEach((day, i) => {
        if (day.length >= cap.stops) return
        if (day.reduce((s, x) => s + x.place.stayMin, 0) + Math.min(p.stayMin, cap.minutes) > cap.minutes) return
        const km = day.length === 0 ? Number.MAX_VALUE : Math.min(...day.map(x => kmBetween(x.place, p)))
        if (km < bestKm) { bestKm = km; best = i }
      })
      if (best >= 0) days[best].push({ place: p, suggested: false })
      else left.push(p)
    }
  }

  const normals = (day: Cell[]) => day.filter(s => s.place.passing !== true)
  const usedMin = (day: Cell[]) => day.reduce((s, x) => s + x.place.stayMin, 0)
  const taken = new Set<string>()

  // 2. Relleno con extras normales. Primero se siembran los días sin paradas
  // normales (un extra cada uno) y luego se rellena con la regla de cercanía.
  for (const day of days) {
    if (normals(day).length > 0) continue
    const e = normalExtras.find(x => !taken.has(x.id))
    if (!e) break
    taken.add(e.id)
    day.push({ place: e, suggested: true })
  }
  for (const day of days) {
    for (;;) {
      const ns = normals(day)
      if (ns.length === 0 || ns.length >= cap.stops) break
      const free = cap.minutes - usedMin(day)
      const e = normalExtras.find(x =>
        !taken.has(x.id) && x.stayMin <= free && ns.some(s => kmBetween(s.place, x) <= NEAR_KM))
      if (!e) break
      taken.add(e.id)
      day.push({ place: e, suggested: true })
    }
  }

  // 3. Partir días: mientras haya un día vacío y un día con 4+ paradas normales,
  // el que más tiene (empate: el primero) se parte en dos mitades por orden de ruta;
  // la segunda ocupa un día vacío y se coloca justo después del partido. Un lugar
  // fijado no sale de su día ni cambia de número: si insertar la mitad movería un
  // día fijado, se queda en el hueco vacío.
  const isPinned = (s: Cell) => pinnedIds.has(s.place.id)
  const hasPinned = (day: Cell[]) => day.some(isPinned)
  const halves = (day: Cell[]) => {
    const route = orderStops(normals(day))
    const movable = route.filter(s => !isPinned(s))
    const half = Math.ceil(route.length / 2)
    const stay = Math.max(0, half - (route.length - movable.length))
    // Los fijados (también los de paso) se quedan
    const keep = day.filter(isPinned)
    return {
      first: keep.length > 0 ? keep.concat(movable.slice(0, stay)) : movable.slice(0, stay),
      second: movable.slice(stay),
    }
  }
  for (;;) {
    const empty = days.findIndex(d => d.length === 0)
    if (empty < 0) break
    let best = -1
    days.forEach((d, i) => {
      const k = normals(d).length
      if (k >= 4 && halves(d).second.length > 0 && (best < 0 || k > normals(days[best]).length)) best = i
    })
    if (best < 0) break
    const { first, second } = halves(days[best])
    days[best] = first
    if (empty < best || days.slice(best + 1, empty).some(hasPinned)) {
      days[empty] = second
    } else {
      days.splice(empty, 1)
      days.splice(best + 1, 0, second)
    }
  }

  // 4. Paradas de paso: no cuentan para cap.stops, sí en minutos; máx. MAX_PASSING.
  for (const day of days) {
    const ns = normals(day)
    if (ns.length === 0) continue
    const route = orderStops(ns)
    let count = 0
    for (const p of passingExtras) {
      if (count >= MAX_PASSING) break
      if (taken.has(p.id) || p.stayMin > cap.minutes - usedMin(day)) continue
      let ok = ns.some(s => kmBetween(s.place, p) <= PASSING_KM)
      for (let i = 0; !ok && i + 1 < route.length; i++) {
        const a = route[i].place
        const b = route[i + 1].place
        ok = kmBetween(a, p) + kmBetween(p, b) - kmBetween(a, b) <= DETOUR_KM
      }
      if (!ok) continue
      taken.add(p.id)
      day.push({ place: p, suggested: true })
      count++
    }
  }

  // 5. Orden final con todas las paradas del día. Lo que es de noche (bares,
  // callejones de farolillos) va al final: no se visita a primera hora.
  const night = (s: Cell) => s.place.tastes.indexOf('noche') >= 0
  const nightLast = (route: Cell[]) => route.filter(s => !night(s)).concat(route.filter(night))
  // Lo quitado a mano ha ocupado su sitio durante todo el reparto y sale ahora:
  // el hueco se queda vacío y el resto del día no cambia.
  const real = (id: string) => !ghosts.has(id)
  return { days: days.map(d => nightLast(orderStops(d.filter(s => real(s.place.id))))), left: left.filter(p => real(p.id)) }
}

// Cuántas ciudades donde dormir admite un viaje: cada cambio de base cuesta medio
// día de traslado, así que sale a unos tres días por base (7 días: 2, 14 días: 5).
export function maxBasesFor(days: number): number {
  return Math.max(1, Math.floor((days + 1) / 3))
}

// Puntos que suma una ciudad por cada noche mínima recomendada (lo que vale un imprescindible)
const CITY_POINTS = 6

type Group = { base: string; places: CatalogPlace[]; excursions: { city: string; places: CatalogPlace[] }[] }

// Una ciudad del viaje (base o excursión) con los días que le tocan
type Unit = { city: string; places: CatalogPlace[]; excursion: boolean; days: number }

// Extras con los que se siembra una ciudad elegida en la que no se marcó nada
const SEEDS_PER_CITY = 2

// Platos por día: tres de comida y, aparte, dos caprichos (dulce o bebida)
export const MAX_PLATES = 3
export const MAX_TREATS = 2

// Borrador sin días. Los campos nuevos vacíos van como no enumerables para que un
// borrador vacío siga siendo, al compararlo, el mismo de siempre.
function emptyDraft(wishlist: CatalogPlace[], dishesLeft: CatalogDish[], needTotal: number, pinsIgnored: string[]): Draft {
  const out = { cities: [], days: [], wishlist } as unknown as Draft
  Object.defineProperties(out, {
    cityDays: { value: [], enumerable: false },
    dishesLeft: { value: dishesLeft, enumerable: dishesLeft.length > 0 },
    needTotal: { value: needTotal, enumerable: false },
    pinsIgnored: { value: pinsIgnored, enumerable: false },
    dropped: { value: [], enumerable: false },
  })
  return out
}

const isPlate = (d: CatalogDish) => d.kind === 'plato'
const eatCount = (day: DraftDay, like: CatalogDish) => day.eat.filter(x => isPlate(x) === isPlate(like)).length
const hasRoom = (day: DraftDay, d: CatalogDish) => day.city === d.city && eatCount(day, d) < (isPlate(d) ? MAX_PLATES : MAX_TREATS)
const byDishRank = (a: CatalogDish, b: CatalogDish) => a.rank - b.rank || cmpStr(a.slug, b.slug)

const uniqueDishes = (dishes: CatalogDish[]) => {
  const seen = new Set<string>()
  return dishes.filter(d => (seen.has(d.id) ? false : (seen.add(d.id), true))).sort(byDishRank)
}

// Completa los días con lo más típico de su ciudad que no se haya elegido, sin
// repetir. Cada plato va al día que menos tiene. Devuelve los ids puestos.
// Los rechazados ocupan primero su sitio y después se cambian uno a uno, en el
// orden en que se rechazaron: así decir que no a uno no mueve los demás.
function suggestDishes(days: DraftDay[], all: CatalogDish[], chosen: Set<string>, rejected: string[]): Set<string> {
  const candidates = uniqueDishes(all).filter(d => !chosen.has(d.id))
  const marked = new Set<string>()
  for (const d of candidates) {
    let best: DraftDay | null = null
    for (const day of days) {
      if (hasRoom(day, d) && (best === null || eatCount(day, d) < eatCount(best, d))) best = day
    }
    if (best === null) continue
    best.eat.push(d)
    marked.add(d.id)
  }
  const banned = new Set<string>()
  for (const id of rejected) {
    banned.add(id)
    if (!marked.has(id)) continue
    for (const day of days) {
      const i = day.eat.findIndex(x => x.id === id)
      if (i < 0) continue
      const next = candidates.find(c => !banned.has(c.id) && !marked.has(c.id) && c.city === day.city && isPlate(c) === isPlate(day.eat[i]))
      marked.delete(id)
      if (next) {
        day.eat[i] = next
        marked.add(next.id)
      } else day.eat.splice(i, 1)
    }
  }
  return marked
}

// Reparte los platos gustados entre los días de su ciudad, en vueltas: uno por
// día antes de repetir. Devuelve los que no caben o son de una ciudad sin días.
function placeDishes(days: DraftDay[], dishes: CatalogDish[]): CatalogDish[] {
  const pending = uniqueDishes(dishes)
  for (let placed = true; placed;) {
    placed = false
    for (const day of days) {
      const i = pending.findIndex(d => hasRoom(day, d))
      if (i < 0) continue
      day.eat.push(pending.splice(i, 1)[0])
      placed = true
    }
  }
  return pending
}

export function buildDraft(input: {
  liked: CatalogPlace[]; days: number; pace: Pace; startDate?: string | null; extras?: CatalogPlace[]
  cities?: string[]                      // ciudades elegidas por el usuario
  cityDays?: Record<string, number>      // días fijados a mano para una ciudad (base o excursión)
  excluded?: string[]                    // ids de lugares que no deben aparecer
  removed?: string[]                     // paradas quitadas a mano: dejan su hueco vacío, sin rellenarlo
  dishes?: CatalogDish[]                 // platos que le gustaron
  allDishes?: CatalogDish[]              // catálogo de platos: con él se completan los días
  rejectedDishes?: string[]              // ids de platos a no sugerir, en el orden en que se rechazaron
  pins?: Record<string, number>          // id de lugar → día dentro de su ciudad (desde 1)
}): Draft {
  const total = Math.floor(input.days)
  const dishes = input.dishes ?? []
  const pins = input.pins ?? {}
  const excluded = new Set(input.excluded ?? [])
  const ghosts = new Set((input.removed ?? []).filter(id => !excluded.has(id)))
  // Pins que no se han podido respetar; los de lugares excluidos no cuentan
  const ignoredPins = (honored: Set<string>) =>
    Object.keys(pins).filter(id => !excluded.has(id) && !ghosts.has(id) && !honored.has(id)).sort(cmpStr)

  // Sin días no hay nada que repartir
  if (!(total >= 1)) return emptyDraft([], dishes.slice(), 0, ignoredPins(new Set<string>()))

  let liked = input.liked.filter(p => !excluded.has(p.id))
  const extras = (input.extras ?? []).filter(p => !excluded.has(p.id))

  // Con ciudades elegidas: lo marcado fuera de ellas se guarda para otro viaje, y
  // una ciudad sin nada marcado arranca con sus mejores sugerencias.
  const wishlist: CatalogPlace[] = []
  const seedIds = new Set<string>()
  const chosen = input.cities ? new Set(input.cities) : null
  if (chosen) {
    wishlist.push(...liked.filter(p => !chosen.has(p.city)))
    liked = liked.filter(p => chosen.has(p.city))
    const likedCities = new Set(liked.map(p => p.city))
    for (const city of orderCities(Array.from(chosen))) {
      if (likedCities.has(city)) continue
      let count = 0
      for (const e of extras) {
        if (count >= SEEDS_PER_CITY) break
        if (e.city !== city || e.passing === true || seedIds.has(e.id)) continue
        seedIds.add(e.id)
        liked.push(e)
        count++
      }
    }
  }
  // Una sugerencia con día fijado cuenta como elegida. Se hace después de sembrar
  // para que fijar una sembrada no cambie las demás sugerencias de su ciudad.
  const pickedIds = new Set(input.liked.map(p => p.id))
  const late = new Set<string>()
  for (const e of extras) {
    if (!hasPin(pins, e.id) || pickedIds.has(e.id)) continue
    pickedIds.add(e.id)
    if (seedIds.has(e.id)) seedIds.delete(e.id)
    else if (chosen && !chosen.has(e.city)) wishlist.push(e)
    else { liked.push(e); late.add(e.id) }
  }
  // Las sugerencias sembradas no las eligió el usuario: no van a su wishlist
  const finishWishlist = () => wishlist.filter(p => !seedIds.has(p.id) && !ghosts.has(p.id)).sort(byRankThenSlug)
  if (liked.length === 0) return emptyDraft(finishWishlist(), dishes.slice(), total, ignoredPins(new Set<string>()))

  const byCity = new Map<string, CatalogPlace[]>()
  for (const p of liked) {
    const l = byCity.get(p.city) ?? []
    l.push(p)
    byCity.set(p.city, l)
  }
  const keys = orderCities(Array.from(byCity.keys()))

  // Extras: sin repetidos, sin los que ya eligió el usuario, y solo de ciudades
  // que ya están en el viaje por algún liked. Se conserva el orden de prioridad.
  const likedIds = new Set(liked.map(p => p.id))
  const seenExtra = new Set<string>()
  const normalExtras = new Map<string, CatalogPlace[]>()
  const passingExtras = new Map<string, CatalogPlace[]>()
  for (const e of extras) {
    if (likedIds.has(e.id) || seenExtra.has(e.id) || !byCity.has(e.city)) continue
    seenExtra.add(e.id)
    const target = e.passing === true ? passingExtras : normalExtras
    const l = target.get(e.city) ?? []
    l.push(e)
    target.set(e.city, l)
  }
  // Candidatos normales de una ciudad: tope de días que puede recibir
  const candidates = (city: string) => (byCity.get(city)?.length ?? 0) + (normalExtras.get(city)?.length ?? 0)
  const inTrip = new Set(keys)

  // Una ciudad con dayTripFrom cuya base está en el viaje es excursión. Si hay
  // varias bases posibles se usa la primera de la lista (Nara: Kioto antes que Osaka).
  const groups: Group[] = []
  const excursionOf = new Map<string, string>()
  for (const k of keys) {
    const base = cityOf(k)?.dayTripFrom?.find(b => inTrip.has(b))
    if (base) excursionOf.set(k, base)
  }
  for (const k of keys) {
    if (excursionOf.has(k)) continue
    groups.push({
      base: k,
      places: byCity.get(k)!,
      excursions: keys.filter(e => excursionOf.get(e) === k).map(e => ({ city: e, places: byCity.get(e)! })),
    })
  }

  const groupPlaces = (g: Group) => [...g.places, ...g.excursions.flatMap(e => e.places)]

  const groupCities = (g: Group) => [g.base, ...g.excursions.map(e => e.city)]
  const groupCap = (g: Group) => groupCities(g).reduce((s, c) => s + candidates(c), 0)
  // Días que pide una ciudad base para verse bien (Tokio y Kioto 3, Osaka 2, el
  // resto 1), sin pasar de lo que tiene para llenar. En apretado pide uno menos.
  const floorOf = (g: Group, tight: boolean) => {
    const want = cityOf(g.base)?.minNights ?? 1
    return Math.max(1, Math.min(tight ? want - 1 : want, groupCap(g)))
  }
  const sumFloors = (gs: Group[], tight: boolean) => gs.reduce((s, g) => s + floorOf(g, tight), 0)

  // Para decidir qué ciudad se cae cuenta lo elegido en ella (sin sus excursiones) y el peso de la propia
  // ciudad: con gustos parecidos se conserva antes Osaka que un pueblo de una noche.
  const keepScore = (g: Group) => sumScore(g.places) + (cityOf(g.base)?.minNights ?? 1) * CITY_POINTS

  // Un viaje no reparte un día suelto a cada ciudad: si los días no dan para lo
  // que pide cada una (ni en apretado), se caen las de menor puntuación total; en
  // empate, la más lejana en la ruta. Sus lugares van a la wishlist.
  let kept = groups
  const dropped: string[] = []
  const dropWorst = () => {
    const drop = kept
      .map((g, i) => ({ g, i, score: keepScore(g) }))
      .sort((a, b) => a.score - b.score || b.i - a.i)[0].g
    wishlist.push(...groupPlaces(drop))
    dropped.push(...groupCities(drop))
    kept = kept.filter(g => g !== drop)
  }

  // Lo que pide la ciudad base: completo (0), apretado (1) o un solo día (2)
  const baseWant = (g: Group, level: number) => (level >= 2 ? 1 : floorOf({ ...g, excursions: [] }, level === 1))
  let level = 0
  let groupFloor: (g: Group) => number

  if (chosen) {
    // Las ciudades elegidas a propósito solo se caen si no hay ni un día para
    // cada base y cada excursión.
    const units = () => kept.reduce((s, g) => s + 1 + g.excursions.length, 0)
    while (kept.length > 1 && units() > total) dropWorst()
    groupFloor = g => baseWant(g, level) + g.excursions.length
    while (level < 2 && kept.reduce((s, g) => s + groupFloor(g), 0) > total) level++
  } else {
    const maxBases = maxBasesFor(total)
    for (;;) {
      if (kept.length <= maxBases) {
        if (sumFloors(kept, false) <= total) break
        if (sumFloors(kept, true) <= total) { level = 1; break }
      }
      if (kept.length <= 1) { level = 1; break }
      dropWorst()
    }
    groupFloor = g => floorOf(g, level === 1)
  }

  const groupDays = allocateWithFloors(
    kept.map(g => sumStay(groupPlaces(g))),
    kept.map(groupCap),
    kept.map(g => Math.min(groupFloor(g), total)),
    total,
  )

  // Una excursión es de ida y vuelta en el día: solo recibe más de uno si lo
  // elegido allí no cabe en una jornada. La base conserva sus días mínimos.
  const dayMinutes = CAPACITY[input.pace].minutes
  const splitGroup = (units: Unit[], baseFloor: number, D: number) => allocateWithFloors(
    units.map(u => sumStay(u.places)),
    units.map(u => (u.excursion ? Math.min(candidates(u.city), Math.max(1, Math.ceil(sumStay(u.places) / dayMinutes))) : candidates(u.city))),
    units.map(u => (u.excursion ? 1 : baseFloor)),
    D,
  )

  // Qué ciudades entran en cada grupo y con cuántos días si no se fija nada
  const plans: Unit[][] = kept.map((g, gi) => {
    const D = groupDays[gi]
    // Cada excursión necesita al menos un día dentro de los de su base; si no caben
    // (la base conserva su día mínimo) se quedan las de más puntuación.
    const ex = [...g.excursions].sort((a, b) => sumScore(b.places) - sumScore(a.places) || byCityOrder(a.city, b.city))
    // La base conserva sus días mínimos: una excursión no se los quita. Salvo con
    // ciudades elegidas, donde antes cede la base que perder la excursión.
    const reserved = chosen ? Math.min(ex.length, D - 1) : 0
    const baseFloor = Math.max(1, Math.min(baseWant(g, level), D - reserved))
    const keepN = Math.max(0, Math.min(ex.length, D - baseFloor))
    for (const e of ex.slice(keepN)) {
      wishlist.push(...e.places)
      dropped.push(e.city)
    }
    const used = ex.slice(0, keepN).sort((a, b) => byCityOrder(a.city, b.city))

    const units: Unit[] = [{ city: g.base, places: g.places, excursion: false, days: 0 }, ...used.map(e => ({ ...e, excursion: true, days: 0 }))]
    splitGroup(units, baseFloor, D).forEach((d, i) => { units[i].days = d })
    return units
  })

  // Días fijados a mano. No cambian qué ciudades entran, solo cuántos días recibe
  // cada una.
  const allUnits = plans.reduce<Unit[]>((all, units) => all.concat(units), [])
  const fixed = new Map<string, number>()
  for (const u of allUnits) {
    const n = input.cityDays?.[u.city]
    if (typeof n === 'number' && n >= 1 && Math.floor(n) === n) fixed.set(u.city, n)
  }
  if (fixed.size > 0) applyFixed()

  function applyFixed() {
    const free = allUnits.filter(u => !fixed.has(u.city))
    const pinned = allUnits.filter(u => fixed.has(u.city))
    for (const u of pinned) u.days = fixed.get(u.city)!

    // Si no caben, se recorta de uno en uno el fijado más grande (empate: el
    // último en ruta), dejando al menos un día a cada ciudad.
    let sum = pinned.reduce((s, u) => s + u.days, 0)
    while (sum + free.length > total) {
      const big = pinned.reduce((m, u) => (u.days >= m.days ? u : m))
      if (big.days <= 1) break
      big.days -= 1
      sum -= 1
    }

    if (free.length === 0) {
      // Todo fijado y sobran días: a la base que más noches pide (empate: la primera)
      const nights = (u: Unit) => cityOf(u.city)?.minNights ?? 1
      const host = allUnits.filter(u => !u.excursion).reduce((m, u) => (nights(u) > nights(m) ? u : m))
      host.days += total - sum
      return
    }

    // Lo que queda se reparte entre las no fijadas con las reglas de siempre
    const open = kept
      .map((g, gi) => ({ g, units: plans[gi].filter(u => !fixed.has(u.city)) }))
      .filter(o => o.units.length > 0)
    const rest = total - sum
    const floorAt = (o: (typeof open)[number], lvl: number) => {
      const excursions = o.units.filter(u => u.excursion).length
      return (o.units.length > excursions ? baseWant(o.g, lvl) : 0) + excursions
    }
    let lvl = 0
    while (lvl < 2 && open.reduce((s, o) => s + floorAt(o, lvl), 0) > rest) lvl++
    const parts = allocateWithFloors(
      open.map(o => sumStay(o.units.reduce<CatalogPlace[]>((all, u) => all.concat(u.places), []))),
      open.map(o => o.units.reduce((s, u) => s + candidates(u.city), 0)),
      open.map(o => floorAt(o, lvl)),
      rest,
    )
    open.forEach((o, i) => {
      const excursions = o.units.filter(u => u.excursion).length
      const baseFloor = Math.max(1, Math.min(baseWant(o.g, lvl), parts[i] - excursions))
      splitGroup(o.units, baseFloor, parts[i]).forEach((d, k) => { o.units[k].days = d })
    })
  }

  const days: DraftDay[] = []
  const cities: { city: string; nights: number }[] = []
  const cityDays: DraftCity[] = []
  const pushDays = (city: string, lists: DraftStop[][], excursion: boolean) => {
    const name = cityOf(city)?.name ?? city
    for (const list of lists) {
      // El título solo mira las paradas normales, no las de paso
      const normal = list.filter(s => s.place.passing !== true).map(s => s.place)
      const areas = new Set(normal.map(p => p.area))
      const common = normal.length > 0 && areas.size === 1 ? normal[0].area : null
      const title = excursion ? `Excursión a ${name}` : common ? `${name} · ${common}` : name
      const number = days.length + 1
      days.push({
        number,
        date: input.startDate ? addDays(input.startDate, number - 1) : null,
        city,
        title,
        stops: list.map(s => (seedIds.has(s.place.id) ? { place: s.place, suggested: true } : s)),
        eat: [],
      })
    }
  }

  const honored = new Set<string>()
  plans.forEach((units, gi) => {
    const base = kept[gi].base
    for (const u of units) {
      const planWith = (n: number) =>
        planCity(u.places, normalExtras.get(u.city) ?? [], passingExtras.get(u.city) ?? [], n, input.pace, pins, late, ghosts)
      // Lo elegido por el usuario que no cabe (las sembradas no cuentan)
      const chosenLeft = (list: CatalogPlace[]) => list.filter(p => !seedIds.has(p.id))
      const plan = planWith(u.days)
      wishlist.push(...plan.left)
      for (const p of u.places) if (pinFits(pins, p.id, u.days)) honored.add(p.id)
      const left = chosenLeft(plan.left).sort(byRankThenSlug)
      let needDays = 0
      if (left.length > 0) {
        needDays = 1
        while (needDays < MAX_NEED_DAYS && chosenLeft(planWith(u.days + needDays).left).length > 0) needDays++
      }
      pushDays(u.city, plan.days, u.excursion)
      cityDays.push({
        city: u.city, days: u.days, excursion: u.excursion, base: u.excursion ? base : null,
        fixed: fixed.has(u.city), canAdd: false, canRemoveDay: u.days > 1,
        left, needDays, dishesLeft: [],
      })
    }

    // La última ciudad tiene una noche menos: el último día se vuelve a casa
    const D = units.reduce((s, u) => s + u.days, 0)
    const last = gi === kept.length - 1
    cities.push({ city: base, nights: last ? Math.max(0, D - 1) : D })
  })

  // Solo se puede sumar un día si hay otra ciudad de donde quitarlo
  for (const c of cityDays) c.canAdd = cityDays.some(o => o !== c && o.days > 1)

  const dishesLeft = placeDishes(days, dishes)
  for (const c of cityDays) c.dishesLeft = dishesLeft.filter(d => d.city === c.city)
  const suggested = suggestDishes(days, input.allDishes ?? [], new Set(dishes.map(d => d.id)), input.rejectedDishes ?? [])
  for (const day of days) {
    // La comida antes que los caprichos; dentro de cada grupo, el orden de llegada
    day.eat.sort((a, b) => Number(!isPlate(a)) - Number(!isPlate(b)))
    const marked = day.eat.filter(d => suggested.has(d.id)).map(d => d.id)
    if (marked.length > 0) day.eatSuggested = marked
  }
  // Una ciudad elegida que se quedó fuera vuelve a entrar con un día más de viaje
  const needTotal = cityDays.reduce((s, c) => s + c.needDays, days.length) + (chosen ? dropped.length : 0)
  return {
    cities, days, wishlist: finishWishlist(), cityDays, dishesLeft, needTotal, pinsIgnored: ignoredPins(honored),
    dropped: orderCities(dropped),
  }
}
