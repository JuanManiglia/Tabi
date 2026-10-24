// Comparar versiones (Ronda S7) — lógica PURA, sin red ni UI.
//
// Empareja los días y las paradas del viaje actual con un JSON de "Exportar",
// calcula las cifras de cada versión con el motor de tiempos del itinerario
// (lib/trips/schedule.ts, SOLO aproximado en las dos: peras con peras) y arma el
// plan para aplicar un día entero o paradas sueltas SIN borrar nada (lo que sale
// del día va a la Lista de deseos).

import { type Place, type DayWithPlaces } from './places'
import { type TravelMode, TRAVEL_MODE_CONFIG } from './routes'
import { type PlaceExport, type TripExportData } from './export'
import {
  buildApproxDurations, estimateArrivals, computeDaySummary, haversineKm, parseHM,
  DEFAULT_TRAVEL_MIN, type DaySummary,
} from './schedule'

// ─── Emparejar días ───────────────────────────────────────────────────────────

export type ProposalDay = TripExportData['days'][number]

export interface DayPair {
  dayId: string
  dayNumber: number
  date: string | null
  /** Override de horario del día actual (null = hereda el del viaje). */
  dayStartMin: number | null
  dayEndMin: number | null
  current: Place[]
  /** null = el JSON no trae ese día. */
  proposed: PlaceExport[] | null
  proposedDay: ProposalDay | null
}

/**
 * Cruza los días del viaje con los del JSON: por fecha; si el JSON no trae
 * fechas (o el día no tiene), por número de día. Un día del JSON se usa una
 * sola vez.
 */
export function matchDays(current: DayWithPlaces[], proposal: ProposalDay[]): DayPair[] {
  const byDate = new Map<string, ProposalDay>()
  const byNumber = new Map<number, ProposalDay>()
  for (const d of proposal) {
    if (d.date && !byDate.has(d.date)) byDate.set(d.date, d)
    if (!byNumber.has(d.day_number)) byNumber.set(d.day_number, d)
  }
  const used = new Set<ProposalDay>()
  return current.map(day => {
    let match: ProposalDay | null = null
    const viaDate = day.date ? byDate.get(day.date) : undefined
    if (viaDate && !used.has(viaDate)) match = viaDate
    if (!match) {
      // Número solo si alguno de los dos lado no trae fecha: dos fechas distintas
      // son dos días distintos aunque compartan número.
      const viaNum = byNumber.get(day.day_number)
      if (viaNum && !used.has(viaNum) && (!viaNum.date || !day.date)) match = viaNum
    }
    if (match) used.add(match)
    return {
      dayId: day.id,
      dayNumber: day.day_number,
      date: day.date,
      dayStartMin: day.day_start_min ?? null,
      dayEndMin: day.day_end_min ?? null,
      current: day.places,
      proposed: match ? match.places : null,
      proposedDay: match,
    }
  })
}

// ─── Emparejar paradas ────────────────────────────────────────────────────────

export interface PlaceLike {
  title: string
  lat: number | null
  lng: number | null
  google_place_id: string | null
}

function normTitle(t: string): string {
  return t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9぀-ヿ一-鿿]+/g, ' ')
    .trim()
}

/** Llave de coincidencia: place_id de Google si hay; si no, título normalizado +
 *  coordenadas redondeadas a 3 decimales (~110 m). */
export function placeKey(p: PlaceLike): string {
  if (p.google_place_id) return `g:${p.google_place_id}`
  return titleKey(p)
}

function titleKey(p: PlaceLike): string {
  const t = normTitle(p.title)
  if (p.lat == null || p.lng == null) return `t:${t}`
  return `t:${t}|${p.lat.toFixed(3)},${p.lng.toFixed(3)}`
}

export type MatchStatus = 'same' | 'moved' | 'only-proposed' | 'only-current'

export interface ProposedMatch {
  status: 'same' | 'moved' | 'only-proposed'
  currentId?: string
  /** Posición (0-based) que ocupa en tu versión; solo si coincide. */
  fromIndex?: number
  toIndex: number
}

export interface CurrentMatch {
  status: 'same' | 'moved' | 'only-current'
  /** Índice de la propuesta con la que coincide; solo si coincide. */
  proposedIndex?: number
  fromIndex: number
  /** Posición (0-based) que ocupa en el JSON; solo si coincide. */
  toIndex?: number
}

/** Posiciones de la subsecuencia creciente más larga de `seq` (índices en seq). */
function longestIncreasing(seq: number[]): Set<number> {
  const n = seq.length
  if (n === 0) return new Set()
  const tails: number[] = []   // índice en seq del último elemento de cada longitud
  const prev: number[] = new Array(n).fill(-1)
  for (let i = 0; i < n; i++) {
    let lo = 0, hi = tails.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (seq[tails[mid]] < seq[i]) lo = mid + 1; else hi = mid
    }
    if (lo > 0) prev[i] = tails[lo - 1]
    tails[lo] = i
  }
  const out = new Set<number>()
  for (let k = tails[tails.length - 1]; k !== -1; k = prev[k]) out.add(k)
  return out
}

/**
 * Empareja paradas de tu versión con las del JSON. Dos pasadas: primero por
 * `placeKey` (place_id de Google, o título + coords); luego, con lo que sobra,
 * por título + coords aunque uno tenga place_id y el otro no, y por título solo
 * si a alguno le faltan coordenadas. Cada parada se empareja una sola vez.
 *
 * "Movida" = no pertenece a la subsecuencia de coincidencias que ya van en el
 * mismo orden relativo (la que menos paradas mueve). Así, si una sola parada
 * salta de sitio, es esa la que se marca y no todas las que se desplazan.
 */
export function matchPlaces(
  current: Array<PlaceLike & { id: string }>,
  proposed: PlaceLike[],
): { proposed: ProposedMatch[]; current: CurrentMatch[] } {
  const pairs: Array<[number, number]> = [] // [índice actual, índice propuesto]
  const curUsed = new Set<number>()
  const propUsed = new Set<number>()

  const pass = (keyOf: (p: PlaceLike) => string, ok?: (c: PlaceLike, p: PlaceLike) => boolean) => {
    const buckets = new Map<string, number[]>()
    current.forEach((c, i) => {
      if (curUsed.has(i)) return
      const k = keyOf(c)
      const list = buckets.get(k)
      if (list) list.push(i); else buckets.set(k, [i])
    })
    proposed.forEach((p, j) => {
      if (propUsed.has(j)) return
      const list = buckets.get(keyOf(p))
      const i = list?.find(x => !curUsed.has(x) && (!ok || ok(current[x], p)))
      if (i == null) return
      curUsed.add(i); propUsed.add(j); pairs.push([i, j])
    })
  }

  pass(placeKey)
  pass(titleKey)
  // Último recurso: mismo título y a alguno le faltan coords.
  pass(p => `n:${normTitle(p.title)}`, (c, p) => c.lat == null || c.lng == null || p.lat == null || p.lng == null)

  // Subsecuencia que conserva el orden: se recorren las parejas por orden actual
  // y se mira su índice en el JSON.
  pairs.sort((a, b) => a[0] - b[0])
  const stable = longestIncreasing(pairs.map(p => p[1]))

  const proposedOut: ProposedMatch[] = proposed.map((_, j) => ({ status: 'only-proposed' as const, toIndex: j }))
  const currentOut: CurrentMatch[] = current.map((_, i) => ({ status: 'only-current' as const, fromIndex: i }))
  pairs.forEach(([i, j], k) => {
    const status = stable.has(k) ? 'same' : 'moved'
    proposedOut[j] = { status, currentId: current[i].id, fromIndex: i, toIndex: j }
    currentOut[i] = { status, proposedIndex: j, fromIndex: i, toIndex: j }
  })
  return { proposed: proposedOut, current: currentOut }
}

/** ¿Hay alguna diferencia entre las dos versiones del día? (orden, entradas o salidas) */
export function dayHasDifferences(current: Array<PlaceLike & { id: string }>, proposed: PlaceExport[] | null): boolean {
  if (!proposed) return false
  if (current.length !== proposed.length) return true
  const m = matchPlaces(current, proposed)
  return m.proposed.some(x => x.status !== 'same')
}

// ─── Cifras por día (motor de tiempos) ────────────────────────────────────────

export type MetricPlace = Pick<Place, 'id' | 'title' | 'category' | 'start_time' | 'duration_min' | 'lat' | 'lng' | 'next_mode'>

export interface DayMetricsOpts {
  /** Modo por tramo `${fromId}-${toId}`; si falta, el `next_mode` de la parada
   *  de origen; si tampoco, a pie. */
  segmentModes?: Record<string, TravelMode>
  /** Inicio y fin efectivos del día (min desde medianoche). */
  dayStartMin?: number
  dayEndMin?: number
}

export interface SegmentInfo { key: string; fromId: string; toId: string; min: number; mode: TravelMode }

export interface DayMetrics {
  stops: number
  /** Suma de trayectos (a pie + transporte). */
  trekMin: number
  walkMin: number
  transitMin: number
  km: number
  /** Fin estimado del día (min desde medianoche); null si no se pudo anclar. */
  endMin: number | null
  /** Paradas que desbordan el fin del día + paradas con hora fija a las que no se llega. */
  warnings: number
  /** Hora estimada de llegada por parada (solo las SIN hora fija). */
  arrivals: Record<string, number>
  segments: SegmentInfo[]
  summary: DaySummary
}

const VALID_MODES = new Set<string>(TRAVEL_MODE_CONFIG.map(c => c.id))

/** Tramos a pie o en bici cuentan como "a pie"; el resto, como transporte. */
export function isWalkMode(mode: TravelMode): boolean {
  return mode === 'WALKING' || mode === 'BICYCLING'
}

export function dayMetrics(places: MetricPlace[], opts: DayMetricsOpts = {}): DayMetrics {
  const modes: Record<string, TravelMode> = {}
  for (let i = 0; i < places.length - 1; i++) {
    const key = `${places[i].id}-${places[i + 1].id}`
    const own = places[i].next_mode
    modes[key] = opts.segmentModes?.[key] ?? (own && VALID_MODES.has(own) ? (own as TravelMode) : 'WALKING')
  }
  // Solo aproximado, igual en las dos versiones (sin Directions ni cierres).
  const durations = buildApproxDurations(places, modes)
  const est = estimateArrivals(places, durations, { defaultStartMin: opts.dayStartMin, dayEndMin: opts.dayEndMin })
  const summary = computeDaySummary(places, durations, est.arrivals)

  const segments: SegmentInfo[] = []
  let walkMin = 0, transitMin = 0, km = 0
  for (let i = 0; i < places.length - 1; i++) {
    const a = places[i], b = places[i + 1]
    const key = `${a.id}-${b.id}`
    const min = durations[key] ?? DEFAULT_TRAVEL_MIN
    const mode = modes[key]
    segments.push({ key, fromId: a.id, toId: b.id, min, mode })
    if (isWalkMode(mode)) walkMin += min; else transitMin += min
    if (a.lat != null && a.lng != null && b.lat != null && b.lng != null) {
      km += haversineKm({ lat: a.lat, lng: a.lng }, { lat: b.lat, lng: b.lng })
    }
  }
  return {
    stops: places.length,
    trekMin: summary.totalTrekMin,
    walkMin,
    transitMin,
    km: Math.round(km * 10) / 10,
    endMin: summary.endMin,
    warnings: est.overflowIds.size + Object.keys(est.lateFixed).length,
    arrivals: est.arrivals,
    segments,
    summary,
  }
}

export interface MetricDelta {
  /** Valor de la otra versión (la del JSON). */
  value: number | null
  /** otra − base; null si falta alguno de los dos. */
  delta: number | null
  /** true = mejora, false = empeora, null = neutro o sin cambio. */
  better: boolean | null
}

function delta(base: number | null, other: number | null, lowerIsBetter: boolean | null, eps = 0): MetricDelta {
  if (base == null || other == null) return { value: other, delta: null, better: null }
  const raw = other - base
  const d = Math.abs(raw) <= eps ? 0 : Math.round(raw * 10) / 10
  const better = d === 0 || lowerIsBetter == null ? null : (lowerIsBetter ? d < 0 : d > 0)
  return { value: other, delta: d, better }
}

/** Diferencias de la otra versión respecto a la base. Menos trayecto, km y
 *  avisos es mejor; terminar antes es mejor; el nº de paradas es neutro. */
export type DayDeltas = ReturnType<typeof deltas>

export function deltas(base: DayMetrics, other: DayMetrics) {
  return {
    stops: delta(base.stops, other.stops, null),
    trekMin: delta(base.trekMin, other.trekMin, true),
    km: delta(base.km, other.km, true, 0.05),
    endMin: delta(base.endMin, other.endMin, true),
    warnings: delta(base.warnings, other.warnings, true),
  }
}

// ─── Plan de aplicación ───────────────────────────────────────────────────────

export interface DaySelection {
  /** Índices (en la propuesta) de las paradas del JSON que se traen. */
  take: number[]
  /** Ids de las paradas de tu versión que salen del día (van a deseos). */
  remove: string[]
}

export interface DayPlan {
  /** Paradas de tu versión que se quedan en el día con un nuevo orden. */
  keep: Array<{ id: string; sortOrder: number }>
  /** Paradas del JSON que se crean (o, si ya estaban en deseos, se mueven). */
  add: Array<{ proposed: PlaceExport; proposedIndex: number; sortOrder: number }>
  /** Paradas que salen del día sin borrarse. */
  toWishlist: string[]
  /** Día resultante, en orden — para la previsualización "Después: …". */
  final: Array<{ currentId?: string; proposedIndex?: number }>
}

/** Selección de "Usar esta versión del día": todo el JSON y todo lo que sobra. */
export function fullSelection(
  current: Array<PlaceLike & { id: string }>,
  proposed: PlaceExport[],
): DaySelection {
  const m = matchPlaces(current, proposed)
  return {
    take: proposed.map((_, j) => j),
    remove: m.current.flatMap((c, i) => (c.status === 'only-current' ? [current[i].id] : [])),
  }
}

/** n valores crecientes estrictamente entre lo y hi (null = abierto). */
function spread(lo: number | null, hi: number | null, n: number): number[] {
  const out: number[] = []
  for (let k = 1; k <= n; k++) {
    if (lo != null && hi != null) out.push(lo + ((hi - lo) * k) / (n + 1))
    else if (lo != null) out.push(lo + k)
    else if (hi != null) out.push(hi - (n - k + 1))
    else out.push(k)
  }
  return out
}

/**
 * Plan para aplicar al día. Orden final: el del JSON para lo que se trae; cada
 * parada traída se coloca justo tras la anterior (en el JSON) que esté en el
 * día, o al principio si no hay ninguna. Lo de tu versión que ni se trae ni se
 * quita conserva su sitio y su `sort_order`; el resto recibe `sort_order`
 * fraccionales entre vecinos, sin colisiones. Nunca se borra nada.
 */
export function buildDayPlan(
  current: Place[],
  proposed: PlaceExport[],
  selection: DaySelection,
): DayPlan {
  const match = matchPlaces(current, proposed)
  const take = new Set(selection.take.filter(j => j >= 0 && j < proposed.length))
  const curById = new Map(current.map((c, i) => [c.id, i]))

  // Paradas de tu versión emparejadas con una propuesta traída: se recolocan.
  const reposition = new Set<string>()
  for (const j of Array.from(take)) { const id = match.proposed[j].currentId; if (id) reposition.add(id) }

  const removed = new Set(selection.remove.filter(id => curById.has(id) && !reposition.has(id)))

  // Lista de partida: lo de tu versión que se queda quieto, en su orden.
  type Item = { currentId?: string; proposedIndex?: number; fixed: boolean }
  const list: Item[] = current
    .filter(c => !removed.has(c.id) && !reposition.has(c.id))
    .map(c => ({ currentId: c.id, fixed: true }))

  // Qué elemento de la lista representa cada propuesta (para anclar a la anterior).
  const itemOfProposal = new Map<number, Item>()
  match.proposed.forEach((m, j) => {
    if (m.currentId && !reposition.has(m.currentId)) {
      const it = list.find(x => x.currentId === m.currentId)
      if (it) itemOfProposal.set(j, it)
    }
  })

  for (let j = 0; j < proposed.length; j++) {
    if (!take.has(j)) continue
    const m = match.proposed[j]
    const item: Item = m.currentId ? { currentId: m.currentId, fixed: false } : { proposedIndex: j, fixed: false }
    let at = 0
    for (let k = j - 1; k >= 0; k--) {
      const anchor = itemOfProposal.get(k)
      const idx = anchor ? list.indexOf(anchor) : -1
      if (idx >= 0) { at = idx + 1; break }
    }
    list.splice(at, 0, item)
    itemOfProposal.set(j, item)
  }

  // sort_order: los quietos conservan el suyo; los demás, repartidos entre vecinos.
  const sortOf = new Map<Item, number>()
  const orderOf = (id: string) => current[curById.get(id)!].sort_order
  let run: Item[] = []
  let lo: number | null = null
  const flush = (hi: number | null) => {
    spread(lo, hi, run.length).forEach((v, k) => sortOf.set(run[k], v))
    run = []
  }
  for (const it of list) {
    if (it.fixed) {
      const own = orderOf(it.currentId!)
      flush(own)
      sortOf.set(it, own)
      lo = own
    } else {
      run.push(it)
    }
  }
  flush(null)

  const keep: DayPlan['keep'] = []
  const add: DayPlan['add'] = []
  for (const it of list) {
    if (it.fixed) continue
    const sortOrder = sortOf.get(it)!
    if (it.currentId) keep.push({ id: it.currentId, sortOrder })
    else add.push({ proposed: proposed[it.proposedIndex!], proposedIndex: it.proposedIndex!, sortOrder })
  }

  return {
    keep,
    add,
    toWishlist: Array.from(removed),
    final: list.map(it => ({ currentId: it.currentId, proposedIndex: it.proposedIndex })),
  }
}

const VALID_CATEGORIES = new Set<string>([
  'attraction', 'nature', 'food', 'hotel', 'transport', 'event', 'shopping', 'nightlife', 'sport', 'wellness', 'custom',
])

/** Parada del JSON → Place para pintarla con los mismos componentes. */
export function proposalToPlace(p: PlaceExport, index: number, dayId: string, tripId: string): Place {
  return {
    id: `json-${dayId}-${index}`,
    trip_id: tripId,
    trip_day_id: dayId,
    title: p.title,
    category: VALID_CATEGORIES.has(p.category) ? (p.category as Place['category']) : 'custom',
    notes: p.notes ?? null,
    address: p.address ?? null,
    lat: p.lat ?? null,
    lng: p.lng ?? null,
    google_place_id: p.google_place_id ?? null,
    photo_url: p.photo_url ?? null,
    start_time: p.start_time ?? null,
    end_time: p.end_time ?? null,
    duration_min: p.duration_min ?? null,
    duration_source: p.duration_source ?? null,
    cost: p.cost ?? null,
    is_shared: p.is_shared ?? false,
    split_count: p.split_count ?? 1,
    segment_note: p.segment_note ?? null,
    sort_order: index + 1,
    starred: p.starred ?? false,
    next_mode: p.next_mode ?? null,
    paid_by: null,
  }
}

/** Hora fija de una parada en min, o null. */
export function fixedMinOf(p: Pick<Place, 'start_time'>): number | null {
  return parseHM(p.start_time)
}

/**
 * Entre las paradas nuevas de un plan, las que ya existen como deseo (mismo
 * `placeKey`): se mueven al día en vez de duplicarse. Devuelve proposedIndex →
 * id del deseo. Cada deseo se usa una sola vez.
 */
export function matchWishlist(
  add: DayPlan['add'],
  wishlist: Array<PlaceLike & { id: string }>,
): Map<number, string> {
  const out = new Map<number, string>()
  const used = new Set<string>()
  for (const a of add) {
    const k = placeKey(a.proposed)
    const w = wishlist.find(x => !used.has(x.id) && (placeKey(x) === k || titleKey(x) === titleKey(a.proposed)))
    if (w) { used.add(w.id); out.set(a.proposedIndex, w.id) }
  }
  return out
}

// ─── Paradas del JSON sin ubicación ───────────────────────────────────────────

/** Máximo de búsquedas por llamada: cada una gasta cuota de mapas mientras se localiza. */
export const MAX_GEOCODE_PER_CALL = 40

export interface MissingCoords { d: number; p: number; title: string }

/** Paradas de los días del JSON sin coordenadas (hay que geocodificarlas para mapa y cifras). */
export function placesMissingCoords(data: Pick<TripExportData, 'days'>): MissingCoords[] {
  const out: MissingCoords[] = []
  data.days.forEach((day, d) => day.places.forEach((pl, p) => {
    if (pl.lat == null || pl.lng == null) out.push({ d, p, title: pl.title })
  }))
  return out
}

export interface GeocodedHit { d: number; p: number; lat: number; lng: number; placeId: string | null; address: string | null }

/** Copia del JSON con las ubicaciones encontradas aplicadas (sin tocar el original). */
export function withGeocoded<T extends Pick<TripExportData, 'days'>>(data: T, hits: GeocodedHit[]): T {
  const byDay = new Map<number, GeocodedHit[]>()
  for (const h of hits) byDay.set(h.d, [...(byDay.get(h.d) ?? []), h])
  return {
    ...data,
    days: data.days.map((day, d) => {
      const dayHits = byDay.get(d)
      if (!dayHits) return day
      return {
        ...day,
        places: day.places.map((pl, p) => {
          const h = dayHits.find(x => x.p === p)
          if (!h) return pl
          return {
            ...pl, lat: h.lat, lng: h.lng,
            google_place_id: pl.google_place_id ?? h.placeId,
            address: pl.address ?? h.address,
          }
        }),
      }
    }),
  }
}

// ─── Restaurar una versión del día ────────────────────────────────────────────

export interface SnapshotRow { id: string; sort_order: number; [key: string]: unknown }

export interface RestorePlan {
  /** Filas de la foto que siguen existiendo: vuelven al día con su sort_order. */
  relink: Array<{ id: string; sortOrder: number }>
  /** Filas de la foto que ya no existen: se reinsertan desde el jsonb. */
  reinsert: SnapshotRow[]
  /** Paradas del día actual que no estaban en la foto: pasan a deseos. */
  toWishlist: string[]
}

/**
 * Plan para volver a una foto del día. `existingIds` = ids de la foto que hoy
 * siguen en la tabla de paradas (en este día, en deseos o en otro día).
 * Nunca borra: lo que sobra va a la Lista de deseos.
 */
export function buildRestorePlan(
  snapshot: SnapshotRow[],
  currentDay: Array<{ id: string }>,
  existingIds: Set<string>,
): RestorePlan {
  const inSnapshot = new Set(snapshot.map(r => r.id))
  return {
    relink: snapshot.filter(r => existingIds.has(r.id)).map(r => ({ id: r.id, sortOrder: r.sort_order })),
    reinsert: snapshot.filter(r => !existingIds.has(r.id)),
    toWishlist: currentDay.filter(c => !inSnapshot.has(c.id)).map(c => c.id),
  }
}
