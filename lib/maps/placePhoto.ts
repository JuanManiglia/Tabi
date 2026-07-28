import 'server-only'
import { createMemo } from '@/lib/cache/serverMemo'
import { enforceQuota } from '@/lib/subscriptions/server'

// Server-only key with fallback to the public one (mismo patrón que geocode.ts).
const MAPS_KEY = process.env.GOOGLE_MAPS_SERVER_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY!

// La foto de portada de un lugar no cambia a diario — memo hits son gratis
// (sin cargo de cuota) y sobreviven mientras la instancia esté caliente.
const photoMemo = createMemo<string | null>(7 * 24 * 60 * 60 * 1000)

/** Key-less, CDN-cacheable photo URL via nuestro proxy (ver app/api/place-photo).
 *  Mantiene la clave de Maps fuera del cliente y factura la foto a Google una vez. */
const photoProxyUrl = (name: string, w: number) =>
  `/api/place-photo?name=${encodeURIComponent(name)}&w=${w}`

/**
 * Foto de portada para un lugar ya identificado (con google_place_id) — pide
 * solo el campo `photos` de Place Details (New), sin atmosphere/contact/etc.,
 * mucho más barato que una Text Search completa. Compartida por el backfill
 * de fotos y cualquier otro sitio que necesite una miniatura sin repetir la
 * búsqueda. Metered against the per-user quota/budget.
 */
export async function fetchPlacePhotoUrl(placeId: string): Promise<string | null> {
  const cached = photoMemo.get(placeId)
  if (cached !== undefined) return cached

  if (!(await enforceQuota('maps', 1))) return null
  try {
    const res = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`, {
      headers: { 'X-Goog-Api-Key': MAPS_KEY, 'X-Goog-FieldMask': 'photos' },
      cache: 'no-store',
    })
    if (!res.ok) return null // id inválido o error transitorio — no se cachea, se reintenta luego
    const data = await res.json()
    const photoName = data.photos?.[0]?.name ?? null
    const url = photoName ? photoProxyUrl(photoName, 800) : null
    // Se cachea también "sin foto" (respuesta válida) — evita re-facturar cuota
    // cada vez por un lugar que realmente no tiene fotos en Google.
    photoMemo.set(placeId, url)
    return url
  } catch {
    return null
  }
}
