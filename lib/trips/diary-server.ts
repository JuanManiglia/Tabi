import { createClient } from '@/lib/supabase/server'
import { type DiaryEntry } from './diary'

export async function getTripDiaryEntries(tripId: string): Promise<DiaryEntry[]> {
  const supabase = await createClient()
  const { data, error } = await (supabase as any)
    .from('diary_entries')
    .select(`
      *,
      places ( title ),
      trip_days ( day_number, date )
    `)
    .eq('trip_id', tripId)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true })
  if (error) throw error

  return ((data ?? []) as any[]).map(row => ({
    id:         row.id,
    trip_id:    row.trip_id,
    day_id:     row.day_id,
    place_id:   row.place_id,
    author_id:  row.author_id,
    content:    row.content,
    sort_order: row.sort_order,
    created_at: row.created_at,
    updated_at: row.updated_at,
    place_title: row.places?.title ?? null,
    day_number:  row.trip_days?.day_number ?? null,
    day_date:    row.trip_days?.date ?? null,
  })) as DiaryEntry[]
}
