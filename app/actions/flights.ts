'use server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { type Flight, type TransportType } from '@/lib/trips/flights'
import { type SplitMode } from '@/lib/trips/budget'
import { actionResult, dbError, type ActionResult } from '@/lib/actions/result'
import { writeAmountOriginal } from '@/lib/actions/amountOriginal'
import { type AmountOriginal } from '@/lib/currency/convert'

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
}

async function createFlightImpl(input: FlightInput): Promise<Flight> {
  const supabase = await createClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = supabase as any
  const isShared = input.splitMode !== undefined ? input.splitMode !== 'personal' : (input.isShared ?? false)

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
      is_shared:         isShared,
      split_count:       isShared ? Math.max(2, input.splitCount ?? 2) : 1,
      ...(input.splitMode !== undefined && { split_mode: input.splitMode }),
    })
    .select('*')
    .single()
  if (error) throw dbError(error)

  // Set transport_type best-effort: the base insert above never depends on the
  // column, so adding a flight keeps working even if migration 019 hasn't been
  // applied yet. Once the column exists, the type (train/bus) persists.
  const type = input.transportType ?? 'flight'
  if (type !== 'flight') {
    const { error: typeErr } = await sb.from('flights').update({ transport_type: type }).eq('id', data.id)
    if (!typeErr) data.transport_type = type
    else data.transport_type = type // reflect choice in this session even if column missing
  }

  // Ronda S4 — importe original (migración 042), APARTE y best-effort.
  if (input.original && await writeAmountOriginal(sb, 'flights', data.id, input.tripId, input.original)) {
    data.amount_original = input.original.amount
    data.currency_original = input.original.currency
  }

  // Ronda S — participantes del reparto (migración 039), APARTE del insert
  // principal (que ya tuvo éxito) y best-effort: si expense_split_members no
  // existe todavía, falla solo y el vuelo queda con el reparto de siempre
  // (÷N dinámico entre todos, ver computeBudgetTotals).
  if (input.splitMemberIds && input.splitMemberIds.length > 0 && isShared) {
    try {
      await sb.from('expense_split_members').insert(
        input.splitMemberIds.map(userId => ({ parent_type: 'flight', parent_id: data.id, trip_id: input.tripId, user_id: userId })),
      )
      data.split_member_ids = input.splitMemberIds
    } catch { /* pre-migración 039 */ }
  }

  revalidatePath(`/trips/${input.tripId}`)
  return data as Flight
}

/** Devuelve el resultado en vez de lanzar: en producción Next sanitiza los
 *  errores lanzados y el cliente no vería el mensaje real (ver lib/actions/result.ts). */
export async function createFlight(input: FlightInput): Promise<ActionResult<Flight>> {
  return actionResult(() => createFlightImpl(input))
}

/** Edición de un transporte (Ronda H: coste + reparto; Ronda S5: TODOS los
 *  campos). Todo es opcional: undefined = no tocar la columna, así el atajo de
 *  coste de la tarjeta (CostEditor) sigue mandando solo coste + reparto. */
export type FlightUpdateInput = Partial<Omit<FlightInput, 'tripId'>> & {
  paidBy?: string | null
}

async function updateFlightImpl(
  flightId: string,
  tripId: string,
  input: FlightUpdateInput,
): Promise<void> {
  const supabase = await createClient()
  const isShared = input.splitMode !== undefined ? input.splitMode !== 'personal' : input.isShared
  // transport_type va en el mismo update: la 019 existe desde hace meses.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any)
    .from('flights')
    .update({
      ...(input.transportType     !== undefined && { transport_type: input.transportType ?? 'flight' }),
      ...(input.airline           !== undefined && { airline: input.airline }),
      ...(input.flightNumber      !== undefined && { flight_number: input.flightNumber }),
      ...(input.departureAirport  !== undefined && { departure_airport: input.departureAirport }),
      ...(input.departureCity     !== undefined && { departure_city: input.departureCity }),
      ...(input.departureDate     !== undefined && { departure_date: input.departureDate }),
      ...(input.departureTime     !== undefined && { departure_time: input.departureTime }),
      ...(input.arrivalAirport    !== undefined && { arrival_airport: input.arrivalAirport }),
      ...(input.arrivalCity       !== undefined && { arrival_city: input.arrivalCity }),
      ...(input.arrivalDate       !== undefined && { arrival_date: input.arrivalDate }),
      ...(input.arrivalTime       !== undefined && { arrival_time: input.arrivalTime }),
      ...(input.confirmationNo    !== undefined && { confirmation_no: input.confirmationNo }),
      ...(input.cost              !== undefined && { cost: input.cost }),
      ...(input.notes             !== undefined && { notes: input.notes }),
      ...(isShared                !== undefined && { is_shared: isShared }),
      ...(input.splitCount        !== undefined && { split_count: input.splitCount }),
      ...(input.paidBy            !== undefined && { paid_by: input.paidBy }),
      ...(input.splitMode         !== undefined && { split_mode: input.splitMode }),
    })
    .eq('id', flightId)
    .eq('trip_id', tripId)
  // Error PLANO con solo el mensaje (lección Bug D / updatePlaceDuration) —
  // el PostgrestError crudo no sobrevive limpio el límite de la server action.
  if (error) throw dbError(error)

  // Ronda S4 — importe original (migración 042), APARTE y best-effort.
  await writeAmountOriginal(supabase, 'flights', flightId, tripId, input.original)

  // Ronda S — participantes del reparto (migración 039), APARTE de la
  // escritura principal (que ya tuvo éxito): best-effort, mismo patrón que
  // updatePlaceExpense (delete + insert solo si hay subconjunto).
  if (input.splitMemberIds !== undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const sb = supabase as any
      await sb.from('expense_split_members').delete().eq('parent_type', 'flight').eq('parent_id', flightId)
      if (isShared !== false && input.splitMemberIds && input.splitMemberIds.length > 0) {
        await sb.from('expense_split_members').insert(
          input.splitMemberIds.map(userId => ({ parent_type: 'flight', parent_id: flightId, trip_id: tripId, user_id: userId })),
        )
      }
    } catch { /* pre-migración 039 — el reparto sigue siendo dinámico entre todos, como hoy */ }
  }

  revalidatePath(`/trips/${tripId}`)
}

export async function updateFlight(...args: Parameters<typeof updateFlightImpl>): Promise<ActionResult> {
  return actionResult(() => updateFlightImpl(...args))
}

export async function deleteFlight(flightId: string, tripId: string): Promise<void> {
  const supabase = await createClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any)
    .from('flights')
    .delete()
    .eq('id', flightId)
    .eq('trip_id', tripId)
  if (error) throw new Error(error.message)
  revalidatePath(`/trips/${tripId}`)
}
