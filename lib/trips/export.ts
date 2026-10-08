export interface PlaceExport {
  title: string
  category: string
  notes: string | null
  address: string | null
  lat: number | null
  lng: number | null
  google_place_id: string | null
  photo_url: string | null
  start_time: string | null
  end_time: string | null
  duration_min: number | null
  duration_source: string | null
  cost: number | null
  is_shared: boolean
  split_count: number
  segment_note: string | null
  sort_order: number
  starred: boolean
  next_mode: string | null
  /** Ronda S2 (migración 040) — modo de reparto explícito. null/undefined =
   *  legacy, se deriva de is_shared al importar (ver splitModeOf). */
  split_mode?: 'personal' | 'group' | 'per_person' | null
}

export interface TripExportData {
  version: 1
  exported_at: string
  trip: {
    title: string
    cover_url: string | null
    start_date: string | null
    end_date: string | null
    currency: string | null
    budget: number | null
    notes: string | null
    template_description: string | null
  }
  destinations: Array<{
    city: string
    country: string
    lat: number | null
    lng: number | null
    sort_order: number
  }>
  days: Array<{
    day_number: number
    date: string | null
    title: string | null
    places: PlaceExport[]
  }>
  accommodations: Array<{
    name: string
    address: string | null
    lat: number | null
    lng: number | null
    check_in_date: string
    check_out_date: string
    check_in_time: string | null
    check_out_time: string | null
    confirmation_no: string | null
    cost: number | null
    notes: string | null
  }>
  flights: Array<{
    airline: string | null
    flight_number: string | null
    departure_airport: string | null
    departure_city: string | null
    departure_date: string | null
    departure_time: string | null
    arrival_airport: string | null
    arrival_city: string | null
    arrival_date: string | null
    arrival_time: string | null
    confirmation_no: string | null
    cost: number | null
    notes: string | null
    sort_order: number
  }>
  // Optional: places not assigned to any day (trip_day_id = NULL).
  // Older export files won't have this — treated as an empty list on import.
  wishlist?: PlaceExport[]
}

export function isTripExportData(v: unknown): v is TripExportData {
  if (typeof v !== 'object' || v === null) return false
  const d = v as Record<string, unknown>
  return (
    d.version === 1 &&
    typeof d.exported_at === 'string' &&
    typeof d.trip === 'object' && d.trip !== null &&
    Array.isArray(d.destinations) &&
    Array.isArray(d.days) &&
    Array.isArray(d.accommodations) &&
    Array.isArray(d.flights) &&
    (d.wishlist === undefined || Array.isArray(d.wishlist))
  )
}
