// Avisos push del modo guía para la app nativa. POST /api/live-notify { tripId, kind, stopId? }
//
// Autenticación por cabecera como /api/place-search: Authorization: Bearer <token de Supabase>.
// Solo el guía actual del viaje puede avisar. Los destinatarios son el resto del grupo
// (menos quien dejó de seguir al guía) y los tokens se leen con el cliente de servicio,
// porque la RLS solo deja ver los propios. Nunca se devuelven tokens ni datos ajenos.

import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { allowUsage } from '@/lib/places/usage'
import { buildPushMessages, chunk, deadTokens, type PushKind } from '@/lib/live/push'

export const runtime = 'nodejs'

const EXPO_URL = 'https://exp.host/--/api/v2/push/send'
const BATCH = 100
const SEND_TIMEOUT_MS = 8000
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })

type Row = Record<string, unknown>
const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

export async function POST(req: Request) {
  const token = (req.headers.get('authorization') ?? '').match(/^Bearer\s+(.+)$/i)?.[1]
  if (!token) return json({ error: 'No autenticado' }, 401)

  let body: { tripId?: unknown; kind?: unknown; stopId?: unknown }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Cuerpo inválido' }, 400)
  }
  const tripId = typeof body.tripId === 'string' && UUID.test(body.tripId) ? body.tripId : null
  const kind: PushKind | null = body.kind === 'visited' || body.kind === 'plan' ? body.kind : null
  const stopId = body.stopId === undefined || body.stopId === null ? null : (typeof body.stopId === 'string' && UUID.test(body.stopId) ? body.stopId : undefined)
  if (!tripId || !kind || stopId === undefined) return json({ error: 'Cuerpo inválido' }, 400)
  if (kind === 'visited' && !stopId) return json({ error: 'Falta la parada' }, 400)

  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: userData, error: userError } = await sb.auth.getUser(token)
  if (userError || !userData?.user) return json({ error: 'No autenticado' }, 401)
  const me = userData.user.id

  // La RLS de trip_live solo deja leerla a los miembros del viaje.
  const live = await sb.from('trip_live').select('*').eq('trip_id', tripId).maybeSingle()
  if (live.error || str((live.data as Row | null)?.guide_user_id) !== me) return json({ error: 'No eres el guía' }, 403)

  if (!(await allowUsage(sb, 'notify', 1))) {
    console.warn(JSON.stringify({ evt: 'usage_limit', kind: 'notify', n: 1 }))
    return json({ sent: 0, error: 'limite' }, 429)
  }

  // Sin la clave de servicio no se pueden leer los tokens de los demás: no hay a quién avisar.
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!serviceKey) {
    console.warn(JSON.stringify({ evt: 'live_notify', failed: 'sin_clave_de_servicio' }))
    return json({ sent: 0 })
  }
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  try {
    const [trip, collabs, mutes] = await Promise.all([
      admin.from('trips').select('*').eq('id', tripId).maybeSingle(),
      admin.from('trip_collaborators').select('user_id').eq('trip_id', tripId).eq('status', 'accepted'),
      admin.from('trip_live_mutes').select('user_id').eq('trip_id', tripId),
    ])
    const tripRow = trip.data as Row | null
    if (!tripRow) return json({ sent: 0 })

    const muted = new Set(((mutes.error ? [] : mutes.data) ?? []).map((m: Row) => str(m.user_id)))
    const ids = new Set<string>()
    const owner = str(tripRow.owner_id)
    if (owner) ids.add(owner)
    for (const c of (collabs.data ?? []) as Row[]) {
      const id = str(c.user_id)
      if (id) ids.add(id)
    }
    ids.delete(me)
    const recipients = Array.from(ids).filter(id => !muted.has(id))
    if (recipients.length === 0) return json({ sent: 0 })

    const tokenRows = await admin.from('push_tokens').select('token').in('user_id', recipients)
    const tokens = Array.from(new Set(((tokenRows.error ? [] : tokenRows.data) ?? []).map((r: Row) => str(r.token)).filter((t): t is string => !!t)))
    if (tokens.length === 0) return json({ sent: 0 })

    // Títulos: la parada marcada y la siguiente sin visitar del mismo día.
    let stopTitle: string | null = null
    let nextTitle: string | null = null
    if (kind === 'visited' && stopId) {
      const places = await admin.from('places').select('*').eq('trip_id', tripId)
      const rows = (places.error ? [] : places.data ?? []) as Row[]
      const stop = rows.find(p => p.id === stopId)
      if (!stop) return json({ error: 'Parada desconocida' }, 400)
      stopTitle = str(stop.title)
      const dayId = str(stop.trip_day_id)
      const next = rows
        .filter(p => p.id !== stopId && str(p.trip_day_id) === dayId && !p.visited_at && num(p.sort_order) > num(stop.sort_order))
        .sort((a, b) => num(a.sort_order) - num(b.sort_order))[0]
      nextTitle = next ? str(next.title) : null
    }

    const actor = await admin.from('users').select('*').eq('id', me).maybeSingle()
    const actorName = str((actor.data as Row | null)?.name)?.trim().split(/\s+/)[0] ?? null

    const messages = buildPushMessages({
      kind, tripId, tripTitle: str(tripRow.title), actorName, stopId, stopTitle, nextTitle, tokens,
    })
    if (messages.length === 0) return json({ sent: 0 })

    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), SEND_TIMEOUT_MS)
    const dead: string[] = []
    let sent = 0
    try {
      for (const batch of chunk(messages, BATCH)) {
        const res = await fetch(EXPO_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(batch),
          signal: ctrl.signal,
          cache: 'no-store',
        })
        if (!res.ok) continue
        const tickets = ((await res.json()) as { data?: unknown }).data
        dead.push(...deadTokens(batch.map(m => m.to), tickets))
        if (Array.isArray(tickets)) sent += tickets.filter((t: { status?: unknown } | null) => t?.status === 'ok').length
      }
    } catch { /* tiempo agotado o sin red: se cuenta lo enviado hasta ahora */ } finally {
      clearTimeout(timer)
    }

    if (dead.length > 0) await admin.from('push_tokens').delete().in('token', dead)
    console.log(JSON.stringify({ evt: 'live_notify', kind, sent, dead: dead.length }))
    return json({ sent })
  } catch {
    console.log(JSON.stringify({ evt: 'live_notify', kind, failed: true }))
    return json({ sent: 0 })
  }
}
