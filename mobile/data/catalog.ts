import AsyncStorage from '@react-native-async-storage/async-storage'
import { useEffect, useState } from 'react'
import { TASTES } from '@/lib/create/types'
import type { CatalogDish, CatalogPhoto, CatalogPlace, Taste } from '@/lib/create/types'
import { supabase } from './supabase'

// Catálogo de lugares para crear un viaje. Es de lectura pública (no pide sesión)
// y se guarda en el móvil: con él se desliza y se monta el borrador sin red.

const KEY = 'tabi.catalog.v2'
const DISHES_KEY = 'tabi.dishes.v1'
const CATEGORIES = new Set(['attraction', 'nature', 'food', 'hotel', 'transport', 'event', 'shopping', 'nightlife', 'sport', 'wellness', 'custom'])

type R = Record<string, unknown>
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

const httpsUrl = (v: unknown): string | null => { const s = str(v); return s && s.startsWith('https://') ? s : null }

// Fotos del carrusel: la lista `photos` y, si falta o viene vacía, la de portada.
function toPhotos(r: R): CatalogPhoto[] {
  const out: CatalogPhoto[] = []
  for (const x of Array.isArray(r.photos) ? r.photos : []) {
    if (!x || typeof x !== 'object') continue
    const p = x as R
    const url = httpsUrl(p.url)
    if (url && !out.some(o => o.url === url)) out.push({ url, author: str(p.author), license: str(p.license), source: str(p.source) })
  }
  const cover = httpsUrl(r.photo_url)
  if (out.length === 0 && cover) out.push({ url: cover, author: str(r.photo_author), license: str(r.photo_license), source: str(r.photo_source) })
  return out
}

// Fila de `catalog_places` → ficha. Descarta lo que no se podría enseñar ni colocar
// en un mapa: sin nombre, sin ciudad o sin coordenadas.
function toPlace(r: R): CatalogPlace | null {
  const id = str(r.id)
  const slug = str(r.slug)
  const city = str(r.city)
  const name = str(r.name)
  const lat = num(r.lat)
  const lng = num(r.lng)
  if (!id || !slug || !city || !name || lat == null || lng == null) return null
  const category = str(r.category)
  const setting = str(r.setting)
  const rank = num(r.rank)
  const photos = toPhotos(r)
  const cover = photos[0] ?? null
  return {
    id, slug, city, name, lat, lng,
    area: str(r.area),
    nameJa: str(r.name_ja),
    category: (category && CATEGORIES.has(category) ? category : 'attraction') as CatalogPlace['category'],
    tastes: (Array.isArray(r.tastes) ? r.tastes : []).filter((x): x is Taste => (TASTES as readonly string[]).includes(x as string)),
    setting: setting === 'interior' || setting === 'exterior' ? setting : 'mixto',
    stayMin: num(r.stay_min) ?? 60,
    why: str(r.why) ?? '',
    googlePlaceId: str(r.google_place_id),
    photoUrl: cover?.url ?? null,
    photoAuthor: cover?.author ?? null,
    photoLicense: cover?.license ?? null,
    photoSource: cover?.source ?? null,
    photos,
    passing: r.passing === true,
    rank: rank === 1 || rank === 2 ? rank : 3,
  }
}

// Fila de `catalog_dishes` → plato. Descarta las incompletas.
function toDish(r: R): CatalogDish | null {
  const id = str(r.id)
  const slug = str(r.slug)
  const city = str(r.city)
  const name = str(r.name)
  const why = str(r.why)
  const kind = str(r.kind)
  if (!id || !slug || !city || !name || !why || (kind !== 'plato' && kind !== 'dulce' && kind !== 'bebida')) return null
  const rank = num(r.rank)
  const photoUrl = httpsUrl(r.photo_url)
  return {
    id, slug, city, name, kind, why,
    nameJa: str(r.name_ja),
    rank: rank === 1 || rank === 2 ? rank : 3,
    photoUrl,
    photoAuthor: photoUrl ? str(r.photo_author) : null,
    photoLicense: photoUrl ? str(r.photo_license) : null,
    photoSource: photoUrl ? str(r.photo_source) : null,
  }
}

async function readCache<T>(key: string): Promise<T[]> {
  try {
    const raw = await AsyncStorage.getItem(key)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? (parsed as T[]) : []
  } catch {
    return []
  }
}

// Filas publicadas de una tabla del catálogo ya convertidas; null si no se pudo
// pedir (sin red o la tabla aún no existe).
async function fetchPublished<T>(table: string, map: (r: R) => T | null): Promise<T[] | null> {
  try {
    const res = supabase ? await supabase.from(table).select('*').eq('published', true) : null
    if (!res || res.error || !res.data) return null
    return (res.data as R[]).map(map).filter((x): x is Awaited<T> => x != null)
  } catch {
    return null // sin red: vale lo guardado
  }
}

async function writeCache(key: string, value: unknown) {
  try { await AsyncStorage.setItem(key, JSON.stringify(value)) } catch { /* solo memoria */ }
}

export type CatalogState = { places: CatalogPlace[]; dishes: CatalogDish[]; loading: boolean; failed: boolean }

// Primero lo guardado (pinta al instante y sirve sin red); después lo del servidor.
export function useCatalog(): CatalogState & { reload: () => void } {
  const [state, setState] = useState<CatalogState>({ places: [], dishes: [], loading: true, failed: false })
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let alive = true
    void (async () => {
      const [cached, cachedDishes] = await Promise.all([readCache<CatalogPlace>(KEY), readCache<CatalogDish>(DISHES_KEY)])
      if (alive && cached.length > 0) setState({ places: cached, dishes: cachedDishes, loading: true, failed: false })
      // Los platos son un añadido: si fallan no afectan a los lugares ni a `failed`.
      const [fresh, freshDishes] = await Promise.all([
        fetchPublished('catalog_places', toPlace),
        fetchPublished('catalog_dishes', toDish),
      ])
      if (!alive) return
      const hasPlaces = fresh != null && fresh.length > 0
      const hasDishes = freshDishes != null && freshDishes.length > 0
      const places = hasPlaces ? fresh : cached
      setState({ places, dishes: hasDishes ? freshDishes : cachedDishes, loading: false, failed: places.length === 0 })
      if (hasPlaces) await writeCache(KEY, fresh)
      if (hasDishes) await writeCache(DISHES_KEY, freshDishes)
    })()
    return () => { alive = false }
  }, [tick])

  return { ...state, reload: () => setTick(n => n + 1) }
}
