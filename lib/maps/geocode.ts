import 'server-only'
import { createMemo } from '@/lib/cache/serverMemo'
import { enforceQuota } from '@/lib/subscriptions/server'

// Server-only key with fallback to the public one.
const MAPS_KEY = process.env.GOOGLE_MAPS_SERVER_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY!

export type GeocodeResult = { lat: number; lng: number; placeId: string | null; address: string | null }

// A landmark's coordinates never move — memo hits are free (no quota charge).
const geocodeMemo = createMemo<GeocodeResult | null>(7 * 24 * 60 * 60 * 1000)

/**
 * Cheap geocode shared by the AI assistant and the coords backfill: the
 * Geocoding API (~$5/1000) is ~6x cheaper than Places Text Search (~$32/1000).
 * Returns coords + place_id so pins work; photos/ratings enrich lazily when
 * the user opens the place. Metered against the per-user quota/budget.
 */
export async function geocodePlace(query: string): Promise<GeocodeResult | null> {
  const cached = geocodeMemo.get(query)
  if (cached !== undefined) return cached

  if (!(await enforceQuota('maps', 1))) return null
  try {
    const res = await fetch(
      `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(query)}&key=${MAPS_KEY}`,
      { cache: 'no-store' },
    )
    if (!res.ok) return null
    const data = await res.json()
    const r = data.results?.[0]
    if (!r?.geometry?.location) {
      // ZERO_RESULTS is a real answer — memo it so retries don't re-bill.
      // Config errors (REQUEST_DENIED…) are transient: leave them uncached so
      // the next attempt works as soon as the API is enabled again.
      if (data.status === 'ZERO_RESULTS') geocodeMemo.set(query, null)
      return null
    }
    const result: GeocodeResult = {
      lat:     r.geometry.location.lat,
      lng:     r.geometry.location.lng,
      placeId: r.place_id ?? null,
      address: r.formatted_address ?? null,
    }
    geocodeMemo.set(query, result)
    return result
  } catch {
    return null
  }
}
