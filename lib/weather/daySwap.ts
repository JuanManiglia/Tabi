// Propuesta de cambiar un día de lluvia por otro seco del mismo viaje.
// Módulo PURO: sin red, sin next/*, sin React. No muta la entrada.

export type SwapDay = {
  id: string
  number: number
  date: string | null // 'YYYY-MM-DD'
  // Tiene algo comprometido (entrada, reserva, hora fija, parada ya visitada): no se toca.
  locked: boolean
  // Al cambiar, alguna parada caería en un día u hora en que está cerrada.
  hoursClash?: boolean
  center: { lat: number; lng: number } | null // punto medio de sus paradas
  outdoor: number // paradas que se sabe que son al aire libre
  rainy: boolean | null // llueve en horas de visita; null = sin previsión
}

// Dos días son "la misma zona" si sus paradas quedan a menos de esto: cambiar
// Kioto por Tokio no arregla nada.
export const SAME_AREA_KM = 25

function kmBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dLat = (a.lat - b.lat) * 111.32
  const dLng = (a.lng - b.lng) * 111.32 * Math.cos((a.lat * Math.PI) / 180)
  return Math.hypot(dLat, dLng)
}

function daysApart(a: string, b: string): number {
  return Math.abs(Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 86_400_000
}

// `wet` = paradas del día actual que coinciden con la lluvia. Devuelve el día por
// el que conviene cambiarlo, o null. Solo días de hoy en adelante, secos, de la
// misma zona, sin nada comprometido y que se mojarían menos que el actual.
export function proposeDaySwap(current: SwapDay, wet: number, others: SwapDay[], today: string): SwapDay | null {
  if (wet <= 0 || current.locked || !current.date || current.date < today || !current.center) return null
  const from = current.date
  const center = current.center
  const ok = others.filter(d =>
    d.id !== current.id && !d.locked && !d.hoursClash && d.date != null && d.date >= today && d.rainy === false
    && d.center != null && kmBetween(center, d.center) <= SAME_AREA_KM
    && d.outdoor < wet)
  if (ok.length === 0) return null
  // El que menos se moja al pasar al día de lluvia; en empate, el más cercano en fecha.
  return ok.sort((a, b) => a.outdoor - b.outdoor || daysApart(from, a.date!) - daysApart(from, b.date!) || a.number - b.number)[0]
}
