import { legMode, planDay, segmentKey } from '@/lib/itinerary/dayPlan'
import type { PlanRow, PlanTransport } from '@/lib/itinerary/dayPlan'
import { dayBase } from '@/lib/itinerary/base'
import type { BasePoint } from '@/lib/itinerary/base'
import type { Booking } from './docs'
import { localDateString } from './places'
import type { Day, Stop } from './places'
import { legKey, useLegTimes } from './routes'
import type { LegRequest } from './routes'

// Horario del día: desde la hora de salida se encadena cada parada (visita más
// traslado). Las horas fijas mandan; el resto se recoloca solo al cambiar algo.
// Lo comparten Hoy, la ficha y el mapa para enseñar siempre la misma hora.

export const DEFAULT_START_MIN = 9 * 60

const TRANSPORT_NAME = { flight: 'VUELO', train: 'TREN', shinkansen: 'SHINKANSEN', bus: 'AUTOBÚS', ferry: 'FERRI' } as const
const hm = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5))

// El alojamiento como extremo del día: de dónde se sale y adónde se vuelve.
export type BaseLeg = BasePoint & { time: string | null; travelMin: number | null; travelReal: boolean; mode: string | null }
const BASE_START = 'base-start'
const BASE_END = 'base-end'

export type DayPlan = {
  startMin: number
  endMin: number | null
  // Salida del hotel (con el traslado a la primera parada) y vuelta (con la hora de llegada).
  base: { start: BaseLeg | null; end: BaseLeg | null }
  rows: Record<string, PlanRow>
  // Las mismas paradas con la hora que se enseña: la fija o la calculada.
  places: Stop[]
}

// Los puntos de guía heredan el modo de transporte elegido en la parada de la que se viene.
export function inheritModes<T extends { via?: boolean; nextMode: string | null }>(route: T[]): T[] {
  let mode: string | null = null
  return route.map(s => {
    if (s.via) return { ...s, nextMode: mode }
    mode = s.nextMode
    return s
  })
}

// El tramo entre dos puntos seguidos, con la misma clave en el horario y en el mapa.
type LegNode = { lat: number | null; lng: number | null; nextMode: string | null; googlePlaceId?: string | null }
export function legBetween(a: LegNode, b: LegNode, mode = legMode(a, b)): LegRequest | null {
  if (!mode || a.lat == null || a.lng == null || b.lat == null || b.lng == null) return null
  const from = { lat: a.lat, lng: a.lng, placeId: a.googlePlaceId }
  const to = { lat: b.lat, lng: b.lng, placeId: b.googlePlaceId }
  return { key: legKey(from, to, mode), from, to, mode }
}

export function useDayPlan(day: Day | undefined, stops: Stop[], bookings: Booking[], enabled: boolean): DayPlan {
  const startMin = day?.startMin ?? day?.tripStartMin ?? DEFAULT_START_MIN
  const now = new Date()
  const nowMin = now.getHours() * 60 + now.getMinutes()
  // En vivo: hoy, ya pasada la salida y con alguna parada hecha, se cuenta desde ahora.
  const live = enabled && day?.date === localDateString() && nowMin >= startMin && stops.some(s => s.visited)

  // El hotel de las reservas abre y cierra la cadena, como dos paradas que no se
  // visitan: así el primer traslado y la vuelta entran en las horas del día.
  const stayAt = enabled && stops.length > 0 ? dayBase(bookings.filter(b => b.kind === 'stay'), day?.date ?? null) : { start: null, end: null }
  const anyVisited = stops.some(s => s.visited)
  const pseudo = (id: string, p: BasePoint) => ({
    id, title: p.title, pinned: false, time: '--:--', durationMin: 0, category: 'hotel' as string | null,
    lat: p.lat as number | null, lng: p.lng as number | null, nextMode: null as string | null, googlePlaceId: null as string | null,
    // Con el día empezado ya se salió del hotel; a la vuelta aún no se ha llegado.
    visited: id === BASE_START && anyVisited,
  })
  // Los puntos de guía entran en la cadena con 0 minutos: la ruta pasa por ellos.
  // Heredan el modo de transporte elegido en la parada de la que se viene, y los
  // que quedan antes de lo ya visitado cuentan como pasados (en vivo no se
  // estima desde ellos).
  const through: Stop[] = []
  let allDone = anyVisited
  let mode: string | null = null
  const passing = (v: Stop) => { through.push({ ...v, pinned: false, durationMin: 0, nextMode: mode, visited: allDone }) }
  for (const s of stops) {
    s.viaBefore?.forEach(passing)
    through.push(s)
    allDone = allDone && s.visited
    mode = s.nextMode
    s.viaAfter?.forEach(passing)
  }
  const chain = [
    ...(stayAt.start ? [pseudo(BASE_START, stayAt.start)] : []),
    ...through,
    ...(stayAt.end ? [pseudo(BASE_END, stayAt.end)] : []),
  ]

  const legs: (LegRequest & { segment: string })[] = []
  if (enabled) {
    for (let i = 0; i < chain.length - 1; i++) {
      const a = chain[i]
      const b = chain[i + 1]
      const leg = legBetween(a, b)
      if (leg) legs.push({ ...leg, segment: segmentKey(a.id, b.id) })
    }
  }
  const legTimes = useLegTimes(legs, enabled)
  const realTimes: Record<string, number> = {}
  for (const leg of legs) if (legTimes[leg.key] != null) realTimes[leg.segment] = legTimes[leg.key]

  const transports: PlanTransport[] = []
  for (const b of bookings) {
    if (!(b.kind in TRANSPORT_NAME) || !b.time || b.date !== day?.date) continue
    const dep = hm(b.time)
    if (!Number.isFinite(dep)) continue
    const arr = b.endTime && (b.endDate == null || b.endDate === b.date) ? hm(b.endTime) : null
    transports.push({
      label: `${TRANSPORT_NAME[b.kind as keyof typeof TRANSPORT_NAME]} ${b.time.slice(0, 5)}`,
      departMin: dep,
      arriveMin: arr != null && Number.isFinite(arr) ? arr : null,
      marginMin: b.kind === 'flight' ? 120 : 20,
    })
  }

  const plan = planDay(chain.map(s => ({
    id: s.id, title: s.title, startTime: s.pinned ? s.time : null, durationMin: s.durationMin, category: s.category,
    lat: s.lat, lng: s.lng, nextMode: s.nextMode, visited: s.visited,
  })), { startMin, realTimes, transports, ...(live ? { nowMin } : {}) })

  const places = stops.map(s => (s.pinned ? s : { ...s, time: plan.rows[s.id]?.time ?? '--:--' }))
  const startRow = plan.rows[BASE_START]
  const endRow = plan.rows[BASE_END]
  const base = {
    // Con el día en marcha la salida ya pasó y no se recalcula: fue a la hora de salida.
    start: stayAt.start && startRow ? { ...stayAt.start, time: startRow.time ?? `${String(Math.floor(startMin / 60)).padStart(2, '0')}:${String(startMin % 60).padStart(2, '0')}`, travelMin: startRow.travelMin, travelReal: startRow.travelReal, mode: startRow.mode } : null,
    // La vuelta no tiene traslado siguiente: su hora es la de llegada al hotel.
    end: stayAt.end && endRow ? { ...stayAt.end, time: endRow.time, travelMin: null, travelReal: false, mode: null } : null,
  }
  return { startMin, endMin: plan.endMin, base, rows: plan.rows, places }
}
