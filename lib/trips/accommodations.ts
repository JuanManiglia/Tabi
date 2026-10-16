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
  /** De quién es este gasto NO compartido (Ronda O, migración 036) — null =
   *  del dueño del viaje. Mismo significado que en `places`. */
  paid_by: string | null
  /** Ronda S (migración 039) — ids de quienes participan en este gasto
   *  compartido (expense_split_members, parent_type='accommodation').
   *  undefined/[] = sin filas → reparto dinámico entre los miembros
   *  actuales del viaje (ver lib/trips/budget.ts). Best-effort: pre-039
   *  queda undefined y todo sigue como hoy. */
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

/** Returns where the user SLEEPS on the night of `dayDate` — the hotel checked
 *  INTO that day if there is one (even on a same-day hotel-change, where a
 *  different accommodation also checks out that morning — getStayForDay alone
 *  would wrongly return the one being left). Falls back to the ongoing stay
 *  unless it also checks out `dayDate` with nothing booked after (last night
 *  of that stay, e.g. departure day): then there's no hotel that night. */
export function getNightStayForDay(accommodations: Accommodation[], dayDate: string | null): Accommodation | null {
  if (!dayDate) return null
  const checkIn = getCheckInForDay(accommodations, dayDate)
  if (checkIn) return checkIn
  const stay = getStayForDay(accommodations, dayDate)
  return stay && stay.check_out_date !== dayDate ? stay : null
}
