'use server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { generateItineraryPlan, type ItineraryPace } from './ai'
import { enforceQuota } from '@/lib/subscriptions/server'

const MAX_PLACES = 48          // cap total geocoding/inserts for a single build
const PLACES_PER_DAY_CAP = 6

// Server-only key with fallback to the public one.
const MAPS_KEY = process.env.GOOGLE_MAPS_SERVER_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY!

/**
 * Cheap geocode for the assistant: the Geocoding API (~$5/1000) is ~6x cheaper
 * than Places Text Search (~$32/1000). Returns coords + place_id so pins work;
 * photos/ratings enrich lazily (and cached) when the user opens the place.
 * Metered against the per-user budget.
 */
async function geocodePlace(query: string): Promise<{ lat: number; lng: number; placeId: string | null; address: string | null } | null> {
  if (!(await enforceQuota('maps', 1))) return null
  try {
    const res = await fetch(
      `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(query)}&key=${MAPS_KEY}`,
      { cache: 'no-store' },
    )
    if (!res.ok) return null
    const data = await res.json()
    const r = data.results?.[0]
    if (!r?.geometry?.location) return null
    return {
      lat:     r.geometry.location.lat,
      lng:     r.geometry.location.lng,
      placeId: r.place_id ?? null,
      address: r.formatted_address ?? null,
    }
  } catch {
    return null
  }
}

/**
 * New-trip assistant: generate a day-by-day itinerary with AI, geocode each
 * place (Google Places, cached + quota'd), and insert them into the trip.
 *
 * Pro-only via the AI quota — for Free / over-limit users generateItineraryPlan
 * returns null and we leave the trip empty (returns { added: 0 }).
 */
export async function buildItineraryWithAI(input: {
  tripId: string
  destination: string
  pace: ItineraryPace
  interests: string[]
  withKids: boolean
}): Promise<{ added: number }> {
  const supabase = await createClient()
  const sb = supabase as any
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { added: 0 }

  const { data: days } = await sb
    .from('trip_days')
    .select('id, day_number')
    .eq('trip_id', input.tripId)
    .order('day_number')
  if (!days?.length) return { added: 0 }

  const planDays = Math.min(days.length, 12)
  const plan = await generateItineraryPlan({
    destination: input.destination,
    days:        planDays,
    pace:        input.pace,
    interests:   input.interests,
    withKids:    input.withKids,
  })
  if (!plan?.length) return { added: 0 } // Free / over-quota / generation failed

  // Flatten plan → (day, place, sort) and cap the total.
  const flat: Array<{ dayId: string; title: string; category: string; note: string | null; sort: number }> = []
  for (const pd of plan) {
    const day = days[pd.day - 1] // plan "day" is 1-based, aligns with ordered trip_days
    if (!day) continue
    pd.places.slice(0, PLACES_PER_DAY_CAP).forEach((pl, i) => {
      flat.push({ dayId: day.id, title: pl.title, category: pl.category, note: pl.note, sort: i + 1 })
    })
  }
  const capped = flat.slice(0, MAX_PLACES)

  // Geocode in parallel (cached + quota'd). Best-effort: a miss just means no
  // coords/photo yet — the place still shows in the itinerary list.
  const rows = await Promise.all(capped.map(async f => {
    const geo = await geocodePlace(`${f.title}, ${input.destination}`)
    return {
      trip_id:         input.tripId,
      trip_day_id:     f.dayId,
      title:           f.title,
      category:        f.category,
      notes:           f.note,
      address:         geo?.address ?? null,
      lat:             geo?.lat ?? null,
      lng:             geo?.lng ?? null,
      google_place_id: geo?.placeId ?? null,
      photo_url:       null, // enriched lazily (photo) when the place is opened
      sort_order:      f.sort,
    }
  }))

  if (rows.length) {
    const { error } = await sb.from('places').insert(rows)
    if (error) return { added: 0 }
  }

  revalidatePath(`/trips/${input.tripId}`)
  return { added: rows.length }
}
