// Cronograma estimado del día: a partir de la primera parada con hora fija,
// encadena la hora aproximada de llegada al resto sumando lo que dura cada visita
// + el trayecto hasta la siguiente. Lógica pura (sin red ni UI), testeable.

import { type PlaceCategory } from './placeTypes'
import { type TravelMode } from './travelMode'

// Duración de visita por defecto según categoría — sustituye al fijo de 60 min
// cuando la parada no tiene `duration_min` puesto a mano. transport a 5 min
// (un transbordo, no una visita) y attraction a 45 (90 inflaba de más el
// cronograma en la mayoría de atracciones); la excepción real — un aeropuerto
// SÍ necesita bastante más que 5 min — la cubre effectiveDwellMin() de abajo.
export const DWELL_BY_CATEGORY: Record<PlaceCategory, number> = {
  attraction: 45, nature: 60, food: 75, hotel: 20, transport: 5,
  event: 120, shopping: 40, nightlife: 90, sport: 120, wellness: 90, custom: 45,
}

// Heurística de aeropuerto: "transport" cubre desde un transbordo de 5 min
// hasta facturar+seguridad+embarque, que es MUCHO más — si el título lo
// delata, usamos ese tiempo en vez del default plano de transbordo.
const AIRPORT_RE = /airport|aeropuerto|空港/i
const AIRPORT_DWELL_MIN = 45

export type DwellPlace = { title: string; category: PlaceCategory; duration_min: number | null }

/**
 * Estancia EFECTIVA de una parada — punto único de resolución, para que el
 * conector, la cadena de llegadas, el resumen del día y el sugeridor de
 * saltos usen siempre el mismo número. Manual (duration_min) siempre gana;
 * si no hay manual, la heurística de aeropuerto; si no, el default de
 * categoría.
 */
export function effectiveDwellMin(p: DwellPlace): number {
  if (p.duration_min != null) return p.duration_min
  if (p.category === 'transport' && AIRPORT_RE.test(p.title)) return AIRPORT_DWELL_MIN
  return DWELL_BY_CATEGORY[p.category] ?? 45
}

// Salto por defecto entre dos paradas consecutivas cuando no hay ruta calculada
// para ese tramo — exportado porque otras piezas (p. ej. el resumen de
// trayectos del day sheet móvil) necesitan la misma cifra para no infra-contar.
export const DEFAULT_TRAVEL_MIN = 15
const DEFAULT_START_MIN    = 9 * 60  // 09:00 — inicio por defecto si el día no tiene ninguna hora fija
const DEFAULT_DAY_END_MIN  = 22 * 60 // 22:00 — límite hardcodeado hasta que llegue la config por viaje/día (W2b)

type SchedulePlace = { id: string; title: string; start_time: string | null; duration_min: number | null; category: PlaceCategory }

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
  /** GPS en vivo (Ronda E): minutos de trayecto real/aproximado desde la
   *  posición del usuario hasta la primera parada sin visitar — sin esto, el
   *  modo en vivo asume que ya estás en el sitio (`arrival = nowMin`). Solo
   *  se suma UNA vez, a esa primera parada; el resto de la cadena sigue igual. */
  firstLegTravelMin?: number
}

export type EstimateResult = {
  /** Por id de parada, la hora ESTIMADA de llegada (minutos). */
  arrivals: Record<string, number>
  /** Ids de paradas estimadas cuya llegada cae después de `dayEndMin`. */
  overflowIds: Set<string>
  /** Paradas con HORA FIJA a las que la cadena anterior llega TARDE: la
   *  llegada proyectada (salida de la anterior + trayecto) supera la hora
   *  fija. Por id, la llegada proyectada (minutos) — para pintar "Llegarías
   *  ~16:40 · sale 16:20". (S6-hotfix) */
  lateFixed: Record<string, number>
}

/**
 * La parada a la que aplica el ancla "ahora [+ trayecto GPS]" del modo en
 * vivo — mismo criterio EXACTO que el primer tramo del bucle de
 * estimateArrivals (primera SIN visitar; si esa parada ya tiene una hora
 * fija futura, ancla con la suya propia y el GPS no aplica → null). Se separa
 * como función pura para que la UI (Ronda E: toggle de GPS en vivo) sepa a
 * qué parada pedirle el trayecto sin duplicar la lógica del bucle.
 */
export function firstLiveAnchorPlace<P extends { id: string; start_time: string | null }>(
  places: P[],
  nowMin: number,
  visitedIds?: Set<string>,
): P | null {
  for (const p of places) {
    if (visitedIds?.has(p.id)) continue
    const explicit = parseHM(p.start_time)
    if (explicit != null && explicit >= nowMin) return null
    return p
  }
  return null
}

/**
 * Devuelve, por id de parada, la hora ESTIMADA de llegada (minutos) para las
 * paradas SIN hora fija, encadenando (duración de visita + trayecto). Las que ya
 * tienen hora fija no se incluyen (su hora real se muestra tal cual). También
 * marca qué paradas estimadas desbordan el fin del día (`arrival > dayEndMin`).
 *
 * Ancla normal: la primera parada del día a `defaultStartMin` (inicio del día),
 * y cada hora fija re-ancla la cadena desde ahí. Las paradas ANTERIORES a la
 * primera hora fija también se estiman hacia delante desde el inicio del día
 * (S6-hotfix: antes se dejaban sin hora — "no estimamos hacia atrás" — y al
 * poder fijar la hora de una parada a media jornada, todo lo anterior perdía
 * su "~HH:MM"). Si esa cadena llega a una parada fija MÁS TARDE que su hora,
 * se marca en `lateFixed` ("no llegas a tiempo"). En modo EN VIVO (nowMin) se
 * saltan las visitadas y se ancla la primera sin visitar en la hora actual
 * (las horas fijas ya pasadas se ignoran), así el cronograma refleja "si
 * sigo ahora".
 */
export function estimateArrivals(
  places: SchedulePlace[],
  segmentDurations: Record<string, number | null>,
  opts: EstimateOpts = {},
): EstimateResult {
  const { defaultStartMin = DEFAULT_START_MIN, nowMin, visitedIds, dayEndMin = DEFAULT_DAY_END_MIN, firstLegTravelMin } = opts
  const live = nowMin != null
  const arrivals: Record<string, number> = {}
  const overflowIds = new Set<string>()
  const lateFixed: Record<string, number> = {}
  let clock: number | null = null // hora de SALIDA de la parada anterior, una vez anclado
  for (let i = 0; i < places.length; i++) {
    const p = places[i]
    if (live && visitedIds?.has(p.id)) continue // ya visitada: no se estima
    const explicit = parseHM(p.start_time)
    // En vivo, ignoramos horas fijas ya pasadas (usamos "ahora"); las futuras sí anclan.
    if (explicit != null && (!live || explicit >= nowMin!)) {
      // Si veníamos encadenando, ¿se llega a tiempo a la hora fija? La
      // proyección es salida de la anterior + trayecto; si supera la hora
      // fija, se avisa (la cadena posterior sigue anclada a la hora fija,
      // que es lo que manda — p. ej. un shinkansen no espera).
      if (clock != null && i > 0) {
        const prev = places[i - 1]
        const projected = clock + (segmentDurations[`${prev.id}-${p.id}`] ?? DEFAULT_TRAVEL_MIN)
        if (projected > explicit) lateFixed[p.id] = projected
      }
      clock = explicit + effectiveDwellMin(p)
      continue // hora fija: no es estimación
    }
    let arrival: number
    if (clock == null) {
      if (live) {
        // Primera parada sin visitar: por defecto se asume que ya estás allí
        // (+0). Con GPS en vivo (Ronda E), firstLegTravelMin suma el trayecto
        // real/aproximado desde tu posición — solo aplica aquí, una vez.
        arrival = nowMin! + (firstLegTravelMin ?? 0)
      } else {
        // Inicio del día — también cuando hay horas fijas más adelante
        // (S6-hotfix): las paradas previas a la primera hora fija se estiman
        // hacia delante y la hora fija comprueba si se llega (lateFixed).
        arrival = defaultStartMin
      }
    } else {
      const prev = places[i - 1]
      const travel = segmentDurations[`${prev.id}-${p.id}`] ?? DEFAULT_TRAVEL_MIN
      arrival = clock + travel
    }
    arrivals[p.id] = arrival
    if (arrival > dayEndMin) overflowIds.add(p.id)
    clock = arrival + effectiveDwellMin(p)
  }
  return { arrivals, overflowIds, lateFixed }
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
    else { totalDwellMin += effectiveDwellMin(p); dwellIsEstimate = true }
  }

  let endMin: number | null = null
  let endIsEstimate = false
  if (places.length > 0) {
    const last = places[places.length - 1]
    const explicitStart = parseHM(last.start_time)
    const lastArrival = explicitStart ?? arrivals[last.id]
    if (lastArrival != null) {
      endMin = lastArrival + effectiveDwellMin(last)
      endIsEstimate = explicitStart == null || last.duration_min == null
    }
  }

  return { totalTrekMin, trekIsEstimate, totalDwellMin, dwellIsEstimate, endMin, endIsEstimate }
}

// ─── Distancia y trayecto aproximado por modo ──────────────────────────────────
// Cuando aún no hay una ruta real calculada (Google Directions) para un tramo,
// estimamos su duración a partir de la distancia en línea recta y el modo de
// transporte elegido — mejor que el salto plano DEFAULT_TRAVEL_MIN, que no
// distinguía "15 min a pie" de "15 min en tren". En cuanto hay ruta real, esa
// manda siempre (los llamadores mezclan `{ ...aprox, ...reales }`).

/** Distancia en línea recta (km) entre dos puntos — fórmula haversine. */
export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371, toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat), dLng = toRad(b.lng - a.lng)
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(s))
}

// Velocidad media (km/h) y espera fija (min: transbordo, aparcar…) por modo y
// tramo de distancia — una velocidad fija por modo subestimaba mucho los
// trayectos largos (p. ej. un expreso aeropuerto-ciudad a 55 km no va a la
// misma velocidad media que un tren de cercanías de 3 paradas).
// `detour` por tramo anula el factor de rodeo global (DETOUR_FACTOR) cuando un
// modo no lo comparte — el rail de alta velocidad va prácticamente recto entre
// estaciones, muy por debajo del rodeo de calles/vías normales.
type SpeedTier = { maxKm: number; speedKmh: number; waitMin: number; detour?: number }

// Ordenados de menor a mayor distancia; el último tramo (maxKm: Infinity)
// siempre aplica como resto. WALKING/BICYCLING no varían con la distancia.
const MODE_SPEED_TIERS: Record<TravelMode, SpeedTier[]> = {
  WALKING:      [{ maxKm: Infinity, speedKmh: 4.5, waitMin: 0 }],
  BICYCLING:    [{ maxKm: Infinity, speedKmh: 13,  waitMin: 0 }],
  DRIVING: [
    { maxKm: 10,       speedKmh: 28, waitMin: 2 },
    { maxKm: 40,       speedKmh: 50, waitMin: 3 },
    { maxKm: Infinity, speedKmh: 80, waitMin: 5 },
  ],
  TRANSIT: [ // bus
    { maxKm: 10,       speedKmh: 14, waitMin: 6 },
    { maxKm: Infinity, speedKmh: 30, waitMin: 8 },
  ],
  TRANSIT_RAIL: [
    { maxKm: 8,        speedKmh: 30, waitMin: 8 },
    { maxKm: 25,       speedKmh: 45, waitMin: 8 },
    { maxKm: Infinity, speedKmh: 75, waitMin: 10 },
  ],
  // Tren bala: una sola velocidad media (siempre es larga distancia) y rodeo
  // bajo (1.15 en vez del 1.3 genérico) — la vía de alta velocidad no serpentea
  // como una carretera o un cercanías.
  SHINKANSEN: [{ maxKm: Infinity, speedKmh: 220, waitMin: 15, detour: 1.15 }],
}
// Las calles/vías reales no son una línea recta — corrige la distancia haversine.
const DETOUR_FACTOR = 1.3

/**
 * Minutos aproximados de trayecto para una distancia en línea recta (km) con
 * el modo dado: espera fija + (distancia × factor de rodeo ÷ velocidad media),
 * eligiendo velocidad/espera según el tramo de distancia (un expreso de 55 km
 * no es una prolongación lineal de un tren de cercanías de 3 km). Redondeado,
 * con un mínimo de 1 minuto.
 */
export function approxTravelMin(km: number, mode: TravelMode): number {
  const tier = MODE_SPEED_TIERS[mode].find(t => km < t.maxKm) ?? MODE_SPEED_TIERS[mode][MODE_SPEED_TIERS[mode].length - 1]
  const min = tier.waitMin + (km * (tier.detour ?? DETOUR_FACTOR) / tier.speedKmh) * 60
  return Math.max(1, Math.round(min))
}

type ApproxPlace = { id: string; lat: number | null; lng: number | null }

/**
 * Duraciones aproximadas por tramo (`${fromId}-${toId}` → min) para paradas
 * consecutivas con coordenadas en ambos extremos, usando el modo elegido para
 * ese tramo (WALKING si no hay ninguno persistido — mismo default que el resto
 * de la UI). Los llamadores deben mezclar esto con las duraciones reales ya
 * calculadas (`{ ...aprox, ...reales }`, lo real siempre pisa) antes de
 * pasarlo a estimateArrivals/computeDaySummary.
 */
export function buildApproxDurations(
  places: ApproxPlace[],
  segmentModes: Record<string, TravelMode>,
): Record<string, number> {
  const out: Record<string, number> = {}
  for (let i = 0; i < places.length - 1; i++) {
    const from = places[i], to = places[i + 1]
    if (from.lat == null || from.lng == null || to.lat == null || to.lng == null) continue
    const key = `${from.id}-${to.id}`
    out[key] = approxTravelMin(haversineKm({ lat: from.lat, lng: from.lng }, { lat: to.lat, lng: to.lng }), segmentModes[key] ?? 'WALKING')
  }
  return out
}

/**
 * Fuente ÚNICA para mezclar aproximado + real — todo lo que muestra un tramo
 * (el conector, las horas de llegada, el resumen del día, el sugeridor de
 * saltos) debe leer de AQUÍ, nunca recomponer la mezcla por su cuenta; ese
 * camino paralelo es justo lo que causaba que el conector mostrara un número
 * distinto al de la cadena de llegadas para el MISMO tramo.
 *
 * `real[key] == null` (tramo recién invalidado por un cambio de modo, a la
 * espera de que llegue la ruta fresca) NO pisa el aproximado — si pisara, un
 * tramo pendiente caería al salto plano por defecto en vez de mostrar la
 * mejor estimación disponible mientras tanto.
 */
export function mergeSegmentDurations(
  approx: Record<string, number>,
  real: Record<string, number | null>,
): Record<string, number | null> {
  const out: Record<string, number | null> = { ...approx }
  for (const key in real) {
    const v = real[key]
    if (v != null) out[key] = v
  }
  return out
}
