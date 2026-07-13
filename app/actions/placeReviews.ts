'use server'
import { createMemo } from '@/lib/cache/serverMemo'
import { enforceQuota } from '@/lib/subscriptions/server'

// Reseñas de Google (Places New) con caché en memoria (24h) y cuota por usuario.
// Se piden solo cuando el usuario abre la pestaña "Reseñas" de un lugar.

const MAPS_KEY = process.env.GOOGLE_MAPS_SERVER_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY!

export type PlaceReview = {
  author: string
  rating: number
  text: string
  when: string
  photo?: string
}

const reviewsMemo = createMemo<PlaceReview[]>(24 * 60 * 60 * 1000)

export async function getPlaceReviews(placeId: string): Promise<PlaceReview[]> {
  if (!placeId) return []
  const cached = reviewsMemo.get(placeId)
  if (cached !== undefined) return cached
  if (!(await enforceQuota('maps', 1))) return []
  try {
    const res = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`, {
      headers: { 'X-Goog-Api-Key': MAPS_KEY, 'X-Goog-FieldMask': 'reviews' },
      cache: 'no-store',
    })
    if (!res.ok) return []
    const data = await res.json()
    const reviews: PlaceReview[] = (data?.reviews ?? [])
      .map((r: {
        authorAttribution?: { displayName?: string; photoUri?: string }
        rating?: number
        text?: { text?: string }
        originalText?: { text?: string }
        relativePublishTimeDescription?: string
      }): PlaceReview => ({
        author: r.authorAttribution?.displayName ?? 'Anónimo',
        rating: r.rating ?? 0,
        text:   r.text?.text ?? r.originalText?.text ?? '',
        when:   r.relativePublishTimeDescription ?? '',
        photo:  r.authorAttribution?.photoUri,
      }))
      .filter((r: PlaceReview) => r.text.trim().length > 0)
    reviewsMemo.set(placeId, reviews)
    return reviews
  } catch {
    return []
  }
}
