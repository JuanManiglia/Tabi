import { boxKey, buildQuery, parsePois, roundBox } from '@/lib/places/nearby'
import type { Box, Poi } from '@/lib/places/nearby'
import { isOnline } from './tripStore'

// Puntos de interés de OpenStreetMap (Overpass, gratis y compartido): solo se
// envía la caja del mapa, sin ningún dato del usuario.

const URL = 'https://overpass-api.de/api/interpreter'
const MAX_CACHED = 30

export type NearbyResult = { ok: true; pois: Poi[] } | { ok: false; reason: 'sin red' | 'error' }

const cache = new Map<string, Poi[]>()
// Un solo vuelo a la vez: el servidor público limita por conexión.
let queue: Promise<unknown> = Promise.resolve()

async function load(box: Box, key: string): Promise<NearbyResult> {
  const hit = cache.get(key)
  if (hit) return { ok: true, pois: hit }
  if (!isOnline()) return { ok: false, reason: 'sin red' }
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), 20_000)
  try {
    const res = await fetch(URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'tabi-app' },
      body: `data=${encodeURIComponent(buildQuery(box))}`,
      signal: abort.signal,
    })
    if (!res.ok) return { ok: false, reason: 'error' }
    const json = (await res.json()) as { remark?: unknown }
    const pois = parsePois(json)
    // Con la consulta agotada responde 200, sin datos y con un aviso.
    if (pois.length === 0 && typeof json.remark === 'string') return { ok: false, reason: 'error' }
    cache.set(key, pois)
    const oldest = cache.keys().next().value
    if (cache.size > MAX_CACHED && oldest !== undefined) cache.delete(oldest)
    return { ok: true, pois }
  } catch {
    return { ok: false, reason: isOnline() ? 'error' : 'sin red' }
  } finally {
    clearTimeout(timer)
  }
}

export function loadNearby(visible: Box): Promise<NearbyResult> {
  const box = roundBox(visible)
  const next = queue.then(() => load(box, boxKey(box)))
  queue = next
  return next
}
