// Tipos puros de reservas — sin servidor, para que el motor puro (budget…)
// funcione también en la app nativa. app/actions/bookings.ts los reexporta.

export type BookingKind = 'car' | 'tour' | 'ticket' | 'restaurant' | 'other'

export type TripBooking = {
  id: string
  trip_id: string
  kind: BookingKind
  title: string
  booking_date: string | null
  booking_time: string | null
  end_date: string | null
  location: string | null
  confirmation_no: string | null
  cost: number | null
  notes: string | null
  /** Gasto compartido entre split_count personas (ver migración 033) — mismo
   *  significado que en `places` (ExpenseSheet). */
  is_shared: boolean
  split_count: number
  /** De quién es este gasto NO compartido (Ronda O, migración 036) — null =
   *  del dueño del viaje. Mismo significado que en `places`. */
  paid_by: string | null
  /** Ronda S (migración 039) — ids de quienes participan en este gasto
   *  compartido (expense_split_members, parent_type='trip_booking').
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
