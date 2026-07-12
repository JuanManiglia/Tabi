// Lógica pura de conflictos de horario (sin red ni UI, testeable aislada).

export type OpeningPeriod = {
  open?:  { day?: number; hour?: number; minute?: number }
  close?: { day?: number; hour?: number; minute?: number }
}

export type PlaceHoursLike = { periods?: OpeningPeriod[] } | null | undefined

/**
 * true cuando el sitio publica horarios y NO tiene ningún tramo que abra ese
 * día de la semana (0 = domingo, igual que Google). Sin datos de horario →
 * false: nunca avisamos sin evidencia.
 */
export function isClosedOnWeekday(hours: PlaceHoursLike, weekday: number): boolean {
  const periods = hours?.periods
  if (!Array.isArray(periods) || periods.length === 0) return false
  // Abierto 24/7: Google lo codifica como un único periodo sin cierre.
  if (periods.length === 1 && periods[0]?.open && !periods[0]?.close) return false
  return !periods.some(p => p?.open?.day === weekday)
}
