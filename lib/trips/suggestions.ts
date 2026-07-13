// Sugerencias contextuales del itinerario (estilo Wanderlog): detectar noches
// sin alojamiento y tramos largos sin transporte. Lógica pura, sin red ni UI.

import { type Accommodation } from './accommodations'
import { type DayWithPlaces, type Place } from './places'
import { type Flight } from './flights'

// ─── Fechas ───────────────────────────────────────────────────────────────────

function addDays(iso: string, n: number): string {
  const d = new Date(iso + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** Todas las fechas [start, end) — las noches del viaje (el último día te vas). */
function nightsBetween(start: string, end: string): string[] {
  const out: string[] = []
  let cur = start
  let guard = 0
  while (cur < end && guard++ < 400) { out.push(cur); cur = addDays(cur, 1) }
  return out
}

// ─── Alojamiento faltante ──────────────────────────────────────────────────────

export type LodgingGap = { start: string; end: string; nights: number }

function coversNight(a: Accommodation, night: string): boolean {
  return a.check_in_date <= night && night < a.check_out_date
}

/**
 * Rangos de noches consecutivas SIN alojamiento entre start_date y end_date.
 * `end` de cada rango es la fecha de check-out que resolvería el hueco (noche
 * siguiente a la última descubierta), como muestra Wanderlog ("nov 1-5").
 */
export function missingLodgingRanges(
  start: string | null, end: string | null, accommodations: Accommodation[],
): LodgingGap[] {
  if (!start || !end || start >= end) return []
  const gaps: LodgingGap[] = []
  let run: string[] = []
  const flush = () => {
    if (run.length === 0) return
    gaps.push({ start: run[0], end: addDays(run[run.length - 1], 1), nights: run.length })
    run = []
  }
  for (const night of nightsBetween(start, end)) {
    if (accommodations.some(a => coversNight(a, night))) flush()
    else run.push(night)
  }
  flush()
  return gaps
}

// ─── Tramos largos sin transporte ──────────────────────────────────────────────

export type LongLeg = { fromTitle: string; toTitle: string; km: number; date: string | null; toDayId: string }

const LONG_LEG_KM = 120 // por encima de esto es cambio de ciudad, no una parada más

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371, toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat), dLng = toRad(b.lng - a.lng)
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(s))
}

/**
 * Saltos >120 km entre paradas consecutivas del itinerario que NO tienen un
 * transporte (vuelo/tren/bus) registrado en esa fecha — candidatos a "añade
 * un transporte para este trayecto". `toDayId` es el día de LLEGADA (donde
 * apareces en la nueva ciudad), que es donde se muestra la sugerencia.
 */
export function longLegs(itinerary: DayWithPlaces[], items: Record<string, Place[]>, flights: Flight[]): LongLeg[] {
  // Secuencia global de paradas ubicadas, en orden de día y sort_order.
  const seq: Array<{ p: Place; date: string | null; dayId: string }> = []
  for (const day of itinerary) {
    const places = [...(items[day.id] ?? [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
    for (const p of places) if (p.lat != null && p.lng != null) seq.push({ p, date: day.date, dayId: day.id })
  }

  const flightDates = new Set(
    flights.flatMap(f => [f.departure_date, f.arrival_date]).filter(Boolean) as string[],
  )

  const out: LongLeg[] = []
  for (let i = 1; i < seq.length; i++) {
    const from = seq[i - 1], to = seq[i]
    const km = haversineKm({ lat: from.p.lat!, lng: from.p.lng! }, { lat: to.p.lat!, lng: to.p.lng! })
    if (km < LONG_LEG_KM) continue
    // ¿Ya hay transporte en la fecha de origen o destino? → asumimos cubierto.
    if ((from.date && flightDates.has(from.date)) || (to.date && flightDates.has(to.date))) continue
    out.push({ fromTitle: from.p.title, toTitle: to.p.title, km: Math.round(km), date: to.date, toDayId: to.dayId })
  }
  return out
}

// ─── Alojamiento POR ZONA (una sugerencia por ciudad, no una global) ────────────

export type TripDestination = { city: string; country: string; lat: number | null; lng: number | null }

export type LodgingZoneGap = { dayId: string; city: string | null; range: string; nights: number }

/** Ciudad (destino del viaje) más cercana a un punto, o null. */
function nearestCity(lat: number, lng: number, dests: TripDestination[]): string | null {
  let best: string | null = null
  let bestKm = Infinity
  for (const d of dests) {
    if (d.lat == null || d.lng == null || !d.city) continue
    const km = haversineKm({ lat, lng }, { lat: d.lat, lng: d.lng })
    if (km < bestKm) { bestKm = km; best = d.city }
  }
  return best
}

/**
 * Huecos de alojamiento AGRUPADOS POR ZONA/CIUDAD. Cada día se asigna a la
 * ciudad del viaje más cercana a su primera parada (los días sin paradas
 * heredan la del anterior). Días consecutivos en la misma ciudad forman una
 * zona; si a una zona le faltan noches de hotel, sale UN aviso con el nombre de
 * la ciudad, en su primer día. Así un viaje multi-ciudad sin hoteles genera
 * "falta hotel en Tokio", "…en Hiroshima", etc., no un único banner global.
 */
export function lodgingByZone(
  end: string | null,
  itinerary: DayWithPlaces[], items: Record<string, Place[]>,
  accommodations: Accommodation[], destinations: TripDestination[],
): LodgingZoneGap[] {
  // 1. Ciudad de cada día (hereda del anterior si el día no tiene paradas).
  const cityOf: Array<string | null> = []
  let last: string | null = null
  for (const day of itinerary) {
    const first = (items[day.id] ?? []).find(p => p.lat != null && p.lng != null)
    let city = first ? nearestCity(first.lat!, first.lng!, destinations) : null
    if (city) last = city; else city = last
    cityOf.push(city)
  }

  // 2. Agrupar días consecutivos con la misma ciudad en zonas.
  type Zone = { dayIds: string[]; dates: string[]; city: string | null }
  const zones: Zone[] = []
  itinerary.forEach((day, i) => {
    const city = cityOf[i]
    const prev = zones[zones.length - 1]
    if (prev && prev.city === city) {
      prev.dayIds.push(day.id)
      if (day.date) prev.dates.push(day.date)
    } else {
      zones.push({ dayIds: [day.id], dates: day.date ? [day.date] : [], city })
    }
  })

  // 3. Noches sin hotel por zona (excluye la fecha de fin del viaje: te vas).
  const out: LodgingZoneGap[] = []
  for (const z of zones) {
    const nights = z.dates.filter(d => (!end || d < end) && !accommodations.some(a => coversNight(a, d)))
    if (nights.length === 0) continue
    const range = formatNightRange({ start: nights[0], end: addDays(nights[nights.length - 1], 1), nights: nights.length })
    out.push({ dayId: z.dayIds[0], city: z.city, range, nights: nights.length })
  }
  return out
}

// ─── Agrupación por día (los banners van EN su día, no todos arriba) ────────────

export type DaySuggestion =
  | { kind: 'lodging'; nights: number; range: string; city: string | null }
  | { kind: 'transport'; fromTitle: string; toTitle: string; km: number }

/**
 * Mapa dayId → sugerencias que se muestran en ese día. Alojamiento agrupado por
 * ciudad (lodgingByZone); transporte en el día donde llegas a la nueva ciudad.
 */
export function suggestionsByDay(
  end: string | null,
  itinerary: DayWithPlaces[], items: Record<string, Place[]>,
  accommodations: Accommodation[], flights: Flight[], destinations: TripDestination[],
): Record<string, DaySuggestion[]> {
  const byDay: Record<string, DaySuggestion[]> = {}
  const push = (dayId: string, s: DaySuggestion) => { (byDay[dayId] ??= []).push(s) }

  for (const gap of lodgingByZone(end, itinerary, items, accommodations, destinations)) {
    push(gap.dayId, { kind: 'lodging', nights: gap.nights, range: gap.range, city: gap.city })
  }
  for (const leg of longLegs(itinerary, items, flights)) {
    push(leg.toDayId, { kind: 'transport', fromTitle: leg.fromTitle, toTitle: leg.toTitle, km: leg.km })
  }

  return byDay
}

// ─── Formato ───────────────────────────────────────────────────────────────────

export function formatNightRange(gap: LodgingGap): string {
  const opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }
  const a = new Date(gap.start + 'T00:00:00').toLocaleDateString('es-ES', opts)
  const b = new Date(gap.end + 'T00:00:00').toLocaleDateString('es-ES', opts)
  return `${a} – ${b}`
}
