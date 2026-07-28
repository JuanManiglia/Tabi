// Cronograma estimado del día: a partir de la primera parada con hora fija,
// encadena la hora aproximada de llegada al resto sumando lo que dura cada visita
// + el trayecto hasta la siguiente. Lógica pura (sin red ni UI), testeable.

import { type PlaceCategory } from './places'

// Duración de visita por defecto según categoría — sustituye al fijo de 60 min
// cuando la parada no tiene `duration_min` puesto a mano.
export const DWELL_BY_CATEGORY: Record<PlaceCategory, number> = {
  attraction: 90, nature: 60, food: 75, hotel: 20, transport: 20,
  event: 120, shopping: 40, nightlife: 90, sport: 120, wellness: 90, custom: 45,
}

// Salto por defecto entre dos paradas consecutivas cuando no hay ruta calculada
// para ese tramo — exportado porque otras piezas (p. ej. el resumen de
// trayectos del day sheet móvil) necesitan la misma cifra para no infra-contar.
export const DEFAULT_TRAVEL_MIN = 15
const DEFAULT_START_MIN    = 9 * 60  // 09:00 — inicio por defecto si el día no tiene ninguna hora fija
const DEFAULT_DAY_END_MIN  = 22 * 60 // 22:00 — límite hardcodeado hasta que llegue la config por viaje/día (W2b)

type SchedulePlace = { id: string; start_time: string | null; duration_min: number | null; category: PlaceCategory }

/** "HH:MM" o "HH:MM:SS" → minutos desde medianoche. null si no parsea. */
export function parseHM(s: string | null | undefined): number | null {
  if (!s) return null
  const m = /^(\d{1,2}):(\d{2})/.exec(s)
  if (!m) return null
  const h = Number(m[1]), min = Number(m[2])
  if (h > 23 || min > 59) return null
  return h * 60 + min
}

/**
 * Clasifica la llegada frente a la hora de cierre: 'late' si llegas cuando ya
 * cerró, 'tight' si llegas con <30 min de margen, null si vas con tiempo o
 * faltan datos.
 */
export function lateArrival(arrivalMin: number | undefined, closeMin: number | undefined): 'late' | 'tight' | null {
  if (arrivalMin == null || closeMin == null) return null
  if (arrivalMin >= closeMin) return 'late'
  if (arrivalMin >= closeMin - 30) return 'tight'
  return null
}

/** minutos desde medianoche → "HH:MM" (24h). */
export function fmtHM(minutes: number): string {
  const m = ((minutes % 1440) + 1440) % 1440
  const h = Math.floor(m / 60)
  return `${String(h).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

export type EstimateOpts = {
  /** Inicio por defecto si el día no tiene ninguna hora fija (def. 09:00). */
  defaultStartMin?: number
  /** Modo EN VIVO (solo para hoy): ancla en la hora actual (min desde
   *  medianoche) la primera parada sin visitar y encadena desde ahí. */
  nowMin?: number
  /** Paradas ya visitadas (modo en vivo): se saltan, no se estiman. */
  visitedIds?: Set<string>
  /** Fin del día (minutos desde medianoche): una parada estimada que llega
   *  después desborda. Hardcodeado a 22:00 hasta la config por viaje/día (W2b). */
  dayEndMin?: number
}

export type EstimateResult = {
  /** Por id de parada, la hora ESTIMADA de llegada (minutos). */
  arrivals: Record<string, number>
  /** Ids de paradas estimadas cuya llegada cae después de `dayEndMin`. */
  overflowIds: Set<string>
}

/**
 * Devuelve, por id de parada, la hora ESTIMADA de llegada (minutos) para las
 * paradas SIN hora fija, encadenando (duración de visita + trayecto). Las que ya
 * tienen hora fija no se incluyen (su hora real se muestra tal cual). También
 * marca qué paradas estimadas desbordan el fin del día (`arrival > dayEndMin`).
 *
 * Ancla normal: la primera parada con hora fija; si no hay ninguna, la primera
 * a las 09:00 por defecto. En modo EN VIVO (nowMin) se saltan las visitadas y se
 * ancla la primera sin visitar en la hora actual (las horas fijas ya pasadas se
 * ignoran), así el cronograma refleja "si sigo ahora".
 */
export function estimateArrivals(
  places: SchedulePlace[],
  segmentDurations: Record<string, number | null>,
  opts: EstimateOpts = {},
): EstimateResult {
  const { defaultStartMin = DEFAULT_START_MIN, nowMin, visitedIds, dayEndMin = DEFAULT_DAY_END_MIN } = opts
  const live = nowMin != null
  const arrivals: Record<string, number> = {}
  const overflowIds = new Set<string>()
  const anyExplicit = places.some(p => parseHM(p.start_time) != null)
  let clock: number | null = null // hora de SALIDA de la parada anterior, una vez anclado
  for (let i = 0; i < places.length; i++) {
    const p = places[i]
    if (live && visitedIds?.has(p.id)) continue // ya visitada: no se estima
    const explicit = parseHM(p.start_time)
    // En vivo, ignoramos horas fijas ya pasadas (usamos "ahora"); las futuras sí anclan.
    if (explicit != null && (!live || explicit >= nowMin!)) {
      clock = explicit + (p.duration_min ?? DWELL_BY_CATEGORY[p.category] ?? 45)
      continue // hora fija: no es estimación
    }
    let arrival: number
    if (clock == null) {
      if (live) {
        arrival = nowMin!
      } else if (anyExplicit) {
        continue // hay horas fijas más adelante: no estimamos hacia atrás
      } else {
        arrival = defaultStartMin
      }
    } else {
      const prev = places[i - 1]
      const travel = segmentDurations[`${prev.id}-${p.id}`] ?? DEFAULT_TRAVEL_MIN
      arrival = clock + travel
    }
    arrivals[p.id] = arrival
    if (arrival > dayEndMin) overflowIds.add(p.id)
    clock = arrival + (p.duration_min ?? DWELL_BY_CATEGORY[p.category] ?? 45)
  }
  return { arrivals, overflowIds }
}

export type DaySummary = {
  /** Suma de trayectos entre paradas consecutivas (real o salto por defecto). */
  totalTrekMin: number
  /** true si algún tramo usó el salto por defecto (no había ruta calculada). */
  trekIsEstimate: boolean
  /** Suma de duración de visita (manual o dwell por categoría). */
  totalDwellMin: number
  /** true si alguna parada usó el dwell por categoría (sin duration_min manual). */
  dwellIsEstimate: boolean
  /** Llegada a la última parada + su dwell. null si el día no tiene paradas o no se pudo anclar ninguna hora. */
  endMin: number | null
  /** true si `endMin` depende de alguna estimación (llegada no explícita o dwell por defecto). */
  endIsEstimate: boolean
}

/**
 * Resumen "honesto" del día para las cabeceras (sheet móvil, itinerario):
 * cuánto se camina/viaja entre paradas, cuánto se visita, y a qué hora
 * termina el día (última llegada + su dwell). Reutiliza `arrivals` ya
 * calculado por `estimateArrivals` — no repite esa cadena.
 */
export function computeDaySummary(
  places: SchedulePlace[],
  segmentDurations: Record<string, number | null>,
  arrivals: Record<string, number>,
): DaySummary {
  let totalTrekMin = 0
  let trekIsEstimate = false
  for (let i = 0; i < places.length - 1; i++) {
    const real = segmentDurations[`${places[i].id}-${places[i + 1].id}`]
    if (real != null) { totalTrekMin += real }
    else { totalTrekMin += DEFAULT_TRAVEL_MIN; trekIsEstimate = true }
  }

  let totalDwellMin = 0
  let dwellIsEstimate = false
  for (const p of places) {
    if (p.duration_min != null) { totalDwellMin += p.duration_min }
    else { totalDwellMin += DWELL_BY_CATEGORY[p.category] ?? 45; dwellIsEstimate = true }
  }

  let endMin: number | null = null
  let endIsEstimate = false
  if (places.length > 0) {
    const last = places[places.length - 1]
    const explicitStart = parseHM(last.start_time)
    const lastArrival = explicitStart ?? arrivals[last.id]
    if (lastArrival != null) {
      const lastDwell = last.duration_min ?? DWELL_BY_CATEGORY[last.category] ?? 45
      endMin = lastArrival + lastDwell
      endIsEstimate = explicitStart == null || last.duration_min == null
    }
  }

  return { totalTrekMin, trekIsEstimate, totalDwellMin, dwellIsEstimate, endMin, endIsEstimate }
}
