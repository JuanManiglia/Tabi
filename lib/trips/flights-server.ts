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
  return (data ?? []) as Flight[]
}
