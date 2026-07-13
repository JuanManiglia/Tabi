// Lógica pura de conflictos de horario (sin red ni UI, testeable aislada).

export type OpeningPeriod = {
  open?:  { day?: number; hour?: number; minute?: number }
  close?: { day?: number; hour?: number; minute?: number }
}

export type PlaceHoursLike = { periods?: OpeningPeriod[]; businessStatus?: string } | null | undefined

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

/**
 * true cuando Google marca el sitio como cerrado de forma permanente
 * (businessStatus = CLOSED_PERMANENTLY). Distinto de "cierra ese día".
 */
export function isPermanentlyClosed(hours: PlaceHoursLike): boolean {
  return hours?.businessStatus === 'CLOSED_PERMANENTLY'
}

/**
 * Última hora de cierre (minutos desde medianoche) de ese día de la semana, o
 * null si no hay datos o abre 24h. Con horarios partidos (comida/cena) devuelve
 * el cierre MÁS TARDÍO: llegar después = seguro cerrado. Un cierre pasada la
 * medianoche se suma 24h para que quede por delante de la llegada.
 */
export function closingMinuteOnWeekday(hours: PlaceHoursLike, weekday: number): number | null {
  const periods = hours?.periods
  if (!Array.isArray(periods) || periods.length === 0) return null
  // Abierto 24/7: un único periodo sin cierre → nunca cierra.
  if (periods.length === 1 && periods[0]?.open && !periods[0]?.close) return null
  const closes: number[] = []
  for (const p of periods) {
    if (p?.open?.day !== weekday || !p?.close) continue
    let c = (p.close.hour ?? 0) * 60 + (p.close.minute ?? 0)
    if (p.close.day != null && p.close.day !== weekday) c += 24 * 60 // cierra de madrugada
    closes.push(c)
  }
  return closes.length ? Math.max(...closes) : null
}
