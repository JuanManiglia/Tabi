'use server'
import { createClient } from '@/lib/supabase/server'

export interface TripSearchResult {
  id: string
  title: string
  cover_url: string | null
  start_date: string | null
  end_date: string | null
  destinations: Array<{ city: string; country: string }>
}

export async function getSearchableTrips(): Promise<TripSearchResult[]> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []

  const { data } = await supabase
    .from('trips')
    .select('id, title, cover_url, start_date, end_date, destinations:trip_destinations(city, country)')
    .eq('owner_id', user.id)
    .order('created_at', { ascending: false })
    .limit(50)

  return (data ?? []) as TripSearchResult[]
}
