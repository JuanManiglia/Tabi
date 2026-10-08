import { createClient } from '@/lib/supabase/server'
import { type Accommodation } from './accommodations'

export async function getTripAccommodations(tripId: string): Promise<Accommodation[]> {
  const supabase = await createClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from('accommodations')
    .select('*')
    .eq('trip_id', tripId)
    .order('check_in_date')
  if (error) throw error
  const accommodations = (data ?? []) as unknown as Accommodation[]

  // Ronda S — participantes del reparto (migración 039), en una consulta
  // APARTE y best-effort: mismo patrón que lib/trips/places.ts (Ronda R7) —
  // si expense_split_members no existe todavía, esto falla solo y los
  // alojamientos quedan con split_member_ids undefined (reparto dinámico de
  // siempre entre todos, ver computeBudgetTotals).
  try {
    const splitByStayId = new Map<string, string[]>()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: splitRows } = await (supabase as any)
      .from('expense_split_members')
      .select('parent_id, user_id')
      .eq('trip_id', tripId)
      .eq('parent_type', 'accommodation')
    for (const row of (splitRows ?? []) as { parent_id: string; user_id: string }[]) {
      const list = splitByStayId.get(row.parent_id) ?? []
      list.push(row.user_id)
      splitByStayId.set(row.parent_id, list)
    }
    for (const a of accommodations) a.split_member_ids = splitByStayId.get(a.id) ?? undefined
  } catch { /* pre-migración 039 — sin participantes, como hoy */ }

  return accommodations
}
