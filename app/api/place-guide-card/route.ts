// Guías de lugar para la app nativa. GET /api/place-guide-card?ids=a,b
//
// Cada guía se genera UNA vez con Claude a partir de Wikipedia y se guarda en la caché
// compartida place_guides. El nombre y demás datos del lugar salen SOLO del servidor
// (place_cards o Google Places): nunca se acepta texto del cliente, para que la ruta no
// sirva para generar contenido arbitrario.
//
// Autenticación igual que place-card: Authorization: Bearer <token de Supabase>.
// Si la tabla aún no existe (migración 046 sin aplicar) se sigue sin caché.

import Anthropic from '@anthropic-ai/sdk'
import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { isCardFresh, type PlaceCard } from '@/lib/places/card'
import { fetchCard, mapLimit } from '@/lib/places/fetchCard'
import {
  GUIDE_SCHEMA,
  buildGuidePrompt,
  isGuideFresh,
  pickWikiTitle,
  toPlaceGuide,
  type GuideSource,
  type PlaceGuide,
} from '@/lib/places/guide'

export const runtime = 'nodejs'
export const maxDuration = 60

const MODEL = 'claude-haiku-5-5'
const MAX_IDS = 6
const CONCURRENCY = 3
const ID_RE = /^[A-Za-z0-9_-]{10,200}$/
const WIKI_TIMEOUT_MS = 6000
const EXTRACT_MAX_CHARS = 2500
const WIKI_UA = 'TabiTravelApp/2.0'

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })

type Extract = { title: string; lang: string; text: string; url: string }

async function wikiGet(lang: string, params: Record<string, string>): Promise<Record<string, unknown> | null> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), WIKI_TIMEOUT_MS)
  try {
    const qs = new URLSearchParams({ format: 'json', origin: '*', ...params })
    const res = await fetch(`https://${lang}.wikipedia.org/w/api.php?${qs}`, {
      headers: { 'User-Agent': WIKI_UA },
      signal: ctrl.signal,
      cache: 'no-store',
    })
    if (!res.ok) return null
    const body: unknown = await res.json()
    return typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

const titlesOf = (list: unknown): string[] =>
  (Array.isArray(list) ? list : [])
    .map(r => (typeof r === 'object' && r !== null ? (r as { title?: unknown }).title : null))
    .filter((t): t is string => typeof t === 'string')

async function wikiExtract(lang: string, name: string, lat: number | null, lng: number | null): Promise<Extract | null> {
  const candidates: string[] = []
  if (lat !== null && lng !== null) {
    const geo = await wikiGet(lang, { action: 'query', list: 'geosearch', gscoord: `${lat}|${lng}`, gsradius: '500', gslimit: '10' })
    candidates.push(...titlesOf((geo?.query as { geosearch?: unknown } | undefined)?.geosearch))
  }
  const search = await wikiGet(lang, { action: 'query', list: 'search', srsearch: name, srlimit: '5' })
  candidates.push(...titlesOf((search?.query as { search?: unknown } | undefined)?.search))

  const title = pickWikiTitle(name, candidates)
  if (!title) return null

  const page = await wikiGet(lang, {
    action: 'query',
    prop: 'extracts',
    exintro: '1',
    explaintext: '1',
    redirects: '1',
    titles: title,
  })
  const pages = (page?.query as { pages?: Record<string, { extract?: unknown }> } | undefined)?.pages
  const extract = pages ? Object.values(pages)[0]?.extract : null
  if (typeof extract !== 'string' || extract.trim() === '') return null
  return {
    title,
    lang,
    text: extract.trim().slice(0, EXTRACT_MAX_CHARS),
    url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`,
  }
}

// Primero en español; si no hay resultado, en inglés. Máximo dos extractos.
async function wikiExtracts(name: string, lat: number | null, lng: number | null): Promise<Extract[]> {
  const [es, en] = await Promise.all([wikiExtract('es', name, lat, lng), wikiExtract('en', name, lat, lng)])
  return [es, en].filter((e): e is Extract => e !== null)
}

// Devuelve la guía, o null si la generación falla (no se guarda nada).
async function generateGuide(anthropic: Anthropic, id: string, card: PlaceCard): Promise<PlaceGuide | null> {
  const name = card.name
  if (!name) return null

  const extracts = await wikiExtracts(name, card.lat ?? null, card.lng ?? null)
  const { system, user } = buildGuidePrompt({
    name,
    address: card.address ?? null,
    types: card.types,
    extracts: extracts.map(({ title, lang, text }) => ({ title, lang, text })),
  })

  try {
    const response = await anthropic.messages.create({
      model: MODEL,
      // Margen para el razonamiento del modelo además del JSON (unos 800 tokens).
      max_tokens: 4000,
      system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: user }],
      // Esfuerzo bajo: es una redacción guiada por extractos; baja la espera por guía.
      output_config: { effort: 'low', format: { type: 'json_schema', schema: GUIDE_SCHEMA } },
    })
    if (response.stop_reason === 'refusal' || response.stop_reason === 'max_tokens') return null

    let text = ''
    for (const block of response.content) {
      if (block.type === 'text') { text = block.text; break }
    }
    let output: unknown
    try {
      output = JSON.parse(text)
    } catch {
      return null
    }
    const sources: GuideSource[] = extracts.map(e => ({ title: e.title, url: e.url }))
    return toPlaceGuide(id, output, sources, MODEL, new Date().toISOString())
  } catch (e) {
    // Límite de tasa o error de la API (Anthropic.RateLimitError / APIError): se omite este id.
    if (e instanceof Anthropic.APIError) return null
    return null
  }
}

export async function GET(req: Request) {
  const token = (req.headers.get('authorization') ?? '').match(/^Bearer\s+(.+)$/i)?.[1]
  if (!token) return json({ error: 'No autenticado' }, 401)

  const ids = Array.from(new Set((new URL(req.url).searchParams.get('ids') ?? '').split(',').map(s => s.trim()).filter(Boolean)))
  if (ids.length === 0) return json({ guides: [] })
  if (ids.length > MAX_IDS) return json({ error: `Máximo ${MAX_IDS} ids` }, 400)
  if (!ids.every(id => ID_RE.test(id))) return json({ error: 'Id inválido' }, 400)

  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: userData, error: userError } = await sb.auth.getUser(token)
  if (userError || !userData?.user) return json({ error: 'No autenticado' }, 401)

  const now = new Date()
  const guides = new Map<string, PlaceGuide>()
  try {
    const { data } = await sb.from('place_guides').select('google_place_id, guide').in('google_place_id', ids)
    for (const r of (data ?? []) as Array<{ google_place_id: string; guide: PlaceGuide }>) {
      if (!r.guide || typeof r.guide !== 'object') continue
      if (isGuideFresh(r.guide, now)) guides.set(r.google_place_id, r.guide)
    }
  } catch { /* tabla ausente: seguimos sin caché */ }

  const missing = ids.filter(id => !guides.has(id))
  if (missing.length > 0) {
    // Datos del lugar: solo del servidor (caché de fichas o Google).
    const cards = new Map<string, PlaceCard>()
    try {
      const { data } = await sb.from('place_cards').select('google_place_id, card').in('google_place_id', missing)
      for (const r of (data ?? []) as Array<{ google_place_id: string; card: PlaceCard }>) {
        // Una ficha antigua sin coordenadas sirve igual: solo se pierde la búsqueda por radio.
        if (r.card && typeof r.card === 'object' && r.card.name) cards.set(r.google_place_id, r.card)
      }
    } catch { /* tabla ausente */ }

    const anthropic = new Anthropic()
    const generated = await mapLimit(missing, CONCURRENCY, async id => {
      let card = cards.get(id) ?? null
      // Sin ficha, o ficha caducada sin nombre utilizable: se pide a Google y se guarda.
      if (!card) {
        card = await fetchCard(id)
        if (card) {
          try {
            await sb.from('place_cards').upsert({ google_place_id: id, card, fetched_at: card.fetchedAt })
          } catch { /* caché compartida best-effort */ }
        }
      } else if (card.lat === undefined && !isCardFresh(card, now)) {
        // Ficha vieja sin coordenadas y caducada: se refresca para tener ubicación.
        const renewed = await fetchCard(id)
        if (renewed) {
          card = renewed
          try {
            await sb.from('place_cards').upsert({ google_place_id: id, card, fetched_at: card.fetchedAt })
          } catch { /* best-effort */ }
        }
      }
      if (!card) return null

      const guide = await generateGuide(anthropic, id, card)
      if (guide) {
        try {
          await sb.from('place_guides').upsert({ google_place_id: id, guide, created_at: guide.createdAt })
        } catch { /* caché compartida best-effort */ }
      }
      return guide
    })
    for (const g of generated) if (g) guides.set(g.placeId, g)
  }

  return json({ guides: ids.map(id => guides.get(id)).filter((g): g is PlaceGuide => !!g) })
}
