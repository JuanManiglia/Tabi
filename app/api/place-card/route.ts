// Fichas de lugar para la app nativa. GET /api/place-card?ids=a,b,c
//
// Autenticación por cabecera (la app no usa cookies): Authorization: Bearer <token
// de Supabase>. El cliente se crea con ese token, así las escrituras en la caché
// compartida place_cards pasan por RLS como ese usuario, sin clave de servicio.
// Si la tabla aún no existe (migración 045 sin aplicar) se sigue sin caché.

import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { CARD_FIELD_MASK, isCardFresh, toPlaceCard, type PlaceCard } from '@/lib/places/card'

export const runtime = 'nodejs'

const MAPS_KEY = process.env.GOOGLE_MAPS_SERVER_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY!
const MAX_IDS = 20
const CONCURRENCY = 5
const ID_RE = /^[A-Za-z0-9_-]{10,200}$/

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })

async function fetchCard(id: string): Promise<PlaceCard | null> {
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
async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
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

export async function GET(req: Request) {
  const token = (req.headers.get('authorization') ?? '').match(/^Bearer\s+(.+)$/i)?.[1]
  if (!token) return json({ error: 'No autenticado' }, 401)

  const ids = Array.from(new Set((new URL(req.url).searchParams.get('ids') ?? '').split(',').map(s => s.trim()).filter(Boolean)))
  if (ids.length === 0) return json({ cards: [] })
  if (ids.length > MAX_IDS) return json({ error: `Máximo ${MAX_IDS} ids` }, 400)
  if (!ids.every(id => ID_RE.test(id))) return json({ error: 'Id inválido' }, 400)

  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: userData, error: userError } = await sb.auth.getUser(token)
  if (userError || !userData?.user) return json({ error: 'No autenticado' }, 401)

  const now = new Date()
  const cards = new Map<string, PlaceCard>()
  const stale = new Map<string, PlaceCard>()
  try {
    const { data } = await sb.from('place_cards').select('google_place_id, card').in('google_place_id', ids)
    for (const r of (data ?? []) as Array<{ google_place_id: string; card: PlaceCard }>) {
      if (!r.card || typeof r.card !== 'object') continue
      if (isCardFresh(r.card, now)) cards.set(r.google_place_id, r.card)
      else stale.set(r.google_place_id, r.card)
    }
  } catch { /* tabla ausente: seguimos sin caché */ }

  const toFetch = ids.filter(id => !cards.has(id))
  const fetched = await mapLimit(toFetch, CONCURRENCY, async id => {
    const card = await fetchCard(id)
    if (card) {
      try {
        await sb.from('place_cards').upsert({ google_place_id: id, card, fetched_at: card.fetchedAt })
      } catch { /* caché compartida best-effort */ }
    }
    return [id, card ?? stale.get(id) ?? null] as const
  })
  for (const [id, card] of fetched) if (card) cards.set(id, card)

  return json({ cards: ids.map(id => cards.get(id)).filter((c): c is PlaceCard => !!c) })
}
