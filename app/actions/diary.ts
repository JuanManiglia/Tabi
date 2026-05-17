'use server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { type DiaryEntry } from '@/lib/trips/diary'

export async function createDiaryEntry(input: {
  tripId: string
  dayId?: string | null
  placeId?: string | null
  content?: string
}): Promise<DiaryEntry> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = supabase as any

  const { data: existing } = await sb
    .from('diary_entries')
    .select('sort_order')
    .eq('trip_id', input.tripId)
    .order('sort_order', { ascending: false })
    .limit(1)
  const maxOrder: number = existing?.[0]?.sort_order ?? -1

  const { data, error } = await sb
    .from('diary_entries')
    .insert({
      trip_id:   input.tripId,
      day_id:    input.dayId   ?? null,
      place_id:  input.placeId ?? null,
      author_id: user.id,
      content:   input.content ?? '',
      sort_order: maxOrder + 1,
    })
    .select('*')
    .single()
  if (error) throw error
  revalidatePath(`/trips/${input.tripId}`)
  return data as DiaryEntry
}

export async function updateDiaryEntry(
  entryId: string,
  tripId: string,
  content: string,
): Promise<void> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any)
    .from('diary_entries')
    .update({ content })
    .eq('id', entryId)
    .eq('author_id', user.id)
  if (error) throw error
}

export async function deleteDiaryEntry(entryId: string, tripId: string): Promise<void> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any)
    .from('diary_entries')
    .delete()
    .eq('id', entryId)
    .eq('author_id', user.id)
  if (error) throw error
  revalidatePath(`/trips/${tripId}`)
}
