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
  return (data ?? []) as unknown as Accommodation[]
}
