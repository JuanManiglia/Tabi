// "Ajustar duraciones con IA": lógica pura (sin red), testeable con asserts.
// La llamada al modelo vive en la server action (app/actions/places.ts);
// aquí solo qué paradas hacen falta y cómo se sanea lo que devuelve.

/** Solo las paradas SIN duration_min — lo puesto a mano nunca se pisa. */
export function placesNeedingDuration<T extends { id: string; duration_min: number | null }>(places: T[]): T[] {
  return places.filter(p => p.duration_min == null)
}

/**
 * Separa las paradas que ya tienen estancia cacheada en place_dwell (por
 * google_place_id, imputada antes en OTRO viaje/usuario) de las que hay que
 * mandar a la IA. Las que no tienen google_place_id nunca pueden tener
 * caché, van directas a "misses". Pura — el lookup en la tabla vive en la
 * server action, aquí solo la decisión de qué hacer con lo que ya se leyó.
 */
export function splitDwellCacheHits<T extends { id: string; google_place_id: string | null }>(
  candidates: T[],
  cache: Map<string, number>,
): { hits: Array<{ id: string; duration_min: number }>; misses: T[] } {
  const hits: Array<{ id: string; duration_min: number }> = []
  const misses: T[] = []
  for (const c of candidates) {
    const cached = c.google_place_id ? cache.get(c.google_place_id) : undefined
    if (cached != null) hits.push({ id: c.id, duration_min: cached })
    else misses.push(c)
  }
  return { hits, misses }
}

/** Clamp 10–240 min (redondeado), rango razonable para una visita. */
export function clampDurationMin(minutes: number): number {
  return Math.max(10, Math.min(240, Math.round(minutes)))
}

/**
 * Sanea la respuesta del modelo antes de escribir nada: descarta ids que no
 * pertenecen a las paradas pedidas y valores no numéricos, y aplica el clamp
 * al resto. Así una alucinación del modelo (id inventado, "unas 2 horas" en
 * vez de un número) nunca llega a la base de datos.
 */
export function sanitizeDurations(raw: Record<string, unknown>, validIds: Set<string>): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [id, value] of Object.entries(raw)) {
    if (!validIds.has(id)) continue
    const n = typeof value === 'number' ? value : Number(value)
    if (!Number.isFinite(n)) continue
    out[id] = clampDurationMin(n)
  }
  return out
}
