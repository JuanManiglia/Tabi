// Cronograma estimado del día: a partir de la primera parada con hora fija,
// encadena la hora aproximada de llegada al resto sumando lo que dura cada visita
// + el trayecto hasta la siguiente. Lógica pura (sin red ni UI), testeable.

const DEFAULT_VISIT_MIN  = 60      // si la parada no tiene duración fijada
const DEFAULT_TRAVEL_MIN = 15      // si no hay ruta calculada para ese tramo
const DEFAULT_START_MIN  = 9 * 60  // 09:00 — inicio por defecto si el día no tiene ninguna hora fija

type SchedulePlace = { id: string; start_time: string | null; duration_min: number | null }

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

/**
 * Devuelve, por id de parada, la hora ESTIMADA de llegada (minutos) para las
 * paradas SIN hora fija, encadenando (duración de visita + trayecto). Las que ya
 * tienen hora fija no se incluyen (su hora real se muestra tal cual).
 *
 * Ancla: la primera parada con hora fija. Si NINGUNA parada del día tiene hora
 * fija, se ancla la primera a las 09:00 por defecto para que igualmente se
 * muestren horas aproximadas (todas marcadas con "~").
 */
export function estimateArrivals(
  places: SchedulePlace[],
  segmentDurations: Record<string, number | null>,
  defaultStartMin: number = DEFAULT_START_MIN,
): Record<string, number> {
  const out: Record<string, number> = {}
  const anyExplicit = places.some(p => parseHM(p.start_time) != null)
  let clock: number | null = null // hora de SALIDA de la parada anterior, una vez anclado
  for (let i = 0; i < places.length; i++) {
    const p = places[i]
    const explicit = parseHM(p.start_time)
    if (explicit != null) {
      clock = explicit + (p.duration_min ?? DEFAULT_VISIT_MIN)
      continue // hora fija: no es estimación
    }
    let arrival: number
    if (clock == null) {
      // Aún no hay ancla. Si hay horas fijas más adelante, no estimamos hacia
      // atrás; si no hay ninguna en todo el día, arrancamos por defecto.
      if (anyExplicit) continue
      arrival = defaultStartMin
    } else {
      const prev = places[i - 1]
      const travel = segmentDurations[`${prev.id}-${p.id}`] ?? DEFAULT_TRAVEL_MIN
      arrival = clock + travel
    }
    out[p.id] = arrival
    clock = arrival + (p.duration_min ?? DEFAULT_VISIT_MIN)
  }
  return out
}
