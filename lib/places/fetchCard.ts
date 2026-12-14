// Módulo de SERVIDOR: obtiene la ficha de un lugar desde Google Places (New).
// Lo comparten /api/place-card y /api/place-guide-card.

import { CARD_FIELD_MASK, SIBLING_RADIUS_M, pickSibling, siblingSearchType, toPlaceCard, withSiblingHours, type PlaceCard } from '@/lib/places/card'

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

// Busca una ficha hermana con horario (ver pickSibling) y devuelve la ficha con el
// resultado apuntado. null si la consulta falla: se reintentará otro día.
export async function addSiblingHours(card: PlaceCard): Promise<PlaceCard | null> {
  const type = siblingSearchType(card)
  const ask = (withType: boolean) => fetch('https://places.googleapis.com/v1/places:searchNearby', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': MAPS_KEY,
      'X-Goog-FieldMask': 'places.id,places.displayName,places.location,places.regularOpeningHours',
    },
    body: JSON.stringify({
      languageCode: 'es',
      maxResultCount: 20,
      rankPreference: 'DISTANCE',
      ...(withType && type ? { includedTypes: [type] } : {}),
      locationRestriction: { circle: { center: { latitude: card.lat, longitude: card.lng }, radius: SIBLING_RADIUS_M } },
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  })
  try {
    let res = await ask(true)
    // Google rechaza algunos tipos como filtro: se repite sin él.
    if (res.status === 400 && type) res = await ask(false)
    if (!res.ok) return null
    const body = (await res.json()) as { places?: unknown }
    return withSiblingHours(card, pickSibling(card, body.places))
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
