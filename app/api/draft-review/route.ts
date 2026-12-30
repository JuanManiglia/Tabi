// Repaso con IA del borrador de un viaje. POST /api/draft-review
//
// La app manda solo ids del catálogo, claves de ciudad y números; los nombres y
// datos de cada lugar salen del servidor (catalog_places), para que la ruta no
// sirva para generar contenido arbitrario. Claude devuelve propuestas de cambio
// y aquí se descartan las que no encajan con el viaje antes de responder.
//
// Autenticación igual que place-card: Authorization: Bearer <token de Supabase>.
// Cuenta para el tope diario del usuario (migración 062, kind 'review').

import Anthropic from '@anthropic-ai/sdk'
import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { allowUsage } from '@/lib/places/usage'
import { REVIEW_SCHEMA, buildReviewPrompt, parseReviewInput, toProposals, type ReviewPlace } from '@/lib/create/review'

export const runtime = 'nodejs'
export const maxDuration = 60

const MODEL = 'claude-sonnet-5-6'

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })

type ReviewErrorKind = 'api' | 'refusal' | 'max_tokens' | 'parse'
const warn = (kind: ReviewErrorKind, status?: number) => console.warn(JSON.stringify({ evt: 'review_error', kind, status: status ?? null }))

type R = Record<string, unknown>
function toPlace(r: R): ReviewPlace | null {
  if (typeof r.id !== 'string' || typeof r.city !== 'string' || typeof r.name !== 'string' || typeof r.lat !== 'number' || typeof r.lng !== 'number') return null
  return {
    id: r.id, city: r.city, name: r.name, lat: r.lat, lng: r.lng,
    area: typeof r.area === 'string' && r.area.trim() !== '' ? r.area : null,
    rank: r.rank === 1 || r.rank === 2 ? r.rank : 3,
    stayMin: typeof r.stay_min === 'number' ? r.stay_min : 60,
    why: typeof r.why === 'string' ? r.why : '',
    passing: r.passing === true,
  }
}

export async function POST(req: Request) {
  const token = (req.headers.get('authorization') ?? '').match(/^Bearer\s+(.+)$/i)?.[1]
  if (!token) return json({ error: 'No autenticado' }, 401)

  let body: unknown
  try { body = await req.json() } catch { return json({ error: 'Petición inválida' }, 400) }
  const input = parseReviewInput(body)
  if (!input) return json({ error: 'Petición inválida' }, 400)

  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: userData, error: userError } = await sb.auth.getUser(token)
  if (userError || !userData?.user) return json({ error: 'No autenticado' }, 401)

  // Catálogo de las ciudades del viaje: lo del plan y las alternativas.
  const { data, error } = await sb
    .from('catalog_places')
    .select('id, city, name, area, rank, stay_min, lat, lng, why, passing')
    .in('city', input.cities.map(c => c.city))
  if (error) return json({ error: 'Catálogo no disponible' }, 503)
  const places = ((data ?? []) as R[]).map(toPlace).filter((p): p is ReviewPlace => p !== null)
  if (places.length === 0) return json({ error: 'Catálogo no disponible' }, 503)

  if (!await allowUsage(sb, 'review', 1)) {
    console.warn(JSON.stringify({ evt: 'usage_limit', kind: 'review' }))
    return json({ error: 'limit' }, 429)
  }

  const { system, user, refs } = buildReviewPrompt(input, places)
  const t0 = Date.now()
  try {
    const response = await new Anthropic().messages.create({
      model: MODEL,
      max_tokens: 6000,
      system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: user }],
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: REVIEW_SCHEMA } },
    })
    if (response.stop_reason === 'refusal') { warn('refusal'); return json({ error: 'ia' }, 502) }
    if (response.stop_reason === 'max_tokens') { warn('max_tokens'); return json({ error: 'ia' }, 502) }

    let text = ''
    for (const block of response.content) {
      if (block.type === 'text') { text = block.text; break }
    }
    let output: unknown
    try { output = JSON.parse(text) } catch { warn('parse'); return json({ error: 'ia' }, 502) }

    const review = toProposals(output, input, places, refs)
    console.log(JSON.stringify({ evt: 'review', days: input.plan.length, cities: input.cities.length, proposals: review.proposals.length, ms: Date.now() - t0 }))
    return json(review)
  } catch (e) {
    warn('api', e instanceof Anthropic.APIError ? e.status : undefined)
    return json({ error: 'ia' }, 502)
  }
}
