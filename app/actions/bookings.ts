'use server'
import { createClient } from '@/lib/supabase/server'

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
}

export async function getTripBookings(tripId: string): Promise<{ available: boolean; bookings: TripBooking[] }> {
  const supabase = await createClient()
  const { data, error } = await (supabase as any)
    .from('trip_bookings')
    .select('*')
    .eq('trip_id', tripId)
    .order('booking_date', { ascending: true, nullsFirst: false })
  if (error) return { available: false, bookings: [] } // pre-migración
  return { available: true, bookings: (data ?? []) as TripBooking[] }
}

export async function createTripBooking(input: {
  tripId: string
  kind: BookingKind
  title: string
  bookingDate?: string | null
  bookingTime?: string | null
  endDate?: string | null
  location?: string | null
  confirmationNo?: string | null
  cost?: number | null
  isShared?: boolean
  splitCount?: number
}): Promise<TripBooking | null> {
  const title = input.title.trim()
  if (!title) return null
  const supabase = await createClient()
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
      is_shared:       input.isShared ?? false,
      split_count:     input.isShared ? Math.max(2, input.splitCount ?? 2) : 1,
    })
    .select('*')
    .single()
  return error ? null : (data as TripBooking)
}

/** Edición mínima desde la tarjeta (Ronda H): coste + reparto — el resto de
 *  campos de la reserva no tiene editor todavía (solo alta + borrado). */
export async function updateTripBooking(
  bookingId: string,
  tripId: string,
  input: { cost: number | null; isShared: boolean; splitCount: number; paidBy?: string | null },
): Promise<void> {
  const supabase = await createClient()
  const { error } = await (supabase as any)
    .from('trip_bookings')
    .update({
      cost: input.cost, is_shared: input.isShared, split_count: input.splitCount,
      ...(input.paidBy !== undefined && { paid_by: input.paidBy }),
    })
    .eq('id', bookingId)
    .eq('trip_id', tripId)
  // Error PLANO con solo el mensaje (lección Bug D / updatePlaceDuration) —
  // el PostgrestError crudo no sobrevive limpio el límite de la server action.
  if (error) throw new Error(error.message)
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
