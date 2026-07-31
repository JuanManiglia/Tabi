export interface Accommodation {
  id: string
  trip_id: string
  name: string
  address: string | null
  lat: number | null
  lng: number | null
  check_in_date: string   // YYYY-MM-DD
  check_out_date: string  // YYYY-MM-DD
  check_in_time: string | null   // HH:MM
  check_out_time: string | null  // HH:MM
  confirmation_no: string | null
  cost: number | null
  notes: string | null
  photo_url: string | null
  created_at: string | null
  /** Gasto compartido entre split_count personas (ver migración 033) — mismo
   *  significado que en `places` (ExpenseSheet). */
  is_shared: boolean
  split_count: number
}

/** Returns the accommodation where the user slept on the night before `dayDate`. */
export function getStayForDay(accommodations: Accommodation[], dayDate: string | null): Accommodation | null {
  if (!dayDate) return null
  return accommodations.find(a => a.check_in_date < dayDate && a.check_out_date >= dayDate) ?? null
}

/** Returns the accommodation being checked into on `dayDate`. */
export function getCheckInForDay(accommodations: Accommodation[], dayDate: string | null): Accommodation | null {
  if (!dayDate) return null
  return accommodations.find(a => a.check_in_date === dayDate) ?? null
}

/** Returns the accommodation being checked out of on `dayDate`. */
export function getCheckOutForDay(accommodations: Accommodation[], dayDate: string | null): Accommodation | null {
  if (!dayDate) return null
  return accommodations.find(a => a.check_out_date === dayDate) ?? null
}
