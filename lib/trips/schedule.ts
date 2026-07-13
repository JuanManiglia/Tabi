// Cronograma estimado del día: a partir de la primera parada con hora fija,
// encadena la hora aproximada de llegada al resto sumando lo que dura cada visita
// + el trayecto hasta la siguiente. Lógica pura (sin red ni UI), testeable.

const DEFAULT_VISIT_MIN  = 60 // si la parada no tiene duración fijada
const DEFAULT_TRAVEL_MIN = 15 // si no hay ruta calculada para ese tramo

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

/** minutos desde medianoche → "HH:MM" (24h). */
export function fmtHM(minutes: number): string {
  const m = ((minutes % 1440) + 1440) % 1440
  const h = Math.floor(m / 60)
  return `${String(h).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/**
 * Devuelve, por id de parada, la hora ESTIMADA de llegada (minutos) para las
 * paradas SIN hora fija, encadenando desde la primera que sí la tiene. Las que
 * ya tienen hora fija no se incluyen (su hora real se muestra tal cual). Si
 * ninguna parada del día tiene hora fija, no se estima nada (mapa vacío): no
 * inventamos un inicio.
 */
export function estimateArrivals(
  places: SchedulePlace[],
  segmentDurations: Record<string, number | null>,
): Record<string, number> {
  const out: Record<string, number> = {}
  let clock: number | null = null // hora de SALIDA de la parada anterior, una vez anclado
  for (let i = 0; i < places.length; i++) {
    const p = places[i]
    const explicit = parseHM(p.start_time)
    if (explicit != null) {
      clock = explicit + (p.duration_min ?? DEFAULT_VISIT_MIN)
      continue // hora fija: no es estimación
    }
    if (clock == null) continue // aún no hay ancla: no estimamos hacia atrás
    const prev = places[i - 1]
    const travel: number  = segmentDurations[`${prev.id}-${p.id}`] ?? DEFAULT_TRAVEL_MIN
    const arrival: number = clock + travel
    out[p.id] = arrival
    clock = arrival + (p.duration_min ?? DEFAULT_VISIT_MIN)
  }
  return out
}
