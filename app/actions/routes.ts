'use server'

const API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY!

type LatLng = { lat: number; lng: number }
export type PlaceLocation = { lat: number; lng: number; googlePlaceId?: string | null }
export type RouteResult = { path: LatLng[]; durationMin: number }

// Use place_id when available — Google snaps to the correct transit stop
function locationParam(loc: PlaceLocation): string {
  return loc.googlePlaceId ? `place_id:${loc.googlePlaceId}` : `${loc.lat},${loc.lng}`
}

export async function computeRoute(
  origin: PlaceLocation,
  destination: PlaceLocation,
  mode: 'WALKING' | 'BICYCLING' | 'TRANSIT' | 'DRIVING',
): Promise<RouteResult | null> {
  const params = new URLSearchParams({
    origin:      locationParam(origin),
    destination: locationParam(destination),
    mode:        mode.toLowerCase(),
    language:    'es',
    key:         API_KEY,
  })
  if (mode === 'TRANSIT') params.set('departure_time', 'now')

  const res = await fetch(
    `https://maps.googleapis.com/maps/api/directions/json?${params}`,
    { cache: 'no-store' },
  )
  if (!res.ok) return null

  const data = await res.json()
  if (data.status !== 'OK' || !data.routes?.length) {
    console.warn(`[computeRoute] ${mode} ${data.status} | ${locationParam(origin)} → ${locationParam(destination)}`)
    return null
  }

  const leg = data.routes[0].legs[0]

  const path: LatLng[] = []
  for (const step of leg.steps as DirectionsStep[]) {
    if (step.steps?.length) {
      for (const sub of step.steps) path.push(...decodePolyline(sub.polyline.points))
    } else {
      path.push(...decodePolyline(step.polyline.points))
    }
  }
  if (path.length < 2) path.push(...decodePolyline(data.routes[0].overview_polyline.points))

  return { path, durationMin: Math.round(leg.duration.value / 60) }
}

// ─── Polyline decoder ─────────────────────────────────────────────────────────

function decodePolyline(encoded: string): LatLng[] {
  const result: LatLng[] = []
  let index = 0, lat = 0, lng = 0
  while (index < encoded.length) {
    let b, shift = 0, n = 0
    do { b = encoded.charCodeAt(index++) - 63; n |= (b & 0x1f) << shift; shift += 5 } while (b >= 0x20)
    lat += n & 1 ? ~(n >> 1) : n >> 1
    shift = 0; n = 0
    do { b = encoded.charCodeAt(index++) - 63; n |= (b & 0x1f) << shift; shift += 5 } while (b >= 0x20)
    lng += n & 1 ? ~(n >> 1) : n >> 1
    result.push({ lat: lat / 1e5, lng: lng / 1e5 })
  }
  return result
}

interface DirectionsStep {
  polyline: { points: string }
  steps?: DirectionsStep[]
}
