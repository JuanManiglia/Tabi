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

// ─── Agrupación por día (los banners van EN su día, no todos arriba) ────────────

export type DaySuggestion =
  | { kind: 'lodging'; nights: number; range: string }
  | { kind: 'transport'; fromTitle: string; toTitle: string; km: number }

/**
 * Mapa dayId → sugerencias que se muestran en ese día. El aviso de alojamiento
 * aparece en el día donde EMPIEZA el hueco de noches; el de transporte, en el
 * día donde llegas a la nueva ciudad.
 */
export function suggestionsByDay(
  start: string | null, end: string | null,
  itinerary: DayWithPlaces[], items: Record<string, Place[]>,
  accommodations: Accommodation[], flights: Flight[],
): Record<string, DaySuggestion[]> {
  const byDay: Record<string, DaySuggestion[]> = {}
  const push = (dayId: string, s: DaySuggestion) => { (byDay[dayId] ??= []).push(s) }

  // Alojamiento: cada hueco → el día cuya fecha es la primera noche sin cubrir,
  // o el primer día con fecha >= inicio del hueco.
  for (const gap of missingLodgingRanges(start, end, accommodations)) {
    const day = itinerary.find(d => d.date === gap.start) ?? itinerary.find(d => d.date && d.date >= gap.start)
    if (day) push(day.id, { kind: 'lodging', nights: gap.nights, range: formatNightRange(gap) })
  }

  // Transporte: cada tramo largo → su día de llegada.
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
