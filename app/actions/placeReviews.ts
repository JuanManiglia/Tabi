'use server'
import Anthropic from '@anthropic-ai/sdk'
import { createMemo } from '@/lib/cache/serverMemo'
import { enforceQuota } from '@/lib/subscriptions/server'
import { createClient } from '@/lib/supabase/server'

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
    // Ronda P (P6) — languageCode=es: esta es una llamada REST directa desde
    // el servidor, no hereda el language="es" que APIProvider fija para el
    // SDK del cliente (MapPanel) — hay que pedirlo aquí también. El caché
    // (reviewsMemo) es en memoria, se cae solo con el próximo cold start /
    // despliegue — sin entradas viejas en inglés que purgar a mano.
    const res = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?languageCode=es`, {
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

// ─── Ronda Q (Q3) — resumen IA de reseñas ("Aspectos destacados") ─────────────
// Caché COMPARTIDA entre usuarios por google_place_id (migración 037,
// place_review_summaries) — mismo patrón que place_dwell/place_hours: el
// primer viaje que pasa por un lugar paga el resumen una vez, el resto lo
// reusa gratis. Degrada sin la tabla (la 037 se aplica a mano después de
// mergear) — cualquier error de Postgres se trata como "sin caché", nunca
// bloquea el resumen en sí.
const SUMMARY_MODEL = 'claude-haiku-4-5-20251001'
const SUMMARY_TTL_DAYS = 90

async function getCachedSummary(googlePlaceId: string): Promise<string | null> {
  try {
    const sb = (await createClient()) as any
    const { data, error } = await sb
      .from('place_review_summaries')
      .select('summary, created_at')
      .eq('google_place_id', googlePlaceId)
      .maybeSingle()
    if (error || !data) return null
    const ageDays = (Date.now() - new Date(data.created_at).getTime()) / (24 * 60 * 60 * 1000)
    if (ageDays > SUMMARY_TTL_DAYS) return null // vencido — se regenera abajo
    return data.summary as string
  } catch {
    return null // tabla ausente (pre-037) u otro fallo — degrada sin romper
  }
}

async function storeSummary(googlePlaceId: string, summary: string): Promise<void> {
  try {
    const sb = (await createClient()) as any
    await sb.from('place_review_summaries').upsert({
      google_place_id: googlePlaceId,
      summary,
      lang: 'es',
      model: SUMMARY_MODEL,
      created_at: new Date().toISOString(),
    })
  } catch {
    /* caché compartida best-effort — nunca bloquea la respuesta al usuario */
  }
}

/**
 * "Aspectos destacados" — resumen de 6-10 líneas en español a partir de las
 * reseñas de Google ya traídas (getPlaceReviews). null si no hay reseñas
 * suficientes o no hay cuota — la UI simplemente oculta el bloque.
 */
export async function getPlaceReviewSummary(googlePlaceId: string, reviews: PlaceReview[]): Promise<string | null> {
  if (!googlePlaceId || reviews.length === 0) return null

  const cached = await getCachedSummary(googlePlaceId)
  if (cached) return cached

  if (!(await enforceQuota('ai'))) return null

  const reviewsText = reviews.slice(0, 12)
    .map(r => `- (${r.rating}★) ${r.text.slice(0, 300)}`)
    .join('\n')

  try {
    const client = new Anthropic()
    const msg = await client.messages.create({
      model: SUMMARY_MODEL,
      max_tokens: 500,
      messages: [{
        role: 'user',
        content: `Eres un editor de guías de viaje. A partir de estas reseñas reales de Google sobre un lugar, escribe un resumen de "Aspectos destacados" EN ESPAÑOL, de 6 a 10 líneas cortas, tono cercano y directo (nada de relleno ni frases genéricas de marketing). Menciona patrones que se repiten (qué le gusta a la gente, quejas frecuentes, mejores momentos para ir, qué llevar) — solo lo que de verdad aparezca en las reseñas, no inventes nada que no esté ahí.

Reseñas:
${reviewsText}

Responde SOLO con el resumen (sin título, sin markdown, sin comillas).`,
      }],
    })
    const text = msg.content[0]?.type === 'text' ? msg.content[0].text.trim() : ''
    if (!text) return null
    await storeSummary(googlePlaceId, text)
    return text
  } catch {
    return null
  }
}
