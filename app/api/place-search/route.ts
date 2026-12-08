// Buscador de lugares para la app nativa. GET /api/place-search?q=<texto>&lat=<n>&lng=<n>
//
// Autenticación por cabecera como /api/place-card: Authorization: Bearer <token de Supabase>.
// Consulta Places (New) searchText con la clave de servidor y devuelve { hits }.

import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { allowUsage } from '@/lib/places/usage'
import { SEARCH_FIELD_MASK, toPlaceHits } from '@/lib/places/search'

export const runtime = 'nodejs'

const MAPS_KEY = process.env.GOOGLE_MAPS_SERVER_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY!
const MIN_Q = 2
const MAX_Q = 80
const BIAS_RADIUS_M = 20000

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })

// Número finito dentro de un rango, o null (también si el parámetro falta o está vacío).
function coord(raw: string | null, min: number, max: number): number | null {
  if (raw === null || raw.trim() === '') return null
  const n = Number(raw)
  return Number.isFinite(n) && n >= min && n <= max ? n : null
}

export async function GET(req: Request) {
  const token = (req.headers.get('authorization') ?? '').match(/^Bearer\s+(.+)$/i)?.[1]
  if (!token) return json({ error: 'No autenticado' }, 401)

  const params = new URL(req.url).searchParams
  const q = (params.get('q') ?? '').trim()
  if (q.length < MIN_Q || q.length > MAX_Q) return json({ error: 'Búsqueda inválida' }, 400)

  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: userData, error: userError } = await sb.auth.getUser(token)
  if (userError || !userData?.user) return json({ error: 'No autenticado' }, 401)

  if (!(await allowUsage(sb, 'search', 1))) {
    console.warn(JSON.stringify({ evt: 'usage_limit', kind: 'search', n: 1 }))
    return json({ hits: [], error: 'limite' }, 429)
  }

  const lat = coord(params.get('lat'), -90, 90)
  const lng = coord(params.get('lng'), -180, 180)
  const biased = lat !== null && lng !== null

  const body: Record<string, unknown> = { textQuery: q, languageCode: 'es', pageSize: 8 }
  if (biased) body.locationBias = { circle: { center: { latitude: lat, longitude: lng }, radius: BIAS_RADIUS_M } }

  const t0 = Date.now()
  try {
    const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': MAPS_KEY, 'X-Goog-FieldMask': SEARCH_FIELD_MASK },
      body: JSON.stringify(body),
      cache: 'no-store',
    })
    if (!res.ok) throw new Error(`google ${res.status}`)
    const hits = toPlaceHits(await res.json())
    console.log(JSON.stringify({ evt: 'place_search', n: hits.length, biased, ms: Date.now() - t0 }))
    return json({ hits })
  } catch {
    console.log(JSON.stringify({ evt: 'place_search', n: 0, biased, ms: Date.now() - t0, failed: true }))
    return json({ hits: [], error: 'busqueda' }, 502)
  }
}
