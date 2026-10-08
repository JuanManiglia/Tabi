// Device-side route cache. A route between two fixed points (walking / driving /
// cycling) never changes, so once computed we store it in localStorage and never
// pay Google Directions for it again. Transit is cached briefly since departure
// times shift.

import { cacheGet, cacheSet } from '@/lib/cache/clientStore'
import { computeRoute, type RouteResult, type PlaceLocation } from '@/app/actions/routes'

const NS = 'route'
const TTL_STATIC  = 30 * 24 * 60 * 60 * 1000 // 30 days for walk/drive/bike
// F5 — 10 min obligaba a refacturar transit cada apertura del mapa; la
// frescura REAL ahora la lleva el store de trayectos offline (savedAt +
// segmentFreshness), así que esta caché de localStorage solo necesita evitar
// llamadas repetidas dentro de la misma sesión, no modelar "cuánto vale".
const TTL_TRANSIT = 24 * 60 * 60 * 1000      // 24h for transit (times move, but the offline store tracks real freshness)
const MAX_PATH_POINTS = 140                  // bound localStorage footprint

type Mode = 'WALKING' | 'BICYCLING' | 'TRANSIT' | 'TRANSIT_RAIL' | 'DRIVING' | 'SHINKANSEN'

function ref(l: PlaceLocation): string {
  return l.googlePlaceId ? `p:${l.googlePlaceId}` : `c:${l.lat.toFixed(4)},${l.lng.toFixed(4)}`
}

export function routeKey(origin: PlaceLocation, dest: PlaceLocation, mode: string): string {
  return `${ref(origin)}>${ref(dest)}|${mode}`
}

/** Evenly down-sample a polyline so cached entries stay small. Geometry stays
 *  visually identical for map rendering. Exportada — F5: lib/offline/segmentRoutes.ts
 *  la reusa para decimar el path antes de guardarlo en IndexedDB. */
export function decimate<T>(path: T[], max = MAX_PATH_POINTS): T[] {
  if (path.length <= max) return path
  const step = path.length / max
  const out: T[] = []
  for (let i = 0; i < max; i++) out.push(path[Math.floor(i * step)])
  out.push(path[path.length - 1])
  return out
}

function ttlFor(mode: string): number {
  return (mode === 'TRANSIT' || mode === 'TRANSIT_RAIL' || mode === 'SHINKANSEN') ? TTL_TRANSIT : TTL_STATIC
}

function store(key: string, mode: string, res: RouteResult): void {
  cacheSet(NS, key, { ...res, path: decimate(res.path) }, ttlFor(mode))
}

/**
 * Cached wrapper over the `computeRoute` server action (used by the day-route
 * overlay, which would otherwise re-fetch every segment of every day on each
 * map mount).
 */
export async function cachedComputeRoute(
  origin: PlaceLocation,
  dest: PlaceLocation,
  mode: Mode,
): Promise<RouteResult | null> {
  const key = routeKey(origin, dest, mode)
  const hit = cacheGet<RouteResult>(NS, key)
  if (hit) return hit
  const res = await computeRoute(origin, dest, mode)
  if (res) store(key, mode, res)
  return res
}

/**
 * Cache wrapper for any route producer (e.g. the client-side DirectionsService
 * used by the "Cómo llegar" panel). Checks the device cache first, only calling
 * `produce` on a miss.
 */
export async function withRouteCache(
  origin: PlaceLocation,
  dest: PlaceLocation,
  mode: string,
  produce: () => Promise<RouteResult | null>,
): Promise<RouteResult | null> {
  const key = routeKey(origin, dest, mode)
  const hit = cacheGet<RouteResult>(NS, key)
  if (hit) return hit
  const res = await produce()
  if (res) store(key, mode, res)
  return res
}
