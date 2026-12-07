// Tipos puros de lugares/días — SIN dependencias de servidor, para que el
// motor puro (schedule, budget, compare…) también compile en la app nativa
// (mobile/). lib/trips/places.ts los reexporta, así que la web no cambia.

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

export type PlaceMap = Record<string, Place[]>
