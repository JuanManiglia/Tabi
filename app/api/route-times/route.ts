// Tiempos de traslado entre paradas para la app nativa. POST /api/route-times { legs }
//
// Autenticación por cabecera como /api/live-notify: Authorization: Bearer <token de Supabase>.
// Solo devuelve minutos: NO escribe en route_cache, porque la web espera ahí la
// geometría completa del tramo y aquí solo hay duración. Lo no transporte público
// se lee antes de ese caché compartido (con el cliente del usuario, por RLS).

import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { directionsParams, durationFromDirections, isTransitLeg, legKey, parseLegRequests, type LegRequest } from '@/lib/maps/legTimes'
import { allowUsage } from '@/lib/places/usage'

export const runtime = 'nodejs'

const MAX_LEGS = 12
const CONCURRENCY = 6
const FETCH_TIMEOUT_MS = 8000

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })

// undefined = no se pudo consultar (la clave no sale en la respuesta); null = Google no encontró ruta.
async function askGoogle(leg: LegRequest, apiKey: string): Promise<number | null | undefined> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS)
  try {
    const res = await fetch(`https://maps.googleapis.com/maps/api/directions/json?${directionsParams(leg, apiKey)}`, {
      signal: ctrl.signal,
      cache: 'no-store',
    })
    if (!res.ok) return undefined
    const data = (await res.json()) as { status?: unknown }
    // Solo "sin ruta" de verdad cuenta como null; cuota o clave rechazada no son un dato.
    if (data.status === 'ZERO_RESULTS' || data.status === 'NOT_FOUND') return null
    if (data.status !== 'OK') return undefined
    return durationFromDirections(data)
  } catch {
    return undefined
  } finally {
    clearTimeout(timer)
  }
}

export async function POST(req: Request) {
  const token = (req.headers.get('authorization') ?? '').match(/^Bearer\s+(.+)$/i)?.[1]
  if (!token) return json({ error: 'No autenticado' }, 401)

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Cuerpo inválido' }, 400)
  }
  const legs = parseLegRequests(body, MAX_LEGS)
  if (!legs) return json({ error: 'Cuerpo inválido' }, 400)

  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: userData, error: userError } = await sb.auth.getUser(token)
  if (userError || !userData?.user) return json({ error: 'No autenticado' }, 401)

  const times: Record<string, number | null> = {}
  if (legs.length === 0) return json({ times })

  // 1) Caché compartido: solo modos fijos; el transporte público cambia con la hora.
  const cacheKeyOf = (l: LegRequest) => legKey(l.from, l.to, l.mode)
  const cacheable = legs.filter(l => !isTransitLeg(l.mode))
  const cached = new Map<string, number | null>()
  if (cacheable.length > 0) {
    try {
      // Cast: route_cache no está en los tipos generados.
      const { data, error } = await (sb as any)
        .from('route_cache').select('key, result').in('key', Array.from(new Set(cacheable.map(cacheKeyOf))))
      if (!error) {
        for (const row of (data ?? []) as Array<{ key: string; result: { durationMin?: unknown } | null }>) {
          // result nulo = "sin ruta" guardado: acierto válido.
          if (row.result === null) cached.set(row.key, null)
          else if (typeof row.result?.durationMin === 'number' && Number.isFinite(row.result.durationMin)) cached.set(row.key, row.result.durationMin)
        }
      }
    } catch { /* sin caché se pregunta a Google */ }
  }

  const pending: LegRequest[] = []
  let fromCache = 0
  for (const l of legs) {
    const k = cacheKeyOf(l)
    if (!isTransitLeg(l.mode) && cached.has(k)) {
      times[l.key] = cached.get(k) ?? null
      fromCache++
    } else {
      pending.push(l)
    }
  }

  // 2) Google, solo para lo que falta y si la cuota diaria lo permite.
  let fromGoogle = 0
  let limited = false
  const apiKey = process.env.GOOGLE_MAPS_SERVER_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
  if (pending.length > 0 && apiKey) {
    if (await allowUsage(sb, 'route', pending.length)) {
      let next = 0
      const worker = async () => {
        while (next < pending.length) {
          const leg = pending[next++]
          const minutes = await askGoogle(leg, apiKey)
          if (minutes !== undefined) {
            times[leg.key] = minutes
            fromGoogle++
          }
        }
      }
      await Promise.all(Array.from({ length: Math.min(CONCURRENCY, pending.length) }, worker))
    } else {
      limited = true
    }
  }

  console.log(JSON.stringify({ evt: 'route_times', legs: legs.length, cache: fromCache, google: fromGoogle, limited }))
  return json({ times })
}
