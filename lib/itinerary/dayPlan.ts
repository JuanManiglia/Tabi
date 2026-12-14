// Horario del día para la app: a partir de la hora de salida, encadena la hora
// de cada parada sumando lo que dura la visita y el traslado hasta la siguiente.
// Es el mismo modelo que el cronograma de la web (lib/trips/schedule): una
// parada con hora puesta a mano es FIJA y manda; las demás se calculan y se
// recolocan solas cuando cambia algo. Nada de esto se guarda: se deriva.
//
// Módulo PURO: sin red, sin React.

import { DWELL_BY_CATEGORY, DEFAULT_TRAVEL_MIN, buildApproxDurations, effectiveDwellMin, estimateArrivals, fmtHM, haversineKm, mergeSegmentDurations, parseHM } from '../trips/schedule'
import type { PlaceCategory } from '../trips/placeTypes'
import { TRAVEL_MODE_IDS, type TravelMode } from '../trips/travelMode'

export type PlanStop = {
  id: string
  title: string
  startTime: string | null // 'HH:MM' si la hora es fija
  durationMin: number | null // puesta a mano; null = según el tipo de lugar
  category: string | null
  lat: number | null
  lng: number | null
  nextMode: string | null // modo del tramo que sale de esta parada
  visited: boolean
}

// Vuelo, tren o similar de ese día: no espera a nadie.
export type PlanTransport = { label: string; departMin: number; arriveMin: number | null; marginMin: number }

export type PlanRow = {
  time: string | null // 'HH:MM'
  estimated: boolean // calculada (true) o fija (false)
  stayMin: number
  stayAuto: boolean // la duración sale del tipo de lugar, no la puso nadie
  // Traslado hasta la parada siguiente.
  travelMin: number | null
  travelReal: boolean // tiempo real de ruta (true) o aproximado por distancia
  mode: TravelMode | null
  lateAt: string | null // hora fija a la que no se llega: se llegaría a esta hora
  overflow: boolean // cae después del final del día
  clash: string | null // coincide con un transporte reservado
}

export type DayPlan = { rows: Record<string, PlanRow>; endMin: number | null }

const WALK_MAX_KM = 1.5

const categoryOf = (c: string | null): PlaceCategory => (c && c in DWELL_BY_CATEGORY ? (c as PlaceCategory) : 'custom')

// Modo del tramo entre dos paradas: el que eligió el usuario; si no, a pie lo
// cercano y en tren o metro lo demás. null si falta alguna coordenada.
type LegEnd = { lat: number | null; lng: number | null; nextMode: string | null }
export function legMode(from: LegEnd, to: LegEnd): TravelMode | null {
  if (from.lat == null || from.lng == null || to.lat == null || to.lng == null) return null
  if (from.nextMode && (TRAVEL_MODE_IDS as readonly string[]).includes(from.nextMode)) return from.nextMode as TravelMode
  const km = haversineKm({ lat: from.lat, lng: from.lng }, { lat: to.lat, lng: to.lng })
  return km < WALK_MAX_KM ? 'WALKING' : 'TRANSIT_RAIL'
}

export const segmentKey = (fromId: string, toId: string) => `${fromId}-${toId}`

export function planDay(stops: PlanStop[], opts: {
  startMin: number
  // Solo para hoy: encadena desde la hora actual lo que queda por visitar.
  nowMin?: number
  // Minutos reales por tramo (`segmentKey`), cuando se conocen.
  realTimes?: Record<string, number>
  transports?: PlanTransport[]
}): DayPlan {
  const modes: Record<string, TravelMode> = {}
  for (let i = 0; i < stops.length - 1; i++) {
    const mode = legMode(stops[i], stops[i + 1])
    if (mode) modes[segmentKey(stops[i].id, stops[i + 1].id)] = mode
  }
  const durations = mergeSegmentDurations(buildApproxDurations(stops, modes), opts.realTimes ?? {})
  const schedule = stops.map(s => ({
    id: s.id, title: s.title, start_time: s.startTime, duration_min: s.durationMin, category: categoryOf(s.category),
  }))
  const visitedIds = new Set(stops.filter(s => s.visited).map(s => s.id))
  const est = estimateArrivals(schedule, durations, {
    defaultStartMin: opts.startMin,
    ...(opts.nowMin != null ? { nowMin: opts.nowMin, visitedIds } : {}),
  })

  const rows: Record<string, PlanRow> = {}
  let endMin: number | null = null
  stops.forEach((s, i) => {
    const sched = schedule[i]
    const stayMin = effectiveDwellMin(sched)
    const fixed = parseHM(s.startTime)
    const arrival = est.arrivals[s.id] ?? fixed
    const next = stops[i + 1]
    const key = next ? segmentKey(s.id, next.id) : null
    const travel = key ? durations[key] ?? null : null
    const estimated = s.id in est.arrivals

    let clash: string | null = null
    if (arrival != null && !s.visited && sched.category !== 'transport' && sched.category !== 'hotel') {
      for (const tr of opts.transports ?? []) {
        const from = tr.departMin - tr.marginMin
        const to = tr.arriveMin != null && tr.arriveMin > tr.departMin ? tr.arriveMin : tr.departMin
        if (arrival < to && arrival + stayMin > from) { clash = tr.label; break }
      }
    }

    rows[s.id] = {
      time: arrival != null ? fmtHM(arrival) : null,
      estimated,
      stayMin,
      stayAuto: s.durationMin == null,
      travelMin: next ? (travel ?? DEFAULT_TRAVEL_MIN) : null,
      travelReal: key != null && opts.realTimes?.[key] != null,
      mode: key ? modes[key] ?? null : null,
      lateAt: s.id in est.lateFixed ? fmtHM(est.lateFixed[s.id]) : null,
      overflow: est.overflowIds.has(s.id),
      clash,
    }
    if (arrival != null && !s.visited) endMin = Math.max(endMin ?? 0, arrival + stayMin)
  })
  return { rows, endMin }
}

// Duración que se supone a un lugar cuando nadie la ha puesto.
export const autoStayMin = (title: string, category: string | null) =>
  effectiveDwellMin({ title, category: categoryOf(category), duration_min: null })
