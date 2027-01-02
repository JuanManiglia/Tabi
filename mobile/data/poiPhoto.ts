import { distanceM, SAME_PLACE_M } from '@/lib/places/nearby'
import type { Poi } from '@/lib/places/nearby'
import type { PlaceHit } from '@/lib/places/search'
import { parseImageInfo, parseP18 } from '@/lib/places/poiPhoto'
import { PHOTO_HEADERS } from './photos'
import { searchPlaces } from './search'

// Foto y lugar de un punto cercano. La foto libre (Wikimedia) solo si el objeto
// del mapa la enlaza: se envía el nombre del archivo o el identificador, nada del
// usuario. El lugar de Google (para su ficha) se busca al tocar el punto.

export type PoiPhoto = { url: string; credit: string }
export type ResolvedPlace =
  | { ok: true; hit: PlaceHit | null; placeId: string }
  | { ok: false; reason: 'no está' | 'sin sesión' | 'sin red' | 'límite' | 'error' }

const MAX_CACHED = 200
const free = new Map<string, PoiPhoto | null>()
const places = new Map<string, ResolvedPlace>()
const searching = new Map<string, Promise<ResolvedPlace>>()

function remember<V>(cache: Map<string, V>, id: string, value: V): void {
  cache.set(id, value)
  const oldest = cache.keys().next().value
  if (cache.size > MAX_CACHED && oldest !== undefined) cache.delete(oldest)
}

async function getJson(url: string): Promise<unknown> {
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), 10_000)
  try {
    const res = await fetch(url, { headers: PHOTO_HEADERS, signal: abort.signal })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.json()
  } finally {
    clearTimeout(timer)
  }
}

export async function loadPoiPhoto(poi: Poi): Promise<PoiPhoto | null> {
  const hit = free.get(poi.id)
  if (hit !== undefined) return hit
  try {
    let file = poi.commonsFile
    if (!file && poi.wikidata) {
      file = parseP18(await getJson(`https://www.wikidata.org/w/api.php?action=wbgetclaims&format=json&entity=${encodeURIComponent(poi.wikidata)}&property=P18`))
    }
    const image = file
      ? parseImageInfo(await getJson(`https://commons.wikimedia.org/w/api.php?action=query&format=json&titles=${encodeURIComponent(file)}&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=330`))
      : null
    const photo = image ? { url: image.url, credit: [image.author, image.license].filter(Boolean).join(' · ') || 'WIKIMEDIA' } : null
    remember(free, poi.id, photo)
    return photo
  } catch {
    // Los fallos de red no se guardan: al volver a tocar se reintenta.
    return null
  }
}

// El lugar de Google que corresponde al punto. Los iconos del mapa de Android ya
// traen su identificador (`map/<id>`) y no se busca nada, salvo que con `byName`
// se necesiten los datos del resultado (al completar una parada).
export function resolvePlace(poi: Poi, opts: { byName?: boolean } = {}): Promise<ResolvedPlace> {
  if (!opts.byName && poi.id.startsWith('map/')) return Promise.resolve({ ok: true, hit: null, placeId: poi.id.slice(4) })
  const cached = places.get(poi.id)
  if (cached) return Promise.resolve(cached)
  const running = searching.get(poi.id)
  if (running) return running
  const run = searchPlaces(poi.name, { lat: poi.lat, lng: poi.lng })
    .then((res): ResolvedPlace => {
      // Los fallos (red, límite…) no se guardan; que no esté, sí.
      if (!res.ok) return res
      const hit = res.hits.find(h => h.lat != null && h.lng != null && distanceM(poi, { lat: h.lat, lng: h.lng }) <= SAME_PLACE_M)
      const found: ResolvedPlace = hit ? { ok: true, hit, placeId: hit.placeId } : { ok: false, reason: 'no está' }
      remember(places, poi.id, found)
      return found
    })
    .finally(() => { searching.delete(poi.id) })
  searching.set(poi.id, run)
  return run
}
