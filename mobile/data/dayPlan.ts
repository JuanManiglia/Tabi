import { legMode, planDay, segmentKey } from '@/lib/itinerary/dayPlan'
import type { PlanRow, PlanTransport } from '@/lib/itinerary/dayPlan'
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

export type DayPlan = {
  startMin: number
  endMin: number | null
  rows: Record<string, PlanRow>
  // Las mismas paradas con la hora que se enseña: la fija o la calculada.
  places: Stop[]
}

export function useDayPlan(day: Day | undefined, stops: Stop[], bookings: Booking[], enabled: boolean): DayPlan {
  const startMin = day?.startMin ?? day?.tripStartMin ?? DEFAULT_START_MIN
  const now = new Date()
  const nowMin = now.getHours() * 60 + now.getMinutes()
  // En vivo: hoy, ya pasada la salida y con alguna parada hecha, se cuenta desde ahora.
  const live = enabled && day?.date === localDateString() && nowMin >= startMin && stops.some(s => s.visited)

  const legs: (LegRequest & { segment: string })[] = []
  if (enabled) {
    for (let i = 0; i < stops.length - 1; i++) {
      const a = stops[i]
      const b = stops[i + 1]
      const mode = legMode(a, b)
      if (!mode || a.lat == null || a.lng == null || b.lat == null || b.lng == null) continue
      const from = { lat: a.lat, lng: a.lng, placeId: a.googlePlaceId }
      const to = { lat: b.lat, lng: b.lng, placeId: b.googlePlaceId }
      legs.push({ key: legKey(from, to, mode), from, to, mode, segment: segmentKey(a.id, b.id) })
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

  const plan = planDay(stops.map(s => ({
    id: s.id, title: s.title, startTime: s.pinned ? s.time : null, durationMin: s.durationMin, category: s.category,
    lat: s.lat, lng: s.lng, nextMode: s.nextMode, visited: s.visited,
  })), { startMin, realTimes, transports, ...(live ? { nowMin } : {}) })

  const places = stops.map(s => (s.pinned ? s : { ...s, time: plan.rows[s.id]?.time ?? '--:--' }))
  return { startMin, endMin: plan.endMin, rows: plan.rows, places }
}
