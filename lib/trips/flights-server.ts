import { createClient } from '@/lib/supabase/server'
import { type Flight } from './flights'

export async function getTripFlights(tripId: string): Promise<Flight[]> {
  const supabase = await createClient()
  const { data, error } = await (supabase as any)
    .from('flights')
    .select('*')
    .eq('trip_id', tripId)
    .order('departure_date', { ascending: true, nullsFirst: false })
    .order('departure_time', { ascending: true, nullsFirst: false })
  if (error) throw error
  const flights = (data ?? []) as Flight[]

  // Ronda S — participantes del reparto (migración 039), en una consulta
  // APARTE y best-effort: mismo patrón que lib/trips/places.ts (Ronda R7) —
  // si expense_split_members no existe todavía, esto falla solo y los
  // vuelos quedan con split_member_ids undefined (reparto dinámico de
  // siempre entre todos, ver computeBudgetTotals).
  try {
    const splitByFlightId = new Map<string, string[]>()
    const { data: splitRows } = await (supabase as any)
      .from('expense_split_members')
      .select('parent_id, user_id')
      .eq('trip_id', tripId)
      .eq('parent_type', 'flight')
    for (const row of (splitRows ?? []) as { parent_id: string; user_id: string }[]) {
      const list = splitByFlightId.get(row.parent_id) ?? []
      list.push(row.user_id)
      splitByFlightId.set(row.parent_id, list)
    }
    for (const f of flights) f.split_member_ids = splitByFlightId.get(f.id) ?? undefined
  } catch { /* pre-migración 039 — sin participantes, como hoy */ }

  return flights
}
