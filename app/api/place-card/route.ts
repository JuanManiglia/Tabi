// Fichas de lugar para la app nativa. GET /api/place-card?ids=a,b,c
//
// Autenticación por cabecera (la app no usa cookies): Authorization: Bearer <token
// de Supabase>. El cliente se crea con ese token, así las escrituras en la caché
// compartida place_cards pasan por RLS como ese usuario, sin clave de servicio.
// Si la tabla aún no existe (migración 045 sin aplicar) se sigue sin caché.

import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { allowUsage } from '@/lib/places/usage'
import { hasCoords, isCardFresh, wantsSiblingHours, withSiblingHours, type PlaceCard } from '@/lib/places/card'
import { addSiblingHours, fetchCard, mapLimit } from '@/lib/places/fetchCard'

export const runtime = 'nodejs'

const MAX_IDS = 20
const CONCURRENCY = 5
// Búsquedas de ficha hermana (horario prestado) por petición; el resto queda para la siguiente.
const MAX_SIBLING_LOOKUPS = 6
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

  const pending = ids.filter(id => !cards.has(id))
  // Solo lo que va a Google cuenta para el tope diario; superado, se sirve lo guardado.
  const allowed = pending.length === 0 || await allowUsage(sb, 'card', pending.length)
  if (!allowed) console.warn(JSON.stringify({ evt: 'usage_limit', kind: 'card', n: pending.length }))
  const toFetch = allowed ? pending : []
  for (const id of allowed ? [] : pending) {
    const old = stale.get(id)
    if (old) cards.set(id, old)
  }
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

  // Fichas sin horario de sitios que suelen tenerlo (templos, museos…): se busca
  // una ficha vecina de Google con el mismo nombre y se toma prestado el suyo.
  const lacking = Array.from(cards.values()).filter(wantsSiblingHours).slice(0, MAX_SIBLING_LOOKUPS)
  // Las guardadas sin coordenadas cuestan una consulta más: primero se refrescan.
  const cost = lacking.length + lacking.filter(c => !hasCoords(c)).length
  if (lacking.length > 0 && await allowUsage(sb, 'card', cost)) {
    const patched = await mapLimit(lacking, CONCURRENCY, async old => {
      const card = hasCoords(old) ? old : await fetchCard(old.placeId)
      if (!card) return null
      // Google tampoco da coordenadas, o la ficha nueva ya trae horario: no hay nada que buscar.
      const next = !wantsSiblingHours(card) ? card : hasCoords(card) ? await addSiblingHours(card) : withSiblingHours(card, null)
      if (next) {
        try {
          await sb.from('place_cards').upsert({ google_place_id: next.placeId, card: next, fetched_at: next.fetchedAt })
        } catch { /* caché compartida best-effort */ }
      }
      return next
    })
    for (const card of patched) if (card) cards.set(card.placeId, card)
  }

  return json({ cards: ids.map(id => cards.get(id)).filter((c): c is PlaceCard => !!c) })
}
