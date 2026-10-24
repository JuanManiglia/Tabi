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
  /** Ronda S7 — todos opcionales: un JSON antiguo no los trae. paid_by y
   *  added_by son ids de usuario y solo se conservan al importar si son de
   *  quien importa (ver exportRowForInsert). */
  paid_by?: string | null
  added_by?: string | null
  amount_original?: number | null
  currency_original?: string | null
}

/** Campos de reparto/importe comunes a hospedaje, transporte y reservas. */
interface CostExtras {
  is_shared?: boolean
  split_count?: number
  paid_by?: string | null
  split_mode?: 'personal' | 'group' | 'per_person' | null
  amount_original?: number | null
  currency_original?: string | null
}

export interface BookingExport extends CostExtras {
  kind: string
  title: string
  booking_date: string | null
  booking_time: string | null
  end_date: string | null
  location: string | null
  confirmation_no: string | null
  cost: number | null
  notes: string | null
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
    /** Ronda S7 — horario por defecto del viaje (min desde medianoche). */
    day_start_min?: number | null
    day_end_min?: number | null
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
    /** Ronda S7 — override del horario del día (null = hereda el del viaje). */
    day_start_min?: number | null
    day_end_min?: number | null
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
    photo_url?: string | null
  } & CostExtras>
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
    transport_type?: string | null
  } & CostExtras>
  // Optional: places not assigned to any day (trip_day_id = NULL).
  // Older export files won't have this — treated as an empty list on import.
  wishlist?: PlaceExport[]
  /** Ronda S7 — reservas (coche, tour, entrada…). JSON antiguo: ausente. */
  bookings?: BookingExport[]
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
    (d.wishlist === undefined || Array.isArray(d.wishlist)) &&
    (d.bookings === undefined || Array.isArray(d.bookings))
  )
}

// ─── Columnas que viajan en el JSON ──────────────────────────────────────────
// Listas EXPLÍCITAS (en vez de volcar la fila entera): el JSON no arrastra ids
// ni claves ajenas, y al importar nunca se inserta una columna que no esté aquí.
// Se leen de la BD con select('*') (lección 040: una columna que aún no exista
// en producción simplemente no viene) y solo se copian las claves presentes.

const COST_KEYS = ['is_shared', 'split_count', 'split_mode', 'paid_by', 'amount_original', 'currency_original'] as const

export const PLACE_EXPORT_KEYS = [
  'title', 'category', 'notes', 'address', 'lat', 'lng', 'google_place_id', 'photo_url',
  'start_time', 'end_time', 'duration_min', 'duration_source', 'cost', 'is_shared',
  'split_count', 'segment_note', 'sort_order', 'starred', 'next_mode',
  'split_mode', 'paid_by', 'added_by', 'amount_original', 'currency_original',
] as const

export const STAY_EXPORT_KEYS = [
  'name', 'address', 'lat', 'lng', 'check_in_date', 'check_out_date', 'check_in_time',
  'check_out_time', 'confirmation_no', 'cost', 'notes', 'photo_url', ...COST_KEYS,
] as const

export const FLIGHT_EXPORT_KEYS = [
  'airline', 'flight_number', 'departure_airport', 'departure_city', 'departure_date',
  'departure_time', 'arrival_airport', 'arrival_city', 'arrival_date', 'arrival_time',
  'confirmation_no', 'cost', 'notes', 'sort_order', 'transport_type', ...COST_KEYS,
] as const

export const BOOKING_EXPORT_KEYS = [
  'kind', 'title', 'booking_date', 'booking_time', 'end_date', 'location',
  'confirmation_no', 'cost', 'notes', ...COST_KEYS,
] as const

/** Copia solo las claves de `keys` que la fila trae (undefined = no existe). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function pickKeys<T = any>(row: any, keys: readonly string[]): T {
  const out: Record<string, unknown> = {}
  if (row && typeof row === 'object') {
    for (const k of keys) if (row[k] !== undefined) out[k] = row[k]
  }
  return out as T
}

/**
 * Fila lista para INSERT a partir de una fila de la BD o de un JSON importado.
 * - Solo columnas de `keys`.
 * - `amount_original`/`currency_original` salen aparte: la 042 puede no estar
 *   aplicada, así que se escriben después y best-effort (lib/actions/amountOriginal).
 * - `paid_by`/`added_by` son ids de otra persona: solo se conservan si son de
 *   quien importa; si no, null (= del dueño del viaje, el fallback de siempre).
 */
export function exportRowForInsert(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  src: any,
  keys: readonly string[],
  userId: string,
): { row: Record<string, unknown>; original: { amount: number; currency: string } | null } {
  const picked = pickKeys<Record<string, unknown>>(src, keys)
  const amount = picked.amount_original
  const currency = picked.currency_original
  delete picked.amount_original
  delete picked.currency_original
  for (const k of ['paid_by', 'added_by'] as const) {
    if (k in picked && picked[k] !== userId) picked[k] = null
  }
  const original = typeof amount === 'number' && typeof currency === 'string' && currency
    ? { amount, currency }
    : null
  return { row: picked, original }
}
