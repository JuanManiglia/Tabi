// Fichas de lugar para la app nativa. GET /api/place-card?ids=a,b,c
//
// Autenticación por cabecera (la app no usa cookies): Authorization: Bearer <token
// de Supabase>. El cliente se crea con ese token, así las escrituras en la caché
// compartida place_cards pasan por RLS como ese usuario, sin clave de servicio.
// Si la tabla aún no existe (migración 045 sin aplicar) se sigue sin caché.

import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { isCardFresh, type PlaceCard } from '@/lib/places/card'
import { fetchCard, mapLimit } from '@/lib/places/fetchCard'

export const runtime = 'nodejs'

const MAX_IDS = 20
const CONCURRENCY = 5
const ID_RE = /^[A-Za-z0-9_-]{10,200}$/

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })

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
