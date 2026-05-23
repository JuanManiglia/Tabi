import { createClient } from '@/lib/supabase/server'
import { deriveStatus } from './utils'
import { type TripWithStatus } from './queries'

export async function getTripByShareToken(token: string): Promise<TripWithStatus | null> {
  const supabase = await createClient()

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from('trips')
    .select(`
      *,
      destinations:trip_destinations(city, country, lat, lng)
    `)
    .eq('share_token', token)
    .eq('is_public', true)
    .single()

  if (error) return null

  return {
    ...data,
    status: deriveStatus(data.start_date, data.end_date),
  }
}
