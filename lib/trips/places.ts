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
  /** Ronda R (R6, migración 039) — quién creó el lugar/deseo. null = histórico
   *  (de antes de la migración) o el autor borró su cuenta; se trata como el
   *  dueño del viaje, mismo fallback que paid_by. undefined si el llamador no
   *  lo pidió (getTripItinerary no lo necesita hoy, solo la wishlist). */
  added_by?: string | null
  /** Ronda R (R6) — solo lo rellena getWishlistPlaces (nota social "X añadió
   *  N lugares esta semana"); undefined en cualquier otro sitio. */
  created_at?: string | null
  /** Ronda R (R7, migración 039) — ids de quienes participan en este gasto
   *  GRUPAL (expense_split_members). undefined o [] = sin filas en la tabla
   *  nueva → comportamiento de siempre (se reparte entre TODOS, vía
   *  split_count). Best-effort: si la 039 no está aplicada, queda undefined
   *  y todo sigue como hoy (ver computeBudgetTotals). */
  split_member_ids?: string[] | null
  /** Ronda S2 (migración 040) — modo de reparto explícito ('personal'|
   *  'group'|'per_person'). null/undefined = legacy, se deriva de is_shared
   *  (ver splitModeOf en lib/trips/budget.ts). */
  split_mode?: 'personal' | 'group' | 'per_person' | null
  /** Ronda S4 (migración 042) — importe tal como se tecleó si era de otra
   *  moneda que la del viaje ("¥ 3.450" → cost guardado ya convertido).
   *  undefined/null = tecleado en la moneda del viaje. Best-effort. */
  amount_original?: number | null
  currency_original?: string | null
}

/** Campos del día editables en cliente (título y horario del día) — parcheo optimista. */
export type DayPatch = Partial<Pick<DayWithPlaces, 'title' | 'day_start_min' | 'day_end_min'>>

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
