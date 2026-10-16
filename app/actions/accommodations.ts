'use server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { type Accommodation } from '@/lib/trips/accommodations'
import { type SplitMode } from '@/lib/trips/budget'
import { actionResult, dbError, type ActionResult } from '@/lib/actions/result'
import { writeAmountOriginal } from '@/lib/actions/amountOriginal'
import { type AmountOriginal } from '@/lib/currency/convert'

export type AccommodationInput = {
  tripId: string
  name: string
  address?: string | null
  lat?: number | null
  lng?: number | null
  checkInDate: string
  checkOutDate: string
  checkInTime?: string | null
  checkOutTime?: string | null
  confirmationNo?: string | null
  cost?: number | null
  notes?: string | null
  isShared?: boolean
  splitCount?: number
  /** Ronda O — de quién es el gasto (null = del dueño del viaje). */
  paidBy?: string | null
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

async function createAccommodationImpl(input: AccommodationInput): Promise<Accommodation> {
  const supabase = await createClient()
  const isShared = input.splitMode !== undefined ? input.splitMode !== 'personal' : (input.isShared ?? false)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from('accommodations')
    .insert({
      trip_id:         input.tripId,
      name:            input.name,
      address:         input.address ?? null,
      lat:             input.lat ?? null,
      lng:             input.lng ?? null,
      check_in_date:   input.checkInDate,
      check_out_date:  input.checkOutDate,
      check_in_time:   input.checkInTime ?? null,
      check_out_time:  input.checkOutTime ?? null,
      confirmation_no: input.confirmationNo ?? null,
      cost:            input.cost ?? null,
      notes:           input.notes ?? null,
      is_shared:       isShared,
      split_count:     isShared ? Math.max(2, input.splitCount ?? 2) : 1,
      ...(input.splitMode !== undefined && { split_mode: input.splitMode }),
    })
    .select()
    .single()
  if (error) throw dbError(error)
  const accommodation = data as unknown as Accommodation

  // Ronda S4 — importe original (migración 042), APARTE y best-effort.
  if (input.original && await writeAmountOriginal(supabase, 'accommodations', accommodation.id, input.tripId, input.original)) {
    accommodation.amount_original = input.original.amount
    accommodation.currency_original = input.original.currency
  }

  // Ronda S — participantes del reparto (migración 039), APARTE del insert
  // principal (que ya tuvo éxito) y best-effort: si expense_split_members no
  // existe todavía, falla solo y el alojamiento queda con el reparto de
  // siempre (÷N dinámico entre todos, ver computeBudgetTotals).
  if (input.splitMemberIds && input.splitMemberIds.length > 0 && isShared) {
    try {
      await (supabase as any).from('expense_split_members').insert(
        input.splitMemberIds.map(userId => ({ parent_type: 'accommodation', parent_id: accommodation.id, trip_id: input.tripId, user_id: userId })),
      )
      accommodation.split_member_ids = input.splitMemberIds
    } catch { /* pre-migración 039 */ }
  }

  revalidatePath(`/trips/${input.tripId}`)
  return accommodation
}

/** Devuelve el resultado en vez de lanzar: en producción Next sanitiza los
 *  errores lanzados y el cliente no vería el mensaje real (ver lib/actions/result.ts). */
export async function createAccommodation(input: AccommodationInput): Promise<ActionResult<Accommodation>> {
  return actionResult(() => createAccommodationImpl(input))
}

async function updateAccommodationImpl(id: string, tripId: string, input: Partial<AccommodationInput>): Promise<void> {
  const supabase = await createClient()
  // Ronda S2 — si viene splitMode, MANDA sobre isShared (single source of truth).
  const isShared = input.splitMode !== undefined ? input.splitMode !== 'personal' : input.isShared
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any)
    .from('accommodations')
    .update({
      ...(input.name           !== undefined && { name: input.name }),
      ...(input.address        !== undefined && { address: input.address }),
      ...(input.lat            !== undefined && { lat: input.lat }),
      ...(input.lng            !== undefined && { lng: input.lng }),
      ...(input.checkInDate    !== undefined && { check_in_date: input.checkInDate }),
      ...(input.checkOutDate   !== undefined && { check_out_date: input.checkOutDate }),
      ...(input.checkInTime    !== undefined && { check_in_time: input.checkInTime }),
      ...(input.checkOutTime   !== undefined && { check_out_time: input.checkOutTime }),
      ...(input.confirmationNo !== undefined && { confirmation_no: input.confirmationNo }),
      ...(input.cost           !== undefined && { cost: input.cost }),
      ...(input.notes          !== undefined && { notes: input.notes }),
      ...(isShared             !== undefined && { is_shared: isShared }),
      ...(input.splitCount     !== undefined && { split_count: input.splitCount }),
      ...(input.paidBy         !== undefined && { paid_by: input.paidBy }),
      ...(input.splitMode      !== undefined && { split_mode: input.splitMode }),
    })
    .eq('id', id)
    .eq('trip_id', tripId)
  // Error PLANO con solo el mensaje — el PostgrestError crudo no sobrevive
  // limpio el límite de la server action (lección Bug D / updatePlaceDuration).
  if (error) throw dbError(error)

  // Ronda S4 — importe original (migración 042), APARTE y best-effort.
  await writeAmountOriginal(supabase, 'accommodations', id, tripId, input.original)

  // Ronda S — participantes del reparto (migración 039), APARTE de la
  // escritura principal (que ya tuvo éxito): best-effort, mismo patrón que
  // updatePlaceExpense (delete + insert solo si hay subconjunto).
  if (input.splitMemberIds !== undefined) {
    try {
      const sb = supabase as any
      await sb.from('expense_split_members').delete().eq('parent_type', 'accommodation').eq('parent_id', id)
      if (isShared && input.splitMemberIds && input.splitMemberIds.length > 0) {
        await sb.from('expense_split_members').insert(
          input.splitMemberIds.map(userId => ({ parent_type: 'accommodation', parent_id: id, trip_id: tripId, user_id: userId })),
        )
      }
    } catch { /* pre-migración 039 — el reparto sigue siendo dinámico entre todos, como hoy */ }
  }

  revalidatePath(`/trips/${tripId}`)
}

export async function updateAccommodation(...args: Parameters<typeof updateAccommodationImpl>): Promise<ActionResult> {
  return actionResult(() => updateAccommodationImpl(...args))
}

export async function deleteAccommodation(id: string, tripId: string): Promise<void> {
  const supabase = await createClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any)
    .from('accommodations')
    .delete()
    .eq('id', id)
    .eq('trip_id', tripId)
  if (error) throw new Error(error.message)
  revalidatePath(`/trips/${tripId}`)
}
