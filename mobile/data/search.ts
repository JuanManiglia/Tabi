import type { PlaceHit } from '@/lib/places/search'
import { supabase } from './supabase'

// Buscador de lugares (servidor: /api/place-search). Misma base de API que cards.ts.
export const PHOTO_BASE: string = process.env.EXPO_PUBLIC_API_URL ?? 'https://tabi-app-six.vercel.app'

export async function searchPlaces(
  q: string,
  near?: { lat: number; lng: number } | null,
): Promise<{ ok: true; hits: PlaceHit[] } | { ok: false; reason: 'sin sesión' | 'sin red' | 'límite' | 'error' }> {
  try {
    if (!supabase) return { ok: false, reason: 'sin sesión' }
    let token: string | undefined
    try {
      token = (await supabase.auth.getSession()).data.session?.access_token
    } catch { /* sin sesión */ }
    if (!token) return { ok: false, reason: 'sin sesión' }

    const params = new URLSearchParams({ q: q.trim() })
    if (near && Number.isFinite(near.lat) && Number.isFinite(near.lng)) {
      params.set('lat', String(near.lat))
      params.set('lng', String(near.lng))
    }

    let res: Response
    try {
      res = await fetch(`${PHOTO_BASE}/api/place-search?${params.toString()}`, { headers: { Authorization: `Bearer ${token}` } })
    } catch {
      return { ok: false, reason: 'sin red' }
    }
    if (res.status === 401) return { ok: false, reason: 'sin sesión' }
    if (res.status === 429) return { ok: false, reason: 'límite' }
    if (!res.ok) return { ok: false, reason: 'error' }
    const body = (await res.json()) as { hits?: unknown }
    return { ok: true, hits: Array.isArray(body.hits) ? (body.hits as PlaceHit[]) : [] }
  } catch {
    return { ok: false, reason: 'error' }
  }
}
