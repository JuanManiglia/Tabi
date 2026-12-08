// Guías de lugar para la app nativa. GET /api/place-guide-card?ids=a,b
//
// Cada guía se genera UNA vez con Claude a partir de Wikipedia, Wikivoyage y Wikidata, y se guarda en la caché
// compartida place_guides. El nombre y demás datos del lugar salen SOLO del servidor
// (place_cards o Google Places): nunca se acepta texto del cliente, para que la ruta no
// sirva para generar contenido arbitrario.
//
// Autenticación igual que place-card: Authorization: Bearer <token de Supabase>.
// Si la tabla aún no existe (migración 046 sin aplicar) se sigue sin caché.

import { AsyncLocalStorage } from 'node:async_hooks'
import Anthropic from '@anthropic-ai/sdk'
import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { allowUsage } from '@/lib/places/usage'
import type { PlaceCard } from '@/lib/places/card'
import { fetchCard, mapLimit } from '@/lib/places/fetchCard'
import {
  GUIDE_SCHEMA,
  articleIndexOf,
  buildGuidePrompt,
  isGuideFresh,
  isInJapan,
  pickWikiTitle,
  searchVariants,
  toPlaceGuide,
  wikidataFacts,
  type GuideLink,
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
// Wikimedia pide un identificador descriptivo con forma de contacto; uno genérico
// desde una nube compartida acaba limitado.
const WIKI_UA = 'TabiTravelApp/2.0 (https://tabi-app-six.vercel.app; guia de lugares)'

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })

type Extract = { title: string; lang: string; text: string; url: string; kind: 'wikipedia' | 'wikivoyage'; qid: string | null }

type WikiSite = { host: string; lang: string; kind: 'wikipedia' | 'wikivoyage'; geo: boolean }

const SITE_ES: WikiSite = { host: 'es.wikipedia.org', lang: 'es', kind: 'wikipedia', geo: true }
const SITE_EN: WikiSite = { host: 'en.wikipedia.org', lang: 'en', kind: 'wikipedia', geo: true }
const SITE_JA: WikiSite = { host: 'ja.wikipedia.org', lang: 'ja', kind: 'wikipedia', geo: true }
// Wikivoyage: solo búsqueda por nombre (sin geosearch).
const SITE_VOYAGE: WikiSite = { host: 'es.wikivoyage.org', lang: 'es', kind: 'wikivoyage', geo: false }

const MAX_EXTRACTS = 3
const NEARBY_RADIUS_M = 300
const NEARBY_MAX = 2
const NEARBY_CHARS = 1200
const JAPONISMO_MAX_QUERIES = 4
const JAPONISMO_MAX_LINKS = 8

// Fallos de fuentes externas durante la generación de UNA guía (cada guía corre
// en su propio contexto asíncrono). Sirve para no guardar como definitiva una
// guía escrita sin fuentes porque Wikipedia o Japonismo no respondieron.
const sourceErrors = new AsyncLocalStorage<{ n: number }>()

function noteSourceError(url: string, status: number | string) {
  const store = sourceErrors.getStore()
  if (store) store.n += 1
  let host = '?'
  try { host = new URL(url).host } catch { /* url rara */ }
  console.warn(JSON.stringify({ evt: 'src_error', host, status }))
}

async function getJsonOnce(url: string): Promise<{ ok: true; body: unknown } | { ok: false; status: number | string }> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), WIKI_TIMEOUT_MS)
  try {
    const res = await fetch(url, { headers: { 'User-Agent': WIKI_UA, Accept: 'application/json' }, signal: ctrl.signal, cache: 'no-store' })
    if (!res.ok) return { ok: false, status: res.status }
    return { ok: true, body: await res.json() }
  } catch (e) {
    return { ok: false, status: e instanceof Error && e.name === 'AbortError' ? 'timeout' : 'network' }
  } finally {
    clearTimeout(timer)
  }
}

// Un reintento ante límite de peticiones o error del servidor; el resto se da por perdido.
async function getJson(url: string): Promise<unknown> {
  let res = await getJsonOnce(url)
  if (!res.ok && (res.status === 429 || res.status === 'network' || (typeof res.status === 'number' && res.status >= 500))) {
    await new Promise(r => setTimeout(r, 500 + Math.floor(Math.random() * 500)))
    res = await getJsonOnce(url)
  }
  if (res.ok) return res.body
  noteSourceError(url, res.status)
  return null
}

const asRecord = (v: unknown): Record<string, unknown> | null =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null

async function wikiGet(host: string, params: Record<string, string>): Promise<Record<string, unknown> | null> {
  const qs = new URLSearchParams({ format: 'json', origin: '*', ...params })
  return asRecord(await getJson(`https://${host}/w/api.php?${qs}`))
}

const titlesOf = (list: unknown): string[] =>
  (Array.isArray(list) ? list : [])
    .map(r => (typeof r === 'object' && r !== null ? (r as { title?: unknown }).title : null))
    .filter((t): t is string => typeof t === 'string')

type GeoHit = { title: string; dist: number | null }

async function geoHits(host: string, lat: number, lng: number, radius: number, limit: number): Promise<GeoHit[]> {
  const geo = await wikiGet(host, { action: 'query', list: 'geosearch', gscoord: `${lat}|${lng}`, gsradius: String(radius), gslimit: String(limit) })
  const list = (geo?.query as { geosearch?: unknown } | undefined)?.geosearch
  return (Array.isArray(list) ? list : []).flatMap((r): GeoHit[] => {
    const o = asRecord(r)
    return typeof o?.title === 'string' ? [{ title: o.title, dist: typeof o.dist === 'number' ? o.dist : null }] : []
  })
}

const geoTitles = async (host: string, lat: number, lng: number, radius: number, limit: number): Promise<string[]> =>
  (await geoHits(host, lat, lng, radius, limit)).map(h => h.title)

// Extracto de un título concreto (con el elemento de Wikidata de la página, si lo tiene).
async function extractOfTitle(site: WikiSite, title: string, maxChars = EXTRACT_MAX_CHARS): Promise<Extract | null> {
  const page = await wikiGet(site.host, {
    action: 'query',
    prop: 'extracts|pageprops',
    ppprop: 'wikibase_item',
    exintro: '1',
    explaintext: '1',
    redirects: '1',
    titles: title,
  })
  const pages = (page?.query as { pages?: Record<string, { extract?: unknown; pageprops?: { wikibase_item?: unknown } }> } | undefined)?.pages
  const first = pages ? Object.values(pages)[0] : null
  const extract = first?.extract
  if (typeof extract !== 'string' || extract.trim() === '') return null
  const qid = first?.pageprops?.wikibase_item
  return {
    title,
    lang: site.lang,
    kind: site.kind,
    qid: typeof qid === 'string' && /^Q\d+$/.test(qid) ? qid : null,
    text: extract.trim().slice(0, maxChars),
    url: `https://${site.host}/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`,
  }
}

async function wikiExtract(site: WikiSite, name: string, lat: number | null, lng: number | null): Promise<Extract | null> {
  const [geo, search] = await Promise.all([
    site.geo && lat !== null && lng !== null ? geoTitles(site.host, lat, lng, 500, 10) : Promise.resolve([] as string[]),
    wikiGet(site.host, { action: 'query', list: 'search', srsearch: name, srlimit: '5' }),
  ])
  const candidates = [...geo, ...titlesOf((search?.query as { search?: unknown } | undefined)?.search)]
  const title = pickWikiTitle(name, candidates)
  return title ? extractOfTitle(site, title) : null
}

// Wikidata: datos sencillos (facts) y título del artículo en la Wikipedia japonesa.
async function wikidataInfo(qid: string): Promise<{ facts: string[]; jaTitle: string | null }> {
  const qs = new URLSearchParams({
    action: 'wbgetentities',
    ids: qid,
    props: 'sitelinks|claims',
    sitefilter: 'jawiki',
    format: 'json',
    origin: '*',
  })
  const body = asRecord(await getJson(`https://www.wikidata.org/w/api.php?${qs}`))
  const entity = asRecord(asRecord(body?.entities)?.[qid])
  if (!entity) return { facts: [], jaTitle: null }
  const ja = asRecord(asRecord(entity.sitelinks)?.jawiki)?.title
  return { facts: wikidataFacts(entity), jaTitle: typeof ja === 'string' && ja !== '' ? ja : null }
}

const decodeEntities = (s: string) =>
  s
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')

// Japonismo: SOLO título y enlace (nunca el contenido del artículo).
async function japonismoSearch(queries: string[]): Promise<GuideLink[]> {
  const lists = await Promise.all(
    queries.map(q =>
      getJson(`https://japonismo.com/wp-json/wp/v2/search?${new URLSearchParams({ search: q, per_page: '5', subtype: 'post', _fields: 'title,url' })}`),
    ),
  )
  const seen = new Set<string>()
  const links: GuideLink[] = []
  for (const list of lists) {
    for (const r of Array.isArray(list) ? list : []) {
      const o = asRecord(r)
      const url = o?.url
      const title = o?.title
      if (typeof url !== 'string' || typeof title !== 'string') continue
      if (!url.startsWith('https://japonismo.com/') || seen.has(url)) continue
      const clean = decodeEntities(title).trim()
      if (!clean) continue
      seen.add(url)
      links.push({ kind: 'japonismo', title: clean, url })
    }
  }
  return links.slice(0, JAPONISMO_MAX_LINKS)
}

const settled = async <T,>(p: Promise<T>, fallback: T): Promise<T> => {
  try {
    return await p
  } catch {
    return fallback
  }
}

type Nearby = Extract & { distanceM?: number }
type Gathered = {
  extracts: Extract[]
  nearby: Nearby[]
  facts: string[]
  wikidataUrl: string | null
  candidates: GuideLink[]
}

const LATIN_RE = /^[\x20-\x7EÀ-ɏ‐-―]+$/

// Consultas a Japonismo (máx. 4): nombre, título de la página elegida y títulos cercanos, solo alfabeto latino.
function japonismoQueries(name: string, pageTitle: string | null, nearbyTitles: string[]): string[] {
  const nameV = searchVariants(name)
  const pageV = pageTitle && pageTitle.toLowerCase() !== name.toLowerCase() ? searchVariants(pageTitle) : []
  const groups = [nameV.slice(0, 2), pageV.slice(0, 1), nearbyTitles.slice(0, 2), nameV.slice(2), pageV.slice(1)]
  const seen = new Set<string>()
  const out: string[] = []
  for (const q of groups.flat()) {
    const key = q.toLowerCase()
    if (!LATIN_RE.test(q) || seen.has(key)) continue
    seen.add(key)
    out.push(q)
  }
  return out.slice(0, JAPONISMO_MAX_QUERIES)
}

// Páginas cercanas (radio 300 m) cuando nada casa con el nombre: es, si no en, si no ja (solo en Japón).
async function nearbyExtracts(lat: number, lng: number, inJapan: boolean): Promise<Nearby[]> {
  const sites = inJapan ? [SITE_ES, SITE_EN, SITE_JA] : [SITE_ES, SITE_EN]
  for (const site of sites) {
    const hits = await settled(geoHits(site.host, lat, lng, NEARBY_RADIUS_M, NEARBY_MAX), [] as GeoHit[])
    if (hits.length === 0) continue
    const pages = await Promise.all(hits.map(h => settled(extractOfTitle(site, h.title, NEARBY_CHARS), null)))
    const found = pages.flatMap((e, i): Nearby[] => (e ? [{ ...e, distanceM: hits[i].dist ?? undefined }] : []))
    if (found.length > 0) return found
  }
  return []
}

async function gather(name: string, lat: number | null, lng: number | null, address: string | null): Promise<Gathered> {
  const inJapan = isInJapan(lat, lng, address)
  const [es, en, voyage] = await Promise.all([
    settled(wikiExtract(SITE_ES, name, lat, lng), null),
    settled(wikiExtract(SITE_EN, name, lat, lng), null),
    settled(wikiExtract(SITE_VOYAGE, name, null, null), null),
  ])

  const qid = es?.qid ?? en?.qid ?? null
  const needJaGeo = !es && !en && inJapan && lat !== null && lng !== null
  const [info, jaGeo] = await Promise.all([
    qid ? settled(wikidataInfo(qid), { facts: [], jaTitle: null }) : Promise.resolve({ facts: [] as string[], jaTitle: null as string | null }),
    needJaGeo ? settled(geoTitles(SITE_JA.host, lat, lng, 120, 1), [] as string[]) : Promise.resolve([] as string[]),
  ])

  // El japonés solo se pide si no hay extracto en español (para no alargar el prompt).
  const jaTitle = info.jaTitle ?? jaGeo[0] ?? null
  const ja = !es && jaTitle ? await settled(extractOfTitle(SITE_JA, jaTitle), null) : null

  const extracts = [es, en, ja, voyage].filter((e): e is Extract => e !== null).slice(0, MAX_EXTRACTS)

  // Nada casa con el nombre: contexto cercano para situar el lugar dentro de un recinto mayor.
  const nearby = !es && !en && !ja && lat !== null && lng !== null ? await settled(nearbyExtracts(lat, lng, inJapan), [] as Nearby[]) : []

  const candidates = inJapan
    ? await settled(japonismoSearch(japonismoQueries(name, (es ?? en ?? ja)?.title ?? null, nearby.map(n => n.title))), [] as GuideLink[])
    : []
  return {
    extracts,
    nearby,
    facts: info.facts,
    wikidataUrl: qid && info.facts.length > 0 ? `https://www.wikidata.org/wiki/${qid}` : null,
    candidates,
  }
}

type GuideErrorKind = 'api' | 'refusal' | 'max_tokens' | 'parse'

// Un aviso por fallo de Claude; sin datos personales.
function warnGuideError(id: string, kind: GuideErrorKind, status?: number) {
  console.warn(JSON.stringify({ evt: 'guide_error', id, kind, status: status ?? null }))
}

// Devuelve la guía, o null si la generación falla (no se guarda nada).
async function generateGuide(anthropic: Anthropic, id: string, card: PlaceCard): Promise<PlaceGuide | null> {
  const name = card.name
  if (!name) return null
  const t0 = Date.now()

  const errs = { n: 0 }
  const { extracts, nearby, facts, wikidataUrl, candidates } = await sourceErrors.run(errs, () =>
    gather(name, card.lat ?? null, card.lng ?? null, card.address ?? null))
  // Sin ninguna fuente y con fallos de red: no se escribe una guía "de memoria"
  // que quedaría guardada meses; se deja para el siguiente intento.
  if (errs.n > 0 && extracts.length === 0 && nearby.length === 0) {
    console.warn(JSON.stringify({ evt: 'guide_skipped', id, srcErrors: errs.n, ms: Date.now() - t0 }))
    return null
  }
  const { system, user } = buildGuidePrompt({
    name,
    address: card.address ?? null,
    types: card.types,
    extracts: extracts.map(({ title, lang, text }) => ({ title, lang, text })),
    nearby: nearby.map(({ title, lang, text, distanceM }) => ({ title, lang, text, distanceM })),
    googleSummary: card.summary ?? null,
    facts,
    articleCandidates: candidates.map(c => c.title),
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
    if (response.stop_reason === 'refusal') { warnGuideError(id, 'refusal'); return null }
    if (response.stop_reason === 'max_tokens') { warnGuideError(id, 'max_tokens'); return null }

    let text = ''
    for (const block of response.content) {
      if (block.type === 'text') { text = block.text; break }
    }
    let output: unknown
    try {
      output = JSON.parse(text)
    } catch {
      warnGuideError(id, 'parse')
      return null
    }
    const sources: GuideSource[] = [...extracts, ...nearby].map(e => ({ title: e.title, url: e.url, kind: e.kind }))
    if (wikidataUrl) sources.push({ kind: 'wikidata', title: 'Wikidata', url: wikidataUrl })
    const idx = articleIndexOf(output, candidates.length)
    const links = idx !== null ? [candidates[idx]] : []
    const guide = toPlaceGuide(id, output, sources, MODEL, new Date().toISOString(), links)
    console.log(JSON.stringify({
      evt: 'guide', id, status: guide.status, extracts: extracts.length, nearby: nearby.length,
      facts: facts.length, candidates: candidates.length, link: guide.links.length > 0,
      geo: card.lat != null, srcErrors: errs.n, ms: Date.now() - t0,
    }))
    return guide
  } catch (e) {
    // Límite de tasa o error de la API (Anthropic.RateLimitError / APIError): se omite este id.
    warnGuideError(id, 'api', e instanceof Anthropic.APIError ? e.status : undefined)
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
  // Generar guías cuesta (Google y Claude): cuenta para el tope diario del usuario.
  const allowed = missing.length === 0 || await allowUsage(sb, 'guide', missing.length)
  if (!allowed) console.warn(JSON.stringify({ evt: 'usage_limit', kind: 'guide', n: missing.length }))
  if (missing.length > 0 && allowed) {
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
      } else if (card.lat === undefined) {
        // Ficha guardada antes de tener coordenadas: se refresca ya, aunque no haya
        // caducado. Sin ubicación no hay búsqueda por cercanía ni enlace de Japonismo.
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
