import { createClient } from '@/lib/supabase/server'

import { type Place, type DayWithPlaces } from './placeTypes'
export type { PlaceCategory, Place, DayPatch, DayWithPlaces, PlaceMap } from './placeTypes'

export async function getTripItinerary(tripId: string): Promise<DayWithPlaces[]> {
  const supabase = await createClient()

  const { data: days, error: daysError } = await supabase
    .from('trip_days')
    .select('id, trip_id, day_number, date, title, day_end_min, day_start_min')
    .eq('trip_id', tripId)
    .order('day_number')

  if (daysError) throw daysError
  if (!days || days.length === 0) return []

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: places, error: placesError } = await (supabase
    .from('places')
    // Hotfix Ronda S — select('*') en vez de la lista explícita: con la lista,
    // una columna que todavía no exista en producción (p. ej. split_mode antes
    // de aplicar la 040) tumbaba TODO el itinerario ("Algo salió mal cargando
    // tus viajes"). Con '*' la columna simplemente no viene y el código degrada
    // (splitModeOf deriva el modo de is_shared). Realtime ya entrega filas enteras.
    .select('*')
    .eq('trip_id', tripId)
    .order('sort_order') as any) as { data: Place[] | null; error: { message: string } | null }

  if (placesError) throw placesError

  // Ronda R (R7) — reparto por participantes (migración 039), best-effort y
  // EN UNA CONSULTA APARTE: si expense_split_members no existe todavía
  // (039 sin aplicar), esto falla solo y las paradas se quedan con
  // split_member_ids undefined — computeBudgetTotals cae al reparto de
  // siempre (÷split_count entre todos). Nunca rompe el itinerario entero.
  const splitByPlaceId = new Map<string, string[]>()
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: splitRows } = await (supabase as any)
      .from('expense_split_members')
      .select('parent_id, user_id')
      .eq('trip_id', tripId)
      .eq('parent_type', 'place')
    for (const row of (splitRows ?? []) as { parent_id: string; user_id: string }[]) {
      const list = splitByPlaceId.get(row.parent_id) ?? []
      list.push(row.user_id)
      splitByPlaceId.set(row.parent_id, list)
    }
  } catch { /* pre-migración 039 — sin participantes, como hoy */ }

  const placesByDay = new Map<string, Place[]>()
  for (const day of days) placesByDay.set(day.id, [])
  for (const place of places ?? []) {
    if (place.trip_day_id && placesByDay.has(place.trip_day_id)) {
      const p = place as Place
      p.split_member_ids = splitByPlaceId.get(p.id) ?? undefined
      placesByDay.get(place.trip_day_id)!.push(p)
    }
  }

  return days.map(day => ({
    ...day,
    places: placesByDay.get(day.id) ?? [],
  }))
}
