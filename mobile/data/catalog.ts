import AsyncStorage from '@react-native-async-storage/async-storage'
import { useEffect, useState } from 'react'
import { TASTES } from '@/lib/create/types'
import type { CatalogPhoto, CatalogPlace, Taste } from '@/lib/create/types'
import { supabase } from './supabase'

// Catálogo de lugares para crear un viaje. Es de lectura pública (no pide sesión)
// y se guarda en el móvil: con él se desliza y se monta el borrador sin red.

const KEY = 'tabi.catalog.v2'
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

async function readCache(): Promise<CatalogPlace[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? (parsed as CatalogPlace[]) : []
  } catch {
    return []
  }
}

export type CatalogState = { places: CatalogPlace[]; loading: boolean; failed: boolean }

// Primero lo guardado (pinta al instante y sirve sin red); después lo del servidor.
export function useCatalog(): CatalogState & { reload: () => void } {
  const [state, setState] = useState<CatalogState>({ places: [], loading: true, failed: false })
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let alive = true
    void (async () => {
      const cached = await readCache()
      if (alive && cached.length > 0) setState({ places: cached, loading: true, failed: false })
      let fresh: CatalogPlace[] | null = null
      try {
        const res = supabase ? await supabase.from('catalog_places').select('*').eq('published', true) : null
        if (res && !res.error && res.data) fresh = (res.data as R[]).map(toPlace).filter((p): p is CatalogPlace => p != null)
      } catch { /* sin red: vale lo guardado */ }
      if (!alive) return
      if (fresh && fresh.length > 0) {
        setState({ places: fresh, loading: false, failed: false })
        try { await AsyncStorage.setItem(KEY, JSON.stringify(fresh)) } catch { /* solo memoria */ }
      } else {
        setState({ places: cached, loading: false, failed: cached.length === 0 })
      }
    })()
    return () => { alive = false }
  }, [tick])

  return { ...state, reload: () => setTick(n => n + 1) }
}
