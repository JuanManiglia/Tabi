'use server'

import { createMemo } from '@/lib/cache/serverMemo'
import { enforceQuota } from '@/lib/subscriptions/server'
import { createClient } from '@/lib/supabase/server'

// Server-only key (never shipped to the browser) with fallback to the public one.
const API_KEY = process.env.GOOGLE_MAPS_SERVER_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY!

// Dedupe identical route requests across viewers / reloads on a warm instance.
// Non-transit routes are static; transit shifts with departure time, so it is
// cached only briefly. (The durable cache lives on the client — see
// lib/maps/routeClientCache.ts.)
const routeMemo        = createMemo<RouteResult | null>(24 * 60 * 60 * 1000) // 24h
const routeMemoTransit = createMemo<RouteResult | null>(5 * 60 * 1000)       // 5 min

type LatLng = { lat: number; lng: number }
export type PlaceLocation = { lat: number; lng: number; googlePlaceId?: string | null }

export type TransitStep = {
  /** Short line name shown on the vehicle, e.g. "L1", "M6", "120" */
  line: string
  /** Nombre largo de la línea, e.g. "JR Nara Line" — F5: TransitStepsCard lo
   *  usa en el chip de cabecera cuando `line` (short_name) viene vacío. */
  lineName?: string
  /** "Bus", "Metro", "Tren", "Tranvía"... */
  vehicleType: string
  /** Color hex de la línea (td.line.color) para el chip — F5. */
  lineColor?: string
  /** "RENFE", "Metro de Madrid"... */
  agency?: string
  departureStop: string
  arrivalStop: string
  /** "08:32" */
  departureTime?: string
  /** "08:51" */
  arrivalTime?: string
  /** Epoch en SEGUNDOS (departure_time.value) — F5: decide si "Salida HH:MM"
   *  se muestra tal cual o como "(al guardar)" según cuánto hace que se guardó. */
  departureEpoch?: number
  numStops: number
  /** Per-step Google instructions, plain text */
  headsign?: string
}

/** F5 — tarifa del tramo (routes[0].fare). Solo algunos países la devuelven
 *  (Japón sí); el resto deja `fare` ausente/null. */
export type { Fare } from '@/lib/trips/travelMode'
import { type Fare } from '@/lib/trips/travelMode'

export type WalkStep = {
  kind: 'walk'
  distanceM: number
  durationMin: number
  /** Plain-text instruction, e.g. "Camina hasta Plaza Mayor" */
  instruction: string
}

export type DirectionStep = WalkStep | (TransitStep & { kind: 'transit'; distanceM: number; durationMin: number })

export type RouteResult = {
  path: LatLng[]
  durationMin: number
  /** Only populated when mode === 'TRANSIT' */
  steps?: DirectionStep[]
  /** F5 — tarifa del tramo si Google la devuelve (routes[0].fare); null si Google
   *  respondió pero sin tarifa (país no soportado), undefined si no aplica (no-transit). */
  fare?: Fare | null
}

/** F5 — payload compartido por DayRouteLayer/DirectionsPanel hacia el callback
 *  `onTransitStepsComputed`/`onRouteComputed`: solo lo necesario para alimentar
 *  `segmentRoutes` (pasos + tarifa), sin la geometría del path. */
export type SegmentStepsMap = Record<string, Pick<RouteResult, 'steps' | 'fare'>>

// Use place_id when available — Google snaps to the correct transit stop
function locationParam(loc: PlaceLocation): string {
  return loc.googlePlaceId ? `place_id:${loc.googlePlaceId}` : `${loc.lat},${loc.lng}`
}

type RouteMode = 'WALKING' | 'BICYCLING' | 'TRANSIT' | 'TRANSIT_RAIL' | 'DRIVING' | 'SHINKANSEN'
const isTransitMode = (m: RouteMode) => m === 'TRANSIT' || m === 'TRANSIT_RAIL' || m === 'SHINKANSEN'

export async function computeRoute(
  origin: PlaceLocation,
  destination: PlaceLocation,
  mode: RouteMode,
): Promise<RouteResult | null> {
  const memo = isTransitMode(mode) ? routeMemoTransit : routeMemo
  const memoKey = `${locationParam(origin)}>${locationParam(destination)}|${mode}`

  // L1: in-process memo (fastest, but per warm instance).
  const cached = memo.get(memoKey)
  if (cached !== undefined) return cached

  // L2: shared durable cache in Postgres. Non-transit routes are static, so once
  // ANYONE computes them they're free for everyone forever. Transit shifts with
  // departure time, so it's never persisted here.
  const durable = !isTransitMode(mode)
  if (durable) {
    const hit = await getDurableRoute(memoKey)
    if (hit !== undefined) { memo.set(memoKey, hit); return hit }
  }

  const result = await computeRouteUncached(origin, destination, mode)
  memo.set(memoKey, result)
  if (durable) await setDurableRoute(memoKey, result)
  return result
}

// ─── L2 shared route cache (Postgres) ─────────────────────────────────────────
// Returns undefined on a miss (or on any error — we then fall through to compute
// rather than break routing). A stored `null` means "Google found no route" and
// is a valid cache hit (returned as null) so failed lookups aren't re-billed.
async function getDurableRoute(key: string): Promise<RouteResult | null | undefined> {
  try {
    const sb = await createClient()
    // Cast: route_cache isn't in the generated types.
    const { data, error } = await (sb as any).from('route_cache').select('result').eq('key', key).maybeSingle()
    if (error || !data) return undefined
    return (data.result ?? null) as RouteResult | null
  } catch {
    return undefined
  }
}

async function setDurableRoute(key: string, result: RouteResult | null): Promise<void> {
  try {
    const sb = await createClient()
    // upsert: first writer wins the row; concurrent writers no-op on conflict.
    await (sb as any).from('route_cache').upsert({ key, result }, { onConflict: 'key', ignoreDuplicates: true })
  } catch {
    /* cache write is best-effort — never block routing on it */
  }
}

async function computeRouteUncached(
  origin: PlaceLocation,
  destination: PlaceLocation,
  mode: RouteMode,
): Promise<RouteResult | null> {
  if (!(await enforceQuota('maps'))) return null
  const transit = isTransitMode(mode)
  const params = new URLSearchParams({
    origin:      locationParam(origin),
    destination: locationParam(destination),
    mode:        transit ? 'transit' : mode.toLowerCase(),
    language:    'es',
    key:         API_KEY,
  })
  if (transit) {
    params.set('departure_time', 'now')
    // TRANSIT = bus; TRANSIT_RAIL/SHINKANSEN = metro/tren (rail) — Google no
    // separa alta velocidad, así que el shinkansen usa el mismo filtro rail y
    // aparece solo cuando de verdad es la opción de Google para el tramo.
    // Acepta varios tipos separados por '|'.
    params.set('transit_mode', (mode === 'TRANSIT_RAIL' || mode === 'SHINKANSEN') ? 'subway|train|tram|rail' : 'bus')
  }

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

  const result: RouteResult = { path, durationMin: Math.round(leg.duration.value / 60) }

  // F5 — tarifa del tramo completo (Google la da a nivel de ruta, no de paso).
  // Solo algunos países la devuelven (Japón sí); el resto no incluye `fare`.
  if (data.routes[0].fare) {
    const f = data.routes[0].fare
    result.fare = { value: f.value, currency: f.currency, text: f.text }
  }

  // Steps are produced for every mode now — walking, driving and cycling also
  // benefit from a turn-by-turn list. Transit steps preserve the line / stop
  // / time metadata; other modes fall through to a plain instruction row.
  result.steps = (leg.steps as DirectionsStep[]).map(step => {
    const distanceM   = step.distance?.value ?? 0
    const durationMin = Math.max(1, Math.round((step.duration?.value ?? 0) / 60))
    if (step.travel_mode === 'TRANSIT' && step.transit_details) {
      const td = step.transit_details
      return {
        kind: 'transit',
        line:          td.line?.short_name || td.line?.name || '',
        lineName:      td.line?.name,
        vehicleType:   td.line?.vehicle?.name || td.line?.vehicle?.type || 'Transporte',
        lineColor:     td.line?.color,
        agency:        td.line?.agencies?.[0]?.name,
        departureStop: td.departure_stop?.name ?? '',
        arrivalStop:   td.arrival_stop?.name ?? '',
        departureTime: td.departure_time?.text,
        arrivalTime:   td.arrival_time?.text,
        departureEpoch: td.departure_time?.value,
        numStops:      td.num_stops ?? 0,
        headsign:      td.headsign,
        distanceM,
        durationMin,
      }
    }
    const verb =
      step.travel_mode === 'DRIVING'   ? 'Conduce'
    : step.travel_mode === 'BICYCLING' ? 'Pedalea'
    :                                    'Camina'
    return {
      kind: 'walk',
      distanceM,
      durationMin,
      instruction: stripHtml(step.html_instructions ?? verb),
    }
  })

  return result
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim()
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
  travel_mode?: 'WALKING' | 'BICYCLING' | 'DRIVING' | 'TRANSIT'
  html_instructions?: string
  distance?: { value: number; text: string }
  duration?: { value: number; text: string }
  transit_details?: {
    line?: {
      short_name?: string
      name?: string
      color?: string
      vehicle?: { name?: string; type?: string }
      agencies?: Array<{ name: string }>
    }
    departure_stop?: { name: string }
    arrival_stop?:   { name: string }
    departure_time?: { text: string; value: number }
    arrival_time?:   { text: string; value: number }
    num_stops?: number
    headsign?: string
  }
}
