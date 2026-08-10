import { createClient } from '@/lib/supabase/server'

export type PlaceCategory =
  | 'attraction' | 'nature' | 'food' | 'hotel' | 'transport'
  | 'event' | 'shopping' | 'nightlife' | 'sport' | 'wellness' | 'custom'

export interface Place {
  id: string
  trip_id: string
  trip_day_id: string | null
  title: string
  category: PlaceCategory
  notes: string | null
  address: string | null
  lat: number | null
  lng: number | null
  google_place_id: string | null
  photo_url: string | null
  start_time: string | null
  end_time: string | null
  duration_min: number | null
  /** Origen de duration_min: 'manual' (el usuario la editó), 'ai' (imputada
   *  por el asistente) o null (todavía no hay nada, se usa el default de
   *  categoría). Controla si el chip de estancia se muestra firme o con "~". */
  duration_source: string | null
  cost: number | null
  is_shared: boolean
  split_count: number
  segment_note: string | null
  sort_order: number
  /** ⭐ parada imprescindible — el sugeridor de saltos nunca la propone saltar. */
  starred: boolean
  /** Modo de trayecto elegido para el tramo que SALE de esta parada (persistente). */
  next_mode: string | null
  /** De quién es este gasto NO compartido (Ronda O, migración 036) — null =
   *  del dueño del viaje (fallback en código, gastos antiguos sin backfill).
   *  Un gasto compartido (is_shared) se reparte igual, independientemente de esto. */
  paid_by: string | null
}

export interface DayWithPlaces {
  id: string
  trip_id: string
  day_number: number
  date: string | null
  title: string | null
  /** Override del fin del día (min desde medianoche); null = hereda el del viaje. */
  day_end_min: number | null
  /** Override del inicio del día (min desde medianoche); null = hereda el del viaje. */
  day_start_min: number | null
  places: Place[]
}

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
    .select('id, trip_id, trip_day_id, title, category, notes, address, lat, lng, google_place_id, photo_url, start_time, end_time, duration_min, duration_source, cost, is_shared, split_count, segment_note, sort_order, starred, next_mode, paid_by')
    .eq('trip_id', tripId)
    .order('sort_order') as any) as { data: Place[] | null; error: { message: string } | null }

  if (placesError) throw placesError

  const placesByDay = new Map<string, Place[]>()
  for (const day of days) placesByDay.set(day.id, [])
  for (const place of places ?? []) {
    if (place.trip_day_id && placesByDay.has(place.trip_day_id)) {
      placesByDay.get(place.trip_day_id)!.push(place as Place)
    }
  }

  return days.map(day => ({
    ...day,
    places: placesByDay.get(day.id) ?? [],
  }))
}
