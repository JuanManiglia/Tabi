'use server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { awardXp, reevaluateBadges } from '@/lib/gamification/server'

export interface PhotoSpot {
  id: string
  lat: number
  lng: number
  photo_url: string
  caption: string | null
  best_time_of_day: string | null
  tags: string[]
  visit_count: number
  author_id: string
  distance_km?: number
  user_has_visited?: boolean
}

const BUCKET = 'photo-spots'

/** Lists visible photo spots near a coordinate. */
export async function listPhotoSpotsNearby(lat: number, lng: number, radiusKm = 5, limit = 60): Promise<PhotoSpot[]> {
  const sb = await createClient()
  const { data, error } = await sb.rpc('photo_spots_nearby', {
    p_lat: lat, p_lng: lng, p_radius_km: radiusKm, p_limit: limit,
  })
  if (error || !data) return []
  return data.map(d => ({
    id: d.id, lat: d.lat, lng: d.lng, photo_url: d.photo_url, caption: d.caption,
    best_time_of_day: d.best_time_of_day, tags: d.tags, visit_count: d.visit_count,
    author_id: d.author_id, distance_km: d.distance_km,
  }))
}

/**
 * Creates a photo spot. The caller must have already uploaded the image to
 * Supabase Storage and pass the public url + storage path.
 */
export async function createPhotoSpot(input: {
  lat: number
  lng: number
  photoUrl: string
  photoPath: string
  caption?: string | null
  bestTimeOfDay?: string | null
  tags?: string[]
}): Promise<{ id: string }> {
  const sb = await createClient()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  const { data, error } = await sb
    .from('photo_spots')
    .insert({
      author_id:        user.id,
      lat:              input.lat,
      lng:              input.lng,
      photo_url:        input.photoUrl,
      photo_path:       input.photoPath,
      caption:          input.caption ?? null,
      best_time_of_day: input.bestTimeOfDay ?? null,
      tags:             input.tags ?? [],
    })
    .select('id')
    .single()
  if (error) throw error

  try {
    await awardXp(user.id, 'photo_spot_added')
    await reevaluateBadges(user.id)
  } catch { /* best-effort */ }

  revalidatePath('/explore')
  return { id: data.id }
}

/** Owner-only delete. Also tries to clean up the Storage object. */
export async function deletePhotoSpot(spotId: string): Promise<void> {
  const sb = await createClient()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  const { data: row } = await sb
    .from('photo_spots')
    .select('photo_path, author_id')
    .eq('id', spotId)
    .maybeSingle()
  if (!row || row.author_id !== user.id) throw new Error('Forbidden')

  await sb.from('photo_spots').delete().eq('id', spotId)
  if (row.photo_path) {
    await sb.storage.from(BUCKET).remove([row.photo_path]).catch(() => {})
  }
}

/** Marks a spot as visited by the current user. Idempotent. Awards XP/badges. */
export async function markPhotoSpotVisited(spotId: string): Promise<void> {
  const sb = await createClient()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  const { error } = await sb
    .from('photo_spot_visits')
    .insert({ spot_id: spotId, user_id: user.id })
  // Unique constraint hits if already visited — that's OK
  if (error && !error.message.includes('duplicate')) throw error

  try {
    await awardXp(user.id, 'photo_spot_visited')
    await reevaluateBadges(user.id)
  } catch { /* best-effort */ }
}

/** Files a report against a spot. 3 unresolved reports auto-hides the spot. */
export async function reportPhotoSpot(spotId: string, reason: string, notes?: string): Promise<void> {
  const sb = await createClient()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  await sb.from('photo_spot_reports').insert({
    spot_id:     spotId,
    reporter_id: user.id,
    reason,
    notes:       notes ?? null,
  })
}
