'use server'
import { createClient } from '@/lib/supabase/server'
import { type SplitMode } from '@/lib/trips/budget'
import { actionResult, dbError, type ActionResult } from '@/lib/actions/result'
import { writeAmountOriginal } from '@/lib/actions/amountOriginal'
import { type AmountOriginal } from '@/lib/currency/convert'

// Reservas genéricas (coche, tour, entrada, restaurante, otra) — ver
// supabase/migrations/026_trip_bookings.sql. Cast (sb as any): tablas nuevas
// fuera de los tipos generados.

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

export async function getTripBookings(tripId: string): Promise<{ available: boolean; bookings: TripBooking[] }> {
  const supabase = await createClient()
  const { data, error } = await (supabase as any)
    .from('trip_bookings')
    .select('*')
    .eq('trip_id', tripId)
    .order('booking_date', { ascending: true, nullsFirst: false })
  if (error) return { available: false, bookings: [] } // pre-migración
  const bookings = (data ?? []) as TripBooking[]

  // Ronda S — participantes del reparto (migración 039), en una consulta
  // APARTE y best-effort: si expense_split_members no existe todavía, esto
  // falla solo y las reservas quedan con split_member_ids undefined — el
  // reparto cae al de siempre (ver computeBudgetTotals). Mismo patrón que
  // lib/trips/places.ts (Ronda R7).
  try {
    const splitByBookingId = new Map<string, string[]>()
    const { data: splitRows } = await (supabase as any)
      .from('expense_split_members')
      .select('parent_id, user_id')
      .eq('trip_id', tripId)
      .eq('parent_type', 'trip_booking')
    for (const row of (splitRows ?? []) as { parent_id: string; user_id: string }[]) {
      const list = splitByBookingId.get(row.parent_id) ?? []
      list.push(row.user_id)
      splitByBookingId.set(row.parent_id, list)
    }
    for (const b of bookings) b.split_member_ids = splitByBookingId.get(b.id) ?? undefined
  } catch { /* pre-migración 039 — sin participantes, como hoy */ }

  return { available: true, bookings }
}

async function createTripBookingImpl(input: {
  tripId: string
  kind: BookingKind
  title: string
  bookingDate?: string | null
  bookingTime?: string | null
  endDate?: string | null
  location?: string | null
  confirmationNo?: string | null
  cost?: number | null
  /** Ronda S4 — nota libre (la columna existe desde la 026); al extraer de un
   *  email lleva "para N personas" y el horario de llegada. */
  notes?: string | null
  isShared?: boolean
  splitCount?: number
  /** Ronda S (migración 039) — participantes del reparto, si se usó el
   *  picker de checkboxes. undefined = sin participantes concretos (reparto
   *  dinámico de siempre); best-effort, igual que updatePlaceExpense. */
  splitMemberIds?: string[] | null
  /** Ronda S2 (migración 040) — modo de reparto explícito; si viene, MANDA
   *  sobre isShared recibido (is_shared = splitMode !== 'personal'). */
  splitMode?: SplitMode | null
  /** Ronda S4 (migración 042) — importe original si se tecleó en otra moneda
   *  que la del viaje. undefined = no tocar el que hubiera; null = borrarlo;
   *  objeto = guardarlo. Se escribe en una UPDATE APARTE y best-effort (sin la
   *  042 aplicada el coste se guarda igual, solo sin el original). */
  original?: AmountOriginal | null
}): Promise<TripBooking> {
  const title = input.title.trim()
  if (!title) throw new Error('Ponle un título a la reserva')
  const supabase = await createClient()
  const isShared = input.splitMode !== undefined ? input.splitMode !== 'personal' : (input.isShared ?? false)
  const { data, error } = await (supabase as any)
    .from('trip_bookings')
    .insert({
      trip_id:         input.tripId,
      kind:            input.kind,
      title,
      booking_date:    input.bookingDate || null,
      booking_time:    input.bookingTime || null,
      end_date:        input.endDate || null,
      location:        input.location?.trim() || null,
      confirmation_no: input.confirmationNo?.trim() || null,
      cost:            input.cost ?? null,
      notes:           input.notes?.trim() || null,
      is_shared:       isShared,
      split_count:     isShared ? Math.max(2, input.splitCount ?? 2) : 1,
      ...(input.splitMode !== undefined && { split_mode: input.splitMode }),
    })
    .select('*')
    .single()
  // D19 — antes devolvía null y la UI solo podía decir "¿está aplicada la 026?"
  if (error) throw dbError(error)
  const booking = data as TripBooking

  // Ronda S4 — importe original (migración 042), APARTE y best-effort.
  if (input.original && await writeAmountOriginal(supabase, 'trip_bookings', booking.id, input.tripId, input.original)) {
    booking.amount_original = input.original.amount
    booking.currency_original = input.original.currency
  }

  // Ronda S — participantes del reparto (migración 039), best-effort y APARTE
  // del insert principal (que ya tuvo éxito): si expense_split_members no
  // existe todavía, esto falla solo y la reserva queda con el reparto de
  // siempre (÷N dinámico entre todos, ver computeBudgetTotals).
  if (input.splitMemberIds && input.splitMemberIds.length > 0 && isShared) {
    try {
      await (supabase as any).from('expense_split_members').insert(
        input.splitMemberIds.map(userId => ({ parent_type: 'trip_booking', parent_id: booking.id, trip_id: input.tripId, user_id: userId })),
      )
      booking.split_member_ids = input.splitMemberIds
    } catch { /* pre-migración 039 */ }
  }

  return booking
}

/** Devuelve el resultado en vez de lanzar: en producción Next sanitiza los
 *  errores lanzados y el cliente no vería el mensaje real (ver lib/actions/result.ts). */
export async function createTripBooking(...args: Parameters<typeof createTripBookingImpl>): Promise<ActionResult<TripBooking>> {
  return actionResult(() => createTripBookingImpl(...args))
}

/** Edición de una reserva (Ronda H: coste + reparto; Ronda S5: TODOS los
 *  campos). Todo opcional: undefined = no tocar la columna, así el atajo de
 *  coste de la tarjeta (CostEditor) sigue mandando solo coste + reparto. */
export type TripBookingUpdateInput = {
  kind?: BookingKind
  title?: string
  bookingDate?: string | null
  bookingTime?: string | null
  endDate?: string | null
  location?: string | null
  confirmationNo?: string | null
  cost?: number | null
  notes?: string | null
  isShared?: boolean
  splitCount?: number
  paidBy?: string | null
  /** Ronda S (migración 039) — mismo contrato que updatePlaceExpense:
   *  undefined = no tocar filas existentes; null/[] = borrarlas (vuelve al
   *  reparto dinámico de siempre); array = subconjunto concreto. */
  splitMemberIds?: string[] | null
  /** Ronda S2 (migración 040) — modo de reparto explícito; si viene, MANDA
   *  sobre isShared recibido. */
  splitMode?: SplitMode | null
  /** Ronda S4 (migración 042) — ver createTripBooking.original. */
  original?: AmountOriginal | null
}

async function updateTripBookingImpl(
  bookingId: string,
  tripId: string,
  input: TripBookingUpdateInput,
): Promise<void> {
  const title = input.title !== undefined ? input.title.trim() : undefined
  if (title !== undefined && !title) throw new Error('Ponle un título a la reserva')
  const supabase = await createClient()
  const isShared = input.splitMode !== undefined ? input.splitMode !== 'personal' : input.isShared
  const { error } = await (supabase as any)
    .from('trip_bookings')
    .update({
      ...(input.kind           !== undefined && { kind: input.kind }),
      ...(title                !== undefined && { title }),
      ...(input.bookingDate    !== undefined && { booking_date: input.bookingDate || null }),
      ...(input.bookingTime    !== undefined && { booking_time: input.bookingTime || null }),
      ...(input.endDate        !== undefined && { end_date: input.endDate || null }),
      ...(input.location       !== undefined && { location: input.location?.trim() || null }),
      ...(input.confirmationNo !== undefined && { confirmation_no: input.confirmationNo?.trim() || null }),
      ...(input.cost           !== undefined && { cost: input.cost }),
      ...(input.notes          !== undefined && { notes: input.notes?.trim() || null }),
      ...(isShared             !== undefined && { is_shared: isShared }),
      ...(input.splitCount     !== undefined && { split_count: input.splitCount }),
      ...(input.paidBy         !== undefined && { paid_by: input.paidBy }),
      ...(input.splitMode      !== undefined && { split_mode: input.splitMode }),
    })
    .eq('id', bookingId)
    .eq('trip_id', tripId)
  // Error PLANO con solo el mensaje (lección Bug D / updatePlaceDuration) —
  // el PostgrestError crudo no sobrevive limpio el límite de la server action.
  if (error) throw dbError(error)

  // Ronda S4 — importe original (migración 042), APARTE y best-effort.
  await writeAmountOriginal(supabase, 'trip_bookings', bookingId, tripId, input.original)

  // Ronda S — participantes del reparto (migración 039), APARTE de la
  // escritura principal (que ya tuvo éxito): best-effort, mismo patrón que
  // updatePlaceExpense (delete + insert solo si hay subconjunto).
  if (input.splitMemberIds !== undefined) {
    try {
      const sb = supabase as any
      await sb.from('expense_split_members').delete().eq('parent_type', 'trip_booking').eq('parent_id', bookingId)
      if (isShared !== false && input.splitMemberIds && input.splitMemberIds.length > 0) {
        await sb.from('expense_split_members').insert(
          input.splitMemberIds.map(userId => ({ parent_type: 'trip_booking', parent_id: bookingId, trip_id: tripId, user_id: userId })),
        )
      }
    } catch { /* pre-migración 039 — el reparto sigue siendo dinámico entre todos, como hoy */ }
  }
}

export async function updateTripBooking(...args: Parameters<typeof updateTripBookingImpl>): Promise<ActionResult> {
  return actionResult(() => updateTripBookingImpl(...args))
}

export async function deleteTripBooking(bookingId: string, tripId: string): Promise<boolean> {
  const supabase = await createClient()
  const { error } = await (supabase as any)
    .from('trip_bookings')
    .delete()
    .eq('id', bookingId)
    .eq('trip_id', tripId)
  return !error
}
