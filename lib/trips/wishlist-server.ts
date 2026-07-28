import { createClient } from '@/lib/supabase/server'
import { type Place } from './places'

const PLACE_SELECT = 'id, trip_id, trip_day_id, title, category, notes, address, lat, lng, google_place_id, photo_url, start_time, end_time, duration_min, duration_source, cost, is_shared, split_count, segment_note, sort_order, starred, next_mode'

export async function getWishlistPlaces(tripId: string): Promise<Place[]> {
  const supabase = await createClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from('places')
    .select(PLACE_SELECT)
    .eq('trip_id', tripId)
    .is('trip_day_id', null)
    .order('sort_order')
  if (error) throw error
  return (data ?? []) as Place[]
}
