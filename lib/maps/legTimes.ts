// Tiempo de traslado entre dos paradas consecutivas (Google Directions), puro y
// compartido entre /api/route-times y la app nativa. Duración y trazado resumido;
// los pasos y la geometría detallada siguen siendo cosa de la web (app/actions/routes.ts).

import type { TravelMode } from '@/lib/trips/travelMode'

export type LegPoint = { lat: number; lng: number; placeId?: string | null }
// departAt: epoch en segundos, solo transporte público (sin él, "ahora").
export type LegRequest = { key: string; from: LegPoint; to: LegPoint; mode: TravelMode; departAt?: number }

const MODES: readonly TravelMode[] = ['WALKING', 'BICYCLING', 'TRANSIT', 'TRANSIT_RAIL', 'DRIVING', 'SHINKANSEN']
const MAX_KEY_LEN = 300

export const isTransitLeg = (m: TravelMode) => m === 'TRANSIT' || m === 'TRANSIT_RAIL' || m === 'SHINKANSEN'

// Igual que locationParam de la web: con place_id Google ajusta a la parada correcta.
function pointParam(p: LegPoint): string {
  return p.placeId ? `place_id:${p.placeId}` : `${p.lat},${p.lng}`
}

// MISMA clave que usa la web en route_cache: "<origen>><destino>|<MODO>".
export function legKey(from: LegPoint, to: LegPoint, mode: TravelMode): string {
  return `${pointParam(from)}>${pointParam(to)}|${mode}`
}

function parsePoint(v: unknown): LegPoint | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const { lat, lng } = o
  if (typeof lat !== 'number' || typeof lng !== 'number') return null
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null
  const placeId = typeof o.placeId === 'string' && /^[A-Za-z0-9_-]{1,300}$/.test(o.placeId) ? o.placeId : null
  return placeId ? { lat, lng, placeId } : { lat, lng }
}

// Valida el cuerpo `{ legs: [...] }` y recorta a `max` tramos. null si algo no vale:
// un tramo roto invalida la petición para no devolver tiempos de otros tramos.
export function parseLegRequests(body: unknown, max: number): LegRequest[] | null {
  if (!body || typeof body !== 'object') return null
  const legs = (body as { legs?: unknown }).legs
  if (!Array.isArray(legs)) return null
  const out: LegRequest[] = []
  for (const raw of legs.slice(0, Math.max(0, max))) {
    if (!raw || typeof raw !== 'object') return null
    const o = raw as Record<string, unknown>
    if (typeof o.key !== 'string' || o.key === '' || o.key.length > MAX_KEY_LEN) return null
    const mode = MODES.find(m => m === o.mode)
    const from = parsePoint(o.from)
    const to = parsePoint(o.to)
    if (!mode || !from || !to) return null
    const leg: LegRequest = { key: o.key, from, to, mode }
    if (isTransitLeg(mode) && typeof o.departAt === 'number' && Number.isFinite(o.departAt) && o.departAt > 0) {
      leg.departAt = Math.floor(o.departAt)
    }
    out.push(leg)
  }
  return out
}

// Mismos parámetros que computeRouteUncached de la web para ese modo.
export function directionsParams(leg: LegRequest, apiKey: string): URLSearchParams {
  const transit = isTransitLeg(leg.mode)
  const params = new URLSearchParams({
    origin: pointParam(leg.from),
    destination: pointParam(leg.to),
    mode: transit ? 'transit' : leg.mode.toLowerCase(),
    language: 'es',
    key: apiKey,
  })
  if (transit) {
    params.set('departure_time', leg.departAt ? String(leg.departAt) : 'now')
    // TRANSIT = bus; TRANSIT_RAIL/SHINKANSEN = metro/tren (Google no separa alta velocidad).
    params.set('transit_mode', leg.mode === 'TRANSIT' ? 'bus' : 'subway|train|tram|rail')
  }
  return params
}

// Minutos (redondeo hacia arriba) de routes[0].legs sumados; null si no hay ruta.
export function durationFromDirections(json: unknown): number | null {
  if (!json || typeof json !== 'object') return null
  const j = json as { status?: unknown; routes?: unknown }
  if (j.status !== undefined && j.status !== 'OK') return null
  if (!Array.isArray(j.routes) || j.routes.length === 0) return null
  const legs = (j.routes[0] as { legs?: unknown } | null)?.legs
  if (!Array.isArray(legs) || legs.length === 0) return null
  let seconds = 0
  for (const l of legs) {
    const v = (l as { duration?: { value?: unknown } } | null)?.duration?.value
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) return null
    seconds += v
  }
  return Math.ceil(seconds / 60)
}

// Trazado resumido (polilínea codificada) de la misma respuesta; null si no viene.
export function pathFromDirections(json: unknown): string | null {
  const routes = (json as { routes?: unknown } | null | undefined)?.routes
  if (!Array.isArray(routes)) return null
  const points = (routes[0] as { overview_polyline?: { points?: unknown } } | null | undefined)?.overview_polyline?.points
  return typeof points === 'string' && points !== '' ? points : null
}
