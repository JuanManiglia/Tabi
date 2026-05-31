'use server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { type PlaceCategory } from '@/lib/trips/places'
import { awardXp, reevaluateBadges } from '@/lib/gamification/server'

export async function createPlace(payload: {
  tripId: string
  dayId: string
  title: string
  category: PlaceCategory
  maxSortOrder: number
  address?: string
  lat?: number
  lng?: number
  googlePlaceId?: string
  photoUrl?: string
}): Promise<{ id: string }> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('places')
    .insert({
      trip_id:         payload.tripId,
      trip_day_id:     payload.dayId,
      title:           payload.title,
      category:        payload.category,
      sort_order:      payload.maxSortOrder + 1,
      address:         payload.address ?? null,
      lat:             payload.lat ?? null,
      lng:             payload.lng ?? null,
      google_place_id: payload.googlePlaceId ?? null,
      photo_url:       payload.photoUrl ?? null,
    })
    .select('id')
    .single()
  if (error) throw error

  // Gamification: award XP + re-evaluate badges (best-effort, never block the response)
  const { data: { user } } = await supabase.auth.getUser()
  if (user) {
    try {
      await awardXp(user.id, 'place_added')
      await reevaluateBadges(user.id)
    } catch { /* gamification is best-effort */ }
  }

  revalidatePath(`/trips/${payload.tripId}`)
  return { id: data.id }
}

export async function updatePlaceExpense(
  placeId: string,
  cost: number | null,
  isShared: boolean,
  splitCount: number,
  tripId: string,
): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase
    .from('places')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .update({ cost, is_shared: isShared, split_count: splitCount } as any)
    .eq('id', placeId)
    .eq('trip_id', tripId)
  if (error) throw error
}

export async function updateSegmentNote(placeId: string, note: string, tripId: string): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase
    .from('places')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .update({ segment_note: note || null } as any)
    .eq('id', placeId)
    .eq('trip_id', tripId)
  if (error) throw error
}

export async function updatePlaceNotes(placeId: string, notes: string, tripId: string): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase
    .from('places')
    .update({ notes: notes || null })
    .eq('id', placeId)
  if (error) throw error
  revalidatePath(`/trips/${tripId}`)
}

export async function deletePlace(placeId: string, tripId: string): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase.from('places').delete().eq('id', placeId)
  if (error) throw error
  revalidatePath(`/trips/${tripId}`)
}

// Called after a drag ends. Receives the new ordered list of place IDs for
// each affected day. We assign sort_order = index (0-based) for simplicity.
export async function reorderPlaces(payload: {
  tripId: string
  moves: Array<{
    placeId: string
    dayId: string    // new day (may differ from current for cross-day drags)
    sortOrder: number
  }>
}): Promise<void> {
  const supabase = await createClient()
  await Promise.all(
    payload.moves.map(({ placeId, dayId, sortOrder }) =>
      supabase
        .from('places')
        .update({ trip_day_id: dayId, sort_order: sortOrder })
        .eq('id', placeId)
    )
  )
  revalidatePath(`/trips/${payload.tripId}`)
}
