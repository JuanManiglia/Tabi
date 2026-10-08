'use server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { type Accommodation } from '@/lib/trips/accommodations'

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
}

export async function createAccommodation(input: AccommodationInput): Promise<Accommodation> {
  const supabase = await createClient()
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
      is_shared:       input.isShared ?? false,
      split_count:     input.isShared ? Math.max(2, input.splitCount ?? 2) : 1,
    })
    .select()
    .single()
  if (error) throw error
  const accommodation = data as unknown as Accommodation

  // Ronda S — participantes del reparto (migración 039), APARTE del insert
  // principal (que ya tuvo éxito) y best-effort: si expense_split_members no
  // existe todavía, falla solo y el alojamiento queda con el reparto de
  // siempre (÷N dinámico entre todos, ver computeBudgetTotals).
  if (input.splitMemberIds && input.splitMemberIds.length > 0 && input.isShared) {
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

export async function updateAccommodation(id: string, tripId: string, input: Partial<AccommodationInput>): Promise<void> {
  const supabase = await createClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any)
    .from('accommodations')
    .update({
      ...(input.name           !== undefined && { name: input.name }),
      ...(input.address        !== undefined && { address: input.address }),
      ...(input.checkInDate    !== undefined && { check_in_date: input.checkInDate }),
      ...(input.checkOutDate   !== undefined && { check_out_date: input.checkOutDate }),
      ...(input.checkInTime    !== undefined && { check_in_time: input.checkInTime }),
      ...(input.checkOutTime   !== undefined && { check_out_time: input.checkOutTime }),
      ...(input.confirmationNo !== undefined && { confirmation_no: input.confirmationNo }),
      ...(input.cost           !== undefined && { cost: input.cost }),
      ...(input.notes          !== undefined && { notes: input.notes }),
      ...(input.isShared       !== undefined && { is_shared: input.isShared }),
      ...(input.splitCount     !== undefined && { split_count: input.splitCount }),
      ...(input.paidBy         !== undefined && { paid_by: input.paidBy }),
    })
    .eq('id', id)
    .eq('trip_id', tripId)
  // Error PLANO con solo el mensaje — el PostgrestError crudo no sobrevive
  // limpio el límite de la server action (lección Bug D / updatePlaceDuration).
  if (error) throw new Error(error.message)

  // Ronda S — participantes del reparto (migración 039), APARTE de la
  // escritura principal (que ya tuvo éxito): best-effort, mismo patrón que
  // updatePlaceExpense (delete + insert solo si hay subconjunto).
  if (input.splitMemberIds !== undefined) {
    try {
      const sb = supabase as any
      await sb.from('expense_split_members').delete().eq('parent_type', 'accommodation').eq('parent_id', id)
      if (input.isShared && input.splitMemberIds && input.splitMemberIds.length > 0) {
        await sb.from('expense_split_members').insert(
          input.splitMemberIds.map(userId => ({ parent_type: 'accommodation', parent_id: id, trip_id: tripId, user_id: userId })),
        )
      }
    } catch { /* pre-migración 039 — el reparto sigue siendo dinámico entre todos, como hoy */ }
  }

  revalidatePath(`/trips/${tripId}`)
}

export async function deleteAccommodation(id: string, tripId: string): Promise<void> {
  const supabase = await createClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any)
    .from('accommodations')
    .delete()
    .eq('id', id)
    .eq('trip_id', tripId)
  if (error) throw error
  revalidatePath(`/trips/${tripId}`)
}
