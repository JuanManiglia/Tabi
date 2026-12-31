// Qué viaje destaca el inicio y cuántos días faltan. Puro (lo usa la app nativa):
// las fechas son días civiles 'YYYY-MM-DD' y `today` es la fecha local del móvil.

export type TripDates = { start_date: string | null; end_date: string | null }

export type TripTiming =
  | { phase: 'undated'; totalDays: null }
  | { phase: 'past'; totalDays: number }
  | { phase: 'now'; totalDays: number; dayNumber: number }
  | { phase: 'next'; totalDays: number; daysLeft: number }

const DAY_MS = 86_400_000

// Número de día en UTC: restar dos no sufre cambios de hora.
function dayIndex(iso: string | null): number | null {
  if (!iso) return null
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return null
  return Date.UTC(y, m - 1, d) / DAY_MS
}

export function tripTiming(trip: TripDates, today: string): TripTiming {
  const now = dayIndex(today)
  const start = dayIndex(trip.start_date)
  if (now == null || start == null) return { phase: 'undated', totalDays: null }
  // Sin fecha de fin (o anterior al inicio), el viaje dura un día.
  const end = Math.max(dayIndex(trip.end_date) ?? start, start)
  const totalDays = end - start + 1
  if (now > end) return { phase: 'past', totalDays }
  if (now >= start) return { phase: 'now', totalDays, dayNumber: now - start + 1 }
  return { phase: 'next', totalDays, daysLeft: start - now }
}

// El viaje en curso; si no hay, el siguiente en salir; si tampoco, ninguno.
// Ordenar por fecha de inicio basta: los que están en curso empezaron antes que
// cualquiera que esté por salir.
export function pickFeaturedTrip<T extends TripDates>(trips: T[], today: string): T | null {
  let best: T | null = null
  for (const trip of trips) {
    const { phase } = tripTiming(trip, today)
    if (phase !== 'now' && phase !== 'next') continue
    if (!best || trip.start_date!.slice(0, 10) < best.start_date!.slice(0, 10)) best = trip
  }
  return best
}
