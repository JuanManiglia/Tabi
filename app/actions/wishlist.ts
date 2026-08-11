'use server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { type PlaceCategory } from '@/lib/trips/places'

export async function addToWishlist(input: {
  tripId: string
  title: string
  category: PlaceCategory
  notes?: string | null
  address?: string | null
  lat?: number | null
  lng?: number | null
  googlePlaceId?: string | null
  photoUrl?: string | null
}): Promise<{ id: string; sort_order: number }> {
  const supabase = await createClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = supabase as any

  const { data: existing } = await sb
    .from('places')
    .select('sort_order')
    .eq('trip_id', input.tripId)
    .is('trip_day_id', null)
    .order('sort_order', { ascending: false })
    .limit(1)
  const maxOrder: number = existing?.[0]?.sort_order ?? -1

  const { data, error } = await sb
    .from('places')
    .insert({
      trip_id:         input.tripId,
      trip_day_id:     null,
      title:           input.title.trim(),
      category:        input.category,
      notes:           input.notes ?? null,
      address:         input.address ?? null,
      lat:             input.lat ?? null,
      lng:             input.lng ?? null,
      google_place_id: input.googlePlaceId ?? null,
      photo_url:       input.photoUrl ?? null,
      sort_order:      maxOrder + 1,
      is_shared:       false,
      split_count:     1,
    })
    .select('id, sort_order')
    .single()
  if (error) throw error

  // Ronda R (R6) — autor del deseo (migración 039). Aparte del insert de
  // arriba y a propósito: si added_by todavía no existe (039 sin aplicar),
  // esto falla solo y el deseo se guarda igual — degradación real, no un
  // insert entero que se rompería por una columna que puede no existir.
  const { data: { user } } = await supabase.auth.getUser()
  if (user) {
    try { await sb.from('places').update({ added_by: user.id }).eq('id', data.id) } catch { /* pre-migración 039 */ }
  }

  revalidatePath(`/trips/${input.tripId}`)
  return data as { id: string; sort_order: number }
}

export async function assignWishlistToDay(
  placeId: string,
  dayId: string,
  tripId: string,
): Promise<void> {
  const supabase = await createClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = supabase as any

  const { data: existing } = await sb
    .from('places')
    .select('sort_order')
    .eq('trip_id', tripId)
    .eq('trip_day_id', dayId)
    .order('sort_order', { ascending: false })
    .limit(1)
  const maxOrder: number = existing?.[0]?.sort_order ?? -1

  const { error } = await sb
    .from('places')
    .update({ trip_day_id: dayId, sort_order: maxOrder + 1 })
    .eq('id', placeId)
    .eq('trip_id', tripId)
  if (error) throw error
  revalidatePath(`/trips/${tripId}`)
}

export async function deleteWishlistPlace(placeId: string, tripId: string): Promise<void> {
  const supabase = await createClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any)
    .from('places')
    .delete()
    .eq('id', placeId)
    .eq('trip_id', tripId)
  if (error) throw error
  revalidatePath(`/trips/${tripId}`)
}
