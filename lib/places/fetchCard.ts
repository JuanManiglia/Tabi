// Módulo de SERVIDOR: obtiene la ficha de un lugar desde Google Places (New).
// Lo comparten /api/place-card y /api/place-guide-card.

import { CARD_FIELD_MASK, toPlaceCard, type PlaceCard } from '@/lib/places/card'

const MAPS_KEY = process.env.GOOGLE_MAPS_SERVER_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY!

export async function fetchCard(id: string): Promise<PlaceCard | null> {
  try {
    const res = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(id)}?languageCode=es`, {
      headers: { 'X-Goog-Api-Key': MAPS_KEY, 'X-Goog-FieldMask': CARD_FIELD_MASK },
      cache: 'no-store',
    })
    if (!res.ok) return null
    return toPlaceCard(id, await res.json(), new Date().toISOString())
  } catch {
    return null
  }
}

// Ejecuta `fn` sobre cada elemento con un máximo de `limit` en paralelo.
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const i = next++
      out[i] = await fn(items[i])
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return out
}
