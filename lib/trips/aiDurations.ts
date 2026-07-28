// "Ajustar duraciones con IA": lógica pura (sin red), testeable con asserts.
// La llamada al modelo vive en la server action (app/actions/places.ts);
// aquí solo qué paradas hacen falta y cómo se sanea lo que devuelve.

/** Solo las paradas SIN duration_min — lo puesto a mano nunca se pisa. */
export function placesNeedingDuration<T extends { id: string; duration_min: number | null }>(places: T[]): T[] {
  return places.filter(p => p.duration_min == null)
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
