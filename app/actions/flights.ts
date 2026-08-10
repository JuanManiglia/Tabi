'use server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { type Flight, type TransportType } from '@/lib/trips/flights'

export interface FlightInput {
  tripId: string
  transportType?: TransportType | null
  airline?: string | null
  flightNumber?: string | null
  departureAirport?: string | null
  departureCity?: string | null
  departureDate?: string | null
  departureTime?: string | null
  arrivalAirport?: string | null
  arrivalCity?: string | null
  arrivalDate?: string | null
  arrivalTime?: string | null
  confirmationNo?: string | null
  cost?: number | null
  notes?: string | null
  isShared?: boolean
  splitCount?: number
}

export async function createFlight(input: FlightInput): Promise<Flight> {
  const supabase = await createClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = supabase as any

  const { data: existing } = await sb
    .from('flights')
    .select('sort_order')
    .eq('trip_id', input.tripId)
    .order('sort_order', { ascending: false })
    .limit(1)
  const maxOrder: number = existing?.[0]?.sort_order ?? -1

  const { data, error } = await sb
    .from('flights')
    .insert({
      trip_id:           input.tripId,
      airline:           input.airline           ?? null,
      flight_number:     input.flightNumber      ?? null,
      departure_airport: input.departureAirport  ?? null,
      departure_city:    input.departureCity     ?? null,
      departure_date:    input.departureDate     ?? null,
      departure_time:    input.departureTime     ?? null,
      arrival_airport:   input.arrivalAirport    ?? null,
      arrival_city:      input.arrivalCity       ?? null,
      arrival_date:      input.arrivalDate       ?? null,
      arrival_time:      input.arrivalTime       ?? null,
      confirmation_no:   input.confirmationNo    ?? null,
      cost:              input.cost              ?? null,
      notes:             input.notes             ?? null,
      sort_order:        maxOrder + 1,
      is_shared:         input.isShared ?? false,
      split_count:       input.isShared ? Math.max(2, input.splitCount ?? 2) : 1,
    })
    .select('*')
    .single()
  if (error) throw error

  // Set transport_type best-effort: the base insert above never depends on the
  // column, so adding a flight keeps working even if migration 019 hasn't been
  // applied yet. Once the column exists, the type (train/bus) persists.
  const type = input.transportType ?? 'flight'
  if (type !== 'flight') {
    const { error: typeErr } = await sb.from('flights').update({ transport_type: type }).eq('id', data.id)
    if (!typeErr) data.transport_type = type
    else data.transport_type = type // reflect choice in this session even if column missing
  }

  revalidatePath(`/trips/${input.tripId}`)
  return data as Flight
}

/** Edición mínima desde la tarjeta (Ronda H): coste + reparto — el resto de
 *  campos del vuelo no tiene editor todavía (solo alta + borrado). */
export async function updateFlight(
  flightId: string,
  tripId: string,
  input: { cost: number | null; isShared: boolean; splitCount: number; paidBy?: string | null },
): Promise<void> {
  const supabase = await createClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any)
    .from('flights')
    .update({
      cost: input.cost, is_shared: input.isShared, split_count: input.splitCount,
      ...(input.paidBy !== undefined && { paid_by: input.paidBy }),
    })
    .eq('id', flightId)
    .eq('trip_id', tripId)
  // Error PLANO con solo el mensaje (lección Bug D / updatePlaceDuration) —
  // el PostgrestError crudo no sobrevive limpio el límite de la server action.
  if (error) throw new Error(error.message)
  revalidatePath(`/trips/${tripId}`)
}

export async function deleteFlight(flightId: string, tripId: string): Promise<void> {
  const supabase = await createClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any)
    .from('flights')
    .delete()
    .eq('id', flightId)
    .eq('trip_id', tripId)
  if (error) throw error
  revalidatePath(`/trips/${tripId}`)
}
