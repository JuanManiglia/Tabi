'use server'
import Anthropic from '@anthropic-ai/sdk'
import { type PlaceCategory } from '@/lib/trips/places'
import { createMemo, memoized } from '@/lib/cache/serverMemo'
import { enforceQuota } from '@/lib/subscriptions/server'
import { sanitizeDurations } from '@/lib/trips/aiDurations'

// Dedupe repeated Google Places queries (Text Search / Nearby Search are the
// most expensive SKUs) across viewers and reloads on a warm instance.
const DAY = 24 * 60 * 60 * 1000

// Server-only Maps key: prefer a dedicated, NON-public key (never shipped to the
// browser, so it can't be harvested + abused). Falls back to the public key so
// nothing breaks until GOOGLE_MAPS_SERVER_KEY is set in the environment.
const MAPS_KEY = process.env.GOOGLE_MAPS_SERVER_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY!
const placeDetailsCache = memoized(createMemo<PlaceDetails | null>(DAY))
const citySuggCache     = memoized(createMemo<CitySuggestion[]>(DAY))
const placeSuggCache    = memoized(createMemo<PlaceSuggestion[]>(6 * 60 * 60 * 1000))
const hotelSuggCache    = memoized(createMemo<HotelSuggestion[]>(DAY))
const nearbyFoodCache   = memoized(createMemo<FoodSuggestion[]>(6 * 60 * 60 * 1000))

const biasKey = (b?: { lat: number; lng: number }) =>
  b ? `${b.lat.toFixed(3)},${b.lng.toFixed(3)}` : ''

/** Key-less, CDN-cacheable photo URL via our proxy (see app/api/place-photo).
 *  Keeps the Maps API key off the client and bills Google once per photo. */
const photoProxyUrl = (name: string, w: number) =>
  `/api/place-photo?name=${encodeURIComponent(name)}&w=${w}`

export interface SuggestedPlace {
  title: string
  category: PlaceCategory
  description: string
}

const VALID_CATEGORIES: PlaceCategory[] = [
  'attraction', 'nature', 'food', 'hotel', 'transport', 'event', 'shopping',
  'nightlife', 'sport', 'wellness', 'custom',
]

export async function suggestPlaces(payload: {
  destination: string
  dayNumber: number
  tripTitle: string
  existingPlaces: string[]
  allTripPlaces?: string[]
  wishlistNames?: string[]
  lastPlace?: { name: string; lat?: number; lng?: number } | null
}): Promise<SuggestedPlace[]> {
  if (!(await enforceQuota('ai'))) return []
  const client = new Anthropic()

  const existing = payload.existingPlaces.length > 0
    ? `Already in this day's itinerary: ${payload.existingPlaces.join(', ')}.`
    : 'This day is empty.'

  const otherDaySet = new Set(payload.existingPlaces)
  const otherDayPlaces = (payload.allTripPlaces ?? []).filter(p => !otherDaySet.has(p))
  const otherDaysHint = otherDayPlaces.length > 0
    ? `Already planned on other days (do NOT repeat): ${otherDayPlaces.join(', ')}.`
    : ''

  const wishlistHint = payload.wishlistNames?.length
    ? `User's wishlist for this trip (prioritize including these if they fit the day's route): ${payload.wishlistNames.join(', ')}.`
    : ''

  const proximityHint = payload.lastPlace
    ? `The last place added is "${payload.lastPlace.name}". Start by suggesting places within walking distance of it (300–700 m), then expand to nearby (1–2 km), then to the wider area only if needed for variety.`
    : `Suggest a good opening selection spread across the most iconic areas of ${payload.destination}.`

  const prompt = `You are an expert travel planner. Suggest exactly 6 must-visit places in ${payload.destination} for day ${payload.dayNumber} of the trip "${payload.tripTitle}".

${existing}
${otherDaysHint}
${wishlistHint}
${proximityHint}

Respond ONLY with a valid JSON array — no markdown, no extra text:
[
  {
    "title": "Exact place name",
    "category": "attraction|nature|food|hotel|transport|event|shopping|nightlife|sport|wellness",
    "description": "One engaging sentence on why to visit."
  }
]

Category rules — pick the BEST fit, never leave blank:
- attraction: museums, monuments, viewpoints, galleries, experiences, historic sites
- nature: parks, beaches, lakes, mountains, gardens, forests, waterfalls
- food: restaurants, cafes, bars, tapas, street food, markets
- hotel: hotels, hostels, apartments, accommodation
- transport: airports, train stations, bus terminals, ferry ports, transfers
- event: concerts, shows, festivals, sports events, tours
- shopping: shops, malls, markets, outlets, souvenirs
- nightlife: bars de noche, cocktail bars, clubs, discotecas, live music venues
- sport: senderismo, surf, esquí, buceo, ciclismo, kayak, escalada, actividades de aventura, fitness
- wellness: spa, masajes, termas, baños termales, hammam, centros de bienestar, yoga

Other rules:
- Mix categories (no more than 2 of the same type)
- Use real, well-known places in ${payload.destination}
- Never duplicate places already in the itinerary
- Prioritize walkable proximity to the last place, then quality and authenticity`

  const message = await client.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 1024,
    messages: [{ role: 'user', content: prompt }],
  })

  const text = message.content[0].type === 'text' ? message.content[0].text : '[]'
  const match = text.match(/\[[\s\S]*\]/)
  if (!match) return []

  const raw: unknown[] = JSON.parse(match[0])
  return (raw as SuggestedPlace[]).filter(
    s =>
      typeof s.title === 'string' &&
      typeof s.description === 'string' &&
      VALID_CATEGORIES.includes(s.category) &&
      s.category !== 'custom',
  )
}

// ─── AI-generated pre-trip prep (booking timeline + tips, per destination) ─────

export interface PrepTimelineItem { emoji: string; label: string; detail: string; daysBefore: number }
export interface PrepTip { emoji: string; title: string; body: string }
export interface PrepGuide { timeline: PrepTimelineItem[]; tips: PrepTip[] }

const prepGuideCache = memoized(createMemo<PrepGuide | null>(DAY))

export async function generatePrepGuide(input: {
  destination: string
  startDate?: string | null
  endDate?: string | null
  /** Skip the shared cache to get a fresh take (manual "regenerate"). */
  fresh?: boolean
}): Promise<PrepGuide | null> {
  const key = input.destination.trim().toLowerCase()
  if (!key) return null
  if (input.fresh) return generatePrepGuideUncached(input)
  return prepGuideCache(key, () => generatePrepGuideUncached(input))
}

async function generatePrepGuideUncached(input: {
  destination: string
  startDate?: string | null
  endDate?: string | null
}): Promise<PrepGuide | null> {
  if (!(await enforceQuota('ai'))) return null
  const dates = input.startDate && input.endDate ? ` (fechas: ${input.startDate} a ${input.endDate})` : ''
  const client = new Anthropic()
  const msg = await client.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 1200,
    temperature: 1,
    messages: [{
      role: 'user',
      content: `Eres un experto en planificación de viajes. Para un viaje a "${input.destination}"${dates}, devuelve SOLO un JSON válido (sin markdown, sin texto extra):
{"timeline":[{"emoji":"✈️","label":"Vuelos","detail":"Mejor precio y asientos","daysBefore":120}],"tips":[{"emoji":"🚄","title":"Pase de tren","body":"Cómpralo antes de llegar"}]}

Reglas:
- "timeline": 7-12 cosas que conviene RESERVAR/COMPRAR con antelación, ESPECÍFICAS de ${input.destination} (atracciones top que se agotan, restaurantes famosos, trenes, experiencias señaladas). "daysBefore" = días antes del viaje recomendados. Ordena de mayor a menor daysBefore.
- "tips": 5-7 consejos ÚTILES y ESPECÍFICOS del destino (transporte, eSIM/conectividad, dinero/propinas, etiqueta, clima, seguridad). Nada genérico.
- Español, conciso. "detail" y "body" máximo ~12 palabras. Un emoji adecuado por ítem.`,
    }],
  })
  const text  = msg.content[0].type === 'text' ? msg.content[0].text : ''
  const match = text.match(/\{[\s\S]*\}/)
  if (!match) return null
  try {
    const raw = JSON.parse(match[0]) as PrepGuide
    const timeline = (raw.timeline ?? [])
      .filter(t => t && typeof t.label === 'string' && typeof t.detail === 'string')
      .map(t => ({ emoji: String(t.emoji ?? '📌'), label: String(t.label), detail: String(t.detail), daysBefore: Number(t.daysBefore) || 30 }))
    const tips = (raw.tips ?? [])
      .filter(t => t && typeof t.title === 'string' && typeof t.body === 'string')
      .map(t => ({ emoji: String(t.emoji ?? '💡'), title: String(t.title), body: String(t.body) }))
    if (!timeline.length && !tips.length) return null
    return { timeline, tips }
  } catch {
    return null
  }
}

export async function scanReceipt(
  imageBase64: string,
  mediaType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif' = 'image/jpeg',
): Promise<{ amount: number | null; currency: string | null }> {
  if (!(await enforceQuota('ai'))) return { amount: null, currency: null }
  const client = new Anthropic()
  const msg = await client.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 128,
    messages: [{
      role: 'user',
      content: [
        { type: 'image', source: { type: 'base64', media_type: mediaType, data: imageBase64 } },
        { type: 'text', text: 'Extract the final TOTAL amount from this receipt or invoice. Reply ONLY with JSON (no other text): {"amount":25.50,"currency":"EUR"} — or {"amount":null,"currency":null} if not found.' },
      ],
    }],
  })
  const text  = msg.content[0].type === 'text' ? msg.content[0].text : '{}'
  const match = text.match(/\{[\s\S]*?\}/)
  if (!match) return { amount: null, currency: null }
  try { return JSON.parse(match[0]) as { amount: number | null; currency: string | null } }
  catch { return { amount: null, currency: null } }
}

// ─── Influencer script generator ─────────────────────────────────────────────

export interface DiaryEntryInput {
  dayNumber: number | null
  dayDate: string | null
  placeTitle: string | null
  content: string
}

export async function generateInfluencerScript(payload: {
  tripTitle: string
  destination: string
  entries: DiaryEntryInput[]
}): Promise<string> {
  if (!(await enforceQuota('ai'))) return ''
  const client = new Anthropic()

  const entriesText = payload.entries
    .filter(e => e.content.trim())
    .map(e => {
      const ctx = [
        e.dayNumber != null ? `Día ${e.dayNumber}` : null,
        e.dayDate ? new Date(e.dayDate + 'T00:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }) : null,
        e.placeTitle ? `📍 ${e.placeTitle}` : null,
      ].filter(Boolean).join(' · ')
      return `${ctx ? `[${ctx}]\n` : ''}${e.content}`
    })
    .join('\n\n---\n\n')

  const msg = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 2048,
    messages: [{
      role: 'user',
      content: `Eres un experto en creación de contenido para viajeros influencers en Instagram y YouTube.
A partir de las notas de viaje a continuación, crea un guion completo y atractivo en español para un vídeo o reel sobre el viaje "${payload.tripTitle}" por ${payload.destination}.

NOTAS DEL VIAJE:
${entriesText}

FORMATO DEL GUION (usa exactamente estas secciones):

## 🎬 HOOK (primeros 5 segundos)
[Frase de impacto que enganche al espectador — algo visual, emocional o sorprendente]

## 🗺️ INTRO
[Presentación del viaje: destino, duración, por qué merece la pena]

## 📅 HIGHLIGHTS POR DÍA
[Narra los mejores momentos de cada día de forma cinematográfica, en primera persona, con detalle sensorial. Incluye el nombre de los lugares.]

## ✨ MOMENTO ESTRELLA
[El momento más especial o inesperado del viaje — el que hay que destacar]

## 💬 CIERRE + CTA
[Frase emotiva de cierre + llamada a la acción (suscríbete, comenta, guarda el vídeo)]

## #️⃣ HASHTAGS
[15-20 hashtags relevantes en español e inglés]

Escribe en un tono cercano, apasionado y auténtico. Que parezca que lo cuenta alguien que realmente vivió el viaje.`,
    }],
  })

  return msg.content[0].type === 'text' ? msg.content[0].text : ''
}

// ─── Accommodation email parser ───────────────────────────────────────────────

export interface ParsedAccommodation {
  name: string | null
  address: string | null
  check_in_date: string | null   // YYYY-MM-DD
  check_out_date: string | null  // YYYY-MM-DD
  check_in_time: string | null   // HH:MM
  check_out_time: string | null  // HH:MM
  confirmation_no: string | null
  cost: number | null
  /** Ronda S4 — moneda ISO del coste detectada en el email ("JPY"); null si no hay coste o no se ve. */
  currency: string | null
}

const EMPTY_ACCOMMODATION: ParsedAccommodation = {
  name: null, address: null, check_in_date: null, check_out_date: null,
  check_in_time: null, check_out_time: null, confirmation_no: null, cost: null, currency: null,
}

export async function parseAccommodationEmail(emailText: string): Promise<ParsedAccommodation> {
  if (!(await enforceQuota('ai'))) return EMPTY_ACCOMMODATION
  const client = new Anthropic()
  const today  = new Date().toISOString().split('T')[0]
  const msg = await client.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 512,
    messages: [{
      role: 'user',
      content: `Extract hotel/accommodation booking details from this email. Today is ${today}. Reply ONLY with JSON (no other text):
{"name":"Hotel Name","address":"Full address or null","check_in_date":"YYYY-MM-DD or null","check_out_date":"YYYY-MM-DD or null","check_in_time":"HH:MM or null","check_out_time":"HH:MM or null","confirmation_no":"CODE or null","cost":123.45,"currency":"EUR or null"}
Rules: cost is the total price as a number without symbol; currency is its ISO 4217 code detected from the text (¥ -> JPY, € -> EUR, $ -> USD, £ -> GBP), null if there is no cost.

Email:
${emailText.slice(0, 4000)}`,
    }],
  })
  const text  = msg.content[0].type === 'text' ? msg.content[0].text : '{}'
  const match = text.match(/\{[\s\S]*\}/)
  if (!match) return EMPTY_ACCOMMODATION
  try { return { ...EMPTY_ACCOMMODATION, ...JSON.parse(match[0]) } }
  catch { return EMPTY_ACCOMMODATION }
}

// ─── Flight email parser ──────────────────────────────────────────────────────

export interface ParsedFlight {
  airline: string | null
  flightNumber: string | null
  departureAirport: string | null
  departureCity: string | null
  departureDate: string | null
  departureTime: string | null
  arrivalAirport: string | null
  arrivalCity: string | null
  arrivalDate: string | null
  arrivalTime: string | null
  confirmationNo: string | null
  cost: number | null
  /** Ronda R (R8) + Ronda S2 — mismo TransportType que usa FlightsSection
   *  ('ferry' propio desde la Ronda S2, antes se clasificaba como 'bus');
   *  null si el modelo no pudo determinarlo (el llamador cae a 'flight' como
   *  antes). */
  transportType: 'flight' | 'train' | 'bus' | 'shinkansen' | 'ferry' | null
  /** Ronda S4 — moneda ISO del coste detectada en el email ("JPY"); null si no hay coste o no se ve. */
  currency: string | null
}

const EMPTY_FLIGHT: ParsedFlight = {
  airline: null, flightNumber: null,
  departureAirport: null, departureCity: null, departureDate: null, departureTime: null,
  arrivalAirport: null, arrivalCity: null, arrivalDate: null, arrivalTime: null,
  confirmationNo: null, cost: null, transportType: null, currency: null,
}

export async function parseFlightEmail(emailText: string): Promise<ParsedFlight[]> {
  if (!(await enforceQuota('ai'))) return [{ ...EMPTY_FLIGHT }]
  const client = new Anthropic()
  const today  = new Date().toISOString().split('T')[0]
  const msg = await client.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 1024,
    messages: [{
      role: 'user',
      content: `Extract all transport segments from this booking confirmation email (flight, train, bus, or ferry — not just flights). Today is ${today}.
Return each segment (outbound, return, connecting, etc.) as a separate object.
Reply ONLY with a JSON array — no markdown, no other text:
[{"airline":"Iberia","flightNumber":"IB6251","departureAirport":"MAD","departureCity":"Madrid","departureDate":"YYYY-MM-DD","departureTime":"HH:MM","arrivalAirport":"NRT","arrivalCity":"Tokyo","arrivalDate":"YYYY-MM-DD","arrivalTime":"HH:MM","confirmationNo":"ABC123","cost":450.00,"currency":"EUR","transportType":"flight"}]
Rules:
- Use null for any field not found in the email
- cost: total booking price on first segment only, null on subsequent segments
- currency: ISO 4217 code of the cost detected from the text (¥ -> JPY, € -> EUR, $ -> USD, £ -> GBP), null if there is no cost
- Times in 24h format HH:MM
- Dates as YYYY-MM-DD
- "airline" doubles as the operator/carrier name for non-flight segments (e.g. "JR East", "Renfe", "Eurolines")
- "departureAirport"/"arrivalAirport" double as station/terminal names for non-flight segments (e.g. "Tokyo Station", "Shinjuku Bus Terminal") — they are NOT limited to 3-letter airport codes
- transportType: classify each segment as exactly one of "flight", "train", "bus", "shinkansen", "ferry":
  - "shinkansen": bullet/high-speed train — signals like "Shinkansen", "Nozomi", "Hikari", "Kodama", "bullet train", "TGV", "AVE", "ICE" high-speed
  - "train": any other rail — a train number, "JR", "Renfe", "Amtrak", station names, "platform"/"andén"/"track"
  - "ferry": ferry, boat, ship — signals like "ferry", "ferry port", "ferry terminal", "boat", "ship", ship/line operator names
  - "bus": bus or coach
  - "flight": airline + flight number + airport codes (IATA/ICAO), "boarding pass", "gate"
  - If genuinely ambiguous or absent, use "flight" (existing default)

Email:
${emailText.slice(0, 4000)}`,
    }],
  })
  const text  = msg.content[0].type === 'text' ? msg.content[0].text : '[]'
  const match = text.match(/\[[\s\S]*\]/)
  if (!match) return [{ ...EMPTY_FLIGHT }]
  try {
    const raw = JSON.parse(match[0])
    if (!Array.isArray(raw) || raw.length === 0) return [{ ...EMPTY_FLIGHT }]
    return raw.map(f => ({ ...EMPTY_FLIGHT, ...f }))
  } catch {
    return [{ ...EMPTY_FLIGHT }]
  }
}

// ─── Booking email parser (Ronda S4) ──────────────────────────────────────────
// Un email de reservas (tour, entrada, restaurante, coche, pase…) puede traer
// VARIAS reservas; el modelo las separa y clasifica cada una en un `kind`.

export interface ParsedBooking {
  kind: 'car' | 'tour' | 'ticket' | 'restaurant' | 'other'
  title: string
  bookingDate: string | null   // YYYY-MM-DD
  bookingTime: string | null   // HH:MM
  /** Solo coche de alquiler: fecha de devolución. */
  endDate: string | null       // YYYY-MM-DD
  location: string | null
  confirmationNo: string | null
  cost: number | null
  /** ISO 4217 detectada del texto ("JPY", "EUR"…). */
  currency: string | null
  people: number | null
  notes: string | null
  /** Si el email es claramente un vuelo/tren/bus/ferry o un hotel, a qué
   *  sección pertenece en realidad (la fila se devuelve igual como 'other'). */
  suggestedSection: 'flights' | 'stays' | null
}

const BOOKING_KINDS = ['car', 'tour', 'ticket', 'restaurant', 'other'] as const

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)
const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? parseFloat(v) : NaN
  return Number.isFinite(n) ? n : null
}

function sanitizeBooking(raw: Record<string, unknown>): ParsedBooking | null {
  const title = str(raw.title)
  if (!title) return null
  const kind = BOOKING_KINDS.includes(raw.kind as (typeof BOOKING_KINDS)[number]) ? (raw.kind as ParsedBooking['kind']) : 'other'
  const section = raw.suggestedSection === 'flights' || raw.suggestedSection === 'stays' ? raw.suggestedSection : null
  const people = num(raw.people)
  return {
    kind,
    title,
    bookingDate: str(raw.bookingDate),
    bookingTime: str(raw.bookingTime),
    endDate: str(raw.endDate),
    location: str(raw.location),
    confirmationNo: str(raw.confirmationNo),
    cost: num(raw.cost),
    currency: str(raw.currency)?.toUpperCase() ?? null,
    people: people != null && people > 0 ? Math.round(people) : null,
    notes: str(raw.notes),
    suggestedSection: section,
  }
}

export async function parseBookingEmail(emailText: string): Promise<ParsedBooking[]> {
  if (!(await enforceQuota('ai'))) return []
  const client = new Anthropic()
  const today  = new Date().toISOString().split('T')[0]
  const msg = await client.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 1024,
    messages: [{
      role: 'user',
      content: `Extract every booking from this confirmation email (tour, ticket, restaurant, rental car, pass, etc.). Today is ${today}.
An email can contain SEVERAL bookings (e.g. a museum ticket and an observation deck): return one object per booking.
Reply ONLY with a JSON array — no markdown, no other text:
[{"kind":"ticket","title":"teamLab Planets","bookingDate":"YYYY-MM-DD","bookingTime":"HH:MM","endDate":null,"location":"Toyosu, Tokyo","confirmationNo":"ABC123","cost":7600,"currency":"JPY","people":2,"notes":"QR code in the email","suggestedSection":null}]
Rules:
- Never invent data: use null for any field not in the email
- kind is exactly one of:
  - "ticket": admission ticket or pass for a date/time slot (museum, teamLab, USJ, Ghibli, temple, Skytree)
  - "tour": guided visit, excursion or experience (tea ceremony, cooking class, day trip)
  - "restaurant": table, omakase, kaiseki
  - "car": rental car (set endDate to the return date)
  - "other": luggage storage, pocket wifi/eSIM, transport passes (Hakone Free Pass, JR Pass), luggage delivery, anything else
- endDate: only for kind "car" (return date), otherwise null
- Dates as YYYY-MM-DD, times 24h HH:MM
- cost: numeric total for that booking, no currency symbol or thousands separators; currency: ISO code detected from the text (¥ or "yen" -> JPY, € -> EUR, $ -> USD, £ -> GBP)
- people: number of people/tickets if mentioned, else null
- location: short place, address or meeting point
- notes: ONE short useful line written in Spanish (arrival time, QR in the email, what to bring) or null
- suggestedSection: "flights" if it is clearly a flight/train/bus/ferry ticket, "stays" if it is clearly a hotel/ryokan/apartment, otherwise null. In those cases still return the row with kind "other" so the user can decide.

Email:
${emailText.slice(0, 4000)}`,
    }],
  })
  const text  = msg.content[0].type === 'text' ? msg.content[0].text : '[]'
  const match = text.match(/\[[\s\S]*\]/)
  if (!match) return []
  try {
    const raw = JSON.parse(match[0])
    if (!Array.isArray(raw)) return []
    return raw
      .map(r => (r && typeof r === 'object' ? sanitizeBooking(r as Record<string, unknown>) : null))
      .filter((b): b is ParsedBooking => b !== null)
  } catch {
    return []
  }
}

// ─── Porqués del sugeridor de saltos (Ronda R, R5) ─────────────────────────────
// SkipSuggestionsBanner (daySuggestor.ts) ya calcula una `reason` DETERMINISTA
// por parada ("cierra a las 17:00 · llegarías a las 15:40") — esto la
// REDACTA con Haiku a una frase más natural, EN BATCH (una sola llamada por
// día, no una por sugerencia). Cache en memoria por SESIÓN de servidor (no
// DB, a diferencia de place_dwell/place_hours): a diferencia de un resumen de
// reseñas o una estancia típica, el "porqué" depende del cronograma exacto
// de ESE día (llegadas/cierres cambian con cada edición), así que no tiene
// sentido persistirlo — se recalcula, pero al menos no dos veces en la misma
// sesión si el usuario abre/cierra el banner.
const skipExplainCache = createMemo<Record<string, string>>(2 * 60 * 60 * 1000) // 2h

export interface SkipExplainRow {
  placeId: string
  title: string
  /** La razón determinista ya calculada (flattenRows en SkipSuggestionsBanner) — Haiku la redacta, no inventa datos nuevos. */
  reason: string
}

/**
 * Devuelve placeId → frase "porqué" redactada, para las filas dadas. Vacío
 * (no `null`, para que el llamador pueda hacer `?? {}` sin más) si no hay
 * cuota o el modelo falla — la UI cae al `reason` determinista de siempre,
 * sin mostrar error alguno.
 */
export async function explainSkipSuggestions(dayId: string, rows: SkipExplainRow[]): Promise<Record<string, string>> {
  if (rows.length === 0) return {}
  const cacheKey = `${dayId}:${rows.map(r => `${r.placeId}=${r.reason}`).join('|')}`
  const cached = skipExplainCache.get(cacheKey)
  if (cached !== undefined) return cached

  if (!(await enforceQuota('ai'))) return {}

  try {
    const client = new Anthropic()
    const list = rows.map(r => `- id:"${r.placeId}" lugar:"${r.title}" razón:"${r.reason}"`).join('\n')
    const msg = await client.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 600,
      messages: [{
        role: 'user',
        content: `Eres un asistente de viajes. Para cada parada de la lista, redacta en español UNA frase corta y natural (máximo 18 palabras) que explique por qué no cabe en el plan de hoy, a partir ÚNICAMENTE del dato "razón" ya calculado — no inventes horas, duraciones ni datos que no estén ahí.

${list}

Responde SOLO con un JSON válido (sin markdown, sin texto extra): un objeto que mapea cada id a su frase, por ejemplo:
{"id-de-ejemplo": "No cabe hoy: cierra a las 17:00 y llegarías a las 15:40, muy justo de tiempo."}

Incluye TODOS los ids de la lista.`,
      }],
    })
    const text  = msg.content[0]?.type === 'text' ? msg.content[0].text : '{}'
    const match = text.match(/\{[\s\S]*\}/)
    if (!match) return {}
    const raw = JSON.parse(match[0]) as Record<string, unknown>
    const result: Record<string, string> = {}
    for (const r of rows) {
      const v = raw[r.placeId]
      if (typeof v === 'string' && v.trim()) result[r.placeId] = v.trim()
    }
    skipExplainCache.set(cacheKey, result)
    return result
  } catch {
    return {}
  }
}

// ─── AI itinerary plan (new-trip assistant) ───────────────────────────────────

export type ItineraryPace = 'relax' | 'equilibrado' | 'intenso'
export interface ItineraryPlanPlace { title: string; category: PlaceCategory; note: string | null }
export interface ItineraryPlanDay { day: number; title: string; places: ItineraryPlanPlace[] }

export async function generateItineraryPlan(input: {
  destination: string
  days: number
  pace: ItineraryPace
  interests: string[]
  withKids: boolean
}): Promise<ItineraryPlanDay[] | null> {
  if (!(await enforceQuota('ai'))) return null

  const perDay = input.pace === 'relax' ? '2-3' : input.pace === 'intenso' ? '4-5' : '3-4'
  const interestsTxt = input.interests.length ? input.interests.join(', ') : 'variado, lo más icónico'
  const kids = input.withKids ? ' El viaje es CON NIÑOS: prioriza lugares family-friendly y evita planes inadecuados.' : ''

  const client = new Anthropic()
  const msg = await client.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 3500,
    messages: [{
      role: 'user',
      content: `Eres un planificador de viajes experto. Crea un itinerario realista para ${input.days} días en ${input.destination}.
Ritmo: ${input.pace} → ${perDay} lugares por día. Intereses del viajero: ${interestsTxt}.${kids}

Devuelve SOLO un JSON válido (sin markdown, sin texto extra):
[{"day":1,"title":"Llegada y centro","places":[{"title":"Nombre EXACTO del lugar","category":"attraction","note":"Por qué ir / consejo breve"}]}]

Reglas:
- Lugares REALES y reconocibles de ${input.destination}, con su nombre EXACTO (se buscarán en el mapa).
- "category": exactamente una de: attraction, nature, food, hotel, transport, event, shopping, nightlife, sport, wellness.
- Agrupa por zonas geográficas cercanas cada día para minimizar desplazamientos. Nunca repitas un lugar.
- Incluye una comida (food) por día donde tenga sentido. Exactamente ${perDay} lugares por día.
- "note": máximo ~12 palabras, en español. Un objeto por día, "day" de 1 a ${input.days}.`,
    }],
  })

  const text  = msg.content[0].type === 'text' ? msg.content[0].text : ''
  const match = text.match(/\[[\s\S]*\]/)
  if (!match) return null
  try {
    const raw = JSON.parse(match[0]) as ItineraryPlanDay[]
    if (!Array.isArray(raw)) return null
    const out = raw
      .filter(d => d && typeof d.day === 'number' && Array.isArray(d.places))
      .map(d => ({
        day:   d.day,
        title: typeof d.title === 'string' ? d.title : '',
        places: (d.places ?? [])
          .filter(p => p && typeof p.title === 'string')
          .map(p => ({
            title:    String(p.title),
            category: (VALID_CATEGORIES.includes(p.category) ? p.category : 'custom') as PlaceCategory,
            note:     typeof p.note === 'string' ? p.note : null,
          })),
      }))
      .filter(d => d.places.length > 0)
    return out.length ? out : null
  } catch {
    return null
  }
}

// ─── Duration estimates ("Ajustar duraciones con IA") ─────────────────────────

export interface DurationCandidate {
  id: string
  title: string
  category: PlaceCategory
  address: string | null
}

/**
 * Estima `duration_min` (minutos de visita típica) para paradas sin duración
 * puesta a mano. Devuelve un mapa id → minutos ya saneado (clamp 10–240,
 * solo ids pedidos) — el llamador decide qué escribir. Vacío si no hay
 * cuota o el modelo no devuelve nada usable.
 */
export async function generateDurationEstimates(candidates: DurationCandidate[]): Promise<Record<string, number>> {
  if (!candidates.length) return {}
  if (!(await enforceQuota('ai'))) return {}

  const client = new Anthropic()
  const list = candidates
    .map(p => `- id:"${p.id}" title:"${p.title}" category:${p.category} address:"${p.address ?? 'sin dirección'}"`)
    .join('\n')

  const msg = await client.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 1024,
    messages: [{
      role: 'user',
      content: `Eres un experto en planificación de viajes. Para cada parada de la lista, estima cuántos minutos dura una visita típica (tiempo dentro del lugar, sin contar el trayecto para llegar).

${list}

Responde SOLO con un JSON válido (sin markdown, sin texto extra): un objeto que mapea cada id a los minutos estimados, por ejemplo:
{"id-de-ejemplo": 90}

Reglas:
- Minutos: número entero entre 10 y 240.
- Ajusta según la categoría y el nombre/dirección (un museo grande dura más que un mirador rápido; un restaurante dura menos que un parque temático).
- Incluye TODOS los ids de la lista, ninguno debe faltar.`,
    }],
  })

  const text  = msg.content[0].type === 'text' ? msg.content[0].text : '{}'
  const match = text.match(/\{[\s\S]*\}/)
  if (!match) return {}
  try {
    const raw = JSON.parse(match[0]) as Record<string, unknown>
    return sanitizeDurations(raw, new Set(candidates.map(c => c.id)))
  } catch {
    return {}
  }
}

// ─── Place detail lookup via Google Places API (New) ──────────────────────────

export interface PlaceDetails {
  googlePlaceId: string
  name: string
  address: string
  lat: number
  lng: number
  photoUrl: string | null
  rating: number | null
  ratingCount: number | null
  description: string | null
  isOpenNow: boolean | null
  todayHours: string | null
}

export async function searchPlaceDetails(
  title: string,
  destination: string,
  bias?: { lat: number; lng: number },
): Promise<PlaceDetails | null> {
  return placeDetailsCache(
    `${title}|${destination}|${biasKey(bias)}`,
    () => searchPlaceDetailsUncached(title, destination, bias),
  )
}

async function searchPlaceDetailsUncached(
  title: string,
  destination: string,
  bias?: { lat: number; lng: number },
): Promise<PlaceDetails | null> {
  if (!(await enforceQuota('maps'))) return null
  const apiKey = MAPS_KEY

  const body: Record<string, unknown> = { textQuery: `${title} ${destination}`, maxResultCount: 1, languageCode: 'es' }
  if (bias) {
    body.locationBias = { circle: { center: { latitude: bias.lat, longitude: bias.lng }, radius: 5000 } }
  }

  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask': [
        'places.id',
        'places.displayName',
        'places.formattedAddress',
        'places.location',
        'places.rating',
        'places.userRatingCount',
        'places.photos',
        'places.editorialSummary',
        'places.regularOpeningHours',
      ].join(','),
    },
    body: JSON.stringify(body),
  })

  if (!res.ok) return null
  const data = await res.json()
  if (!data.places?.length) return null

  const p = data.places[0]
  const photoName = p.photos?.[0]?.name ?? null
  const photoUrl = photoName ? photoProxyUrl(photoName, 800) : null

  // weekdayDescriptions is Mon–Sun (index 0=Mon). JS getDay() 0=Sun → convert with (day+6)%7
  const weekdays: string[] = p.regularOpeningHours?.weekdayDescriptions ?? []
  const todayIdx = (new Date().getDay() + 6) % 7
  const todayHours = weekdays[todayIdx]?.replace(/^[^:]+:\s*/, '') ?? null

  return {
    googlePlaceId: p.id,
    name:          p.displayName?.text ?? title,
    address:       p.formattedAddress ?? '',
    lat:           p.location?.latitude  ?? 0,
    lng:           p.location?.longitude ?? 0,
    photoUrl,
    rating:        p.rating ?? null,
    ratingCount:   p.userRatingCount ?? null,
    description:   p.editorialSummary?.text ?? null,
    isOpenNow:     p.regularOpeningHours?.openNow ?? null,
    todayHours,
  }
}

// ─── City / airport search ────────────────────────────────────────────────────

export interface CitySuggestion {
  city: string
  country: string
  description: string
}

export async function searchCitySuggestions(query: string): Promise<CitySuggestion[]> {
  if (!query.trim()) return []
  return citySuggCache(query.trim().toLowerCase(), () => searchCitySuggestionsUncached(query))
}

async function searchCitySuggestionsUncached(query: string): Promise<CitySuggestion[]> {
  if (!(await enforceQuota('maps'))) return []
  const apiKey = MAPS_KEY
  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type':    'application/json',
      'X-Goog-Api-Key':  apiKey,
      'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.addressComponents',
    },
    body: JSON.stringify({ textQuery: query, maxResultCount: 5, includedType: 'locality', languageCode: 'es' }),
  })
  if (!res.ok) return []
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = await res.json() as { places?: any[] }
  return (data.places ?? []).map((p: any) => {
    const comps: any[] = p.addressComponents ?? []
    const country = comps.find((c: any) => c.types?.includes('country'))?.longText ?? ''
    const city    = p.displayName?.text ?? query
    return { city, country, description: p.formattedAddress ?? city }
  })
}

// ─── Hotel search suggestions ─────────────────────────────────────────────────

export interface HotelSuggestion {
  placeId: string
  name: string
  address: string
  lat: number
  lng: number
}

// ─── Generic place search (used by the "Añadir actividad" autocomplete) ──────

export interface PlaceSuggestion {
  placeId:  string
  name:     string
  address:  string
  lat:      number
  lng:      number
  photoUrl: string | null
}

/**
 * Quick autocomplete for the inline "add place" input. Biases by destination
 * text and optional lat/lng so a query like "shibuya" inside a Japan trip
 * surfaces the Shibuya in Tokyo first. Returns up to 5 hits with photo so the
 * user can disambiguate visually before tapping.
 */
export async function searchPlaceSuggestions(
  query: string,
  destination?: string,
  bias?: { lat: number; lng: number },
): Promise<PlaceSuggestion[]> {
  const trimmed = query.trim()
  if (trimmed.length < 2) return []
  return placeSuggCache(
    `${trimmed.toLowerCase()}|${destination ?? ''}|${biasKey(bias)}`,
    () => searchPlaceSuggestionsUncached(query, destination, bias),
  )
}

async function searchPlaceSuggestionsUncached(
  query: string,
  destination?: string,
  bias?: { lat: number; lng: number },
): Promise<PlaceSuggestion[]> {
  if (!(await enforceQuota('maps'))) return []
  const trimmed = query.trim()
  const apiKey = MAPS_KEY

  const body: Record<string, unknown> = {
    textQuery: destination ? `${trimmed} ${destination}` : trimmed,
    maxResultCount: 5,
    languageCode: 'es',
  }
  if (bias) {
    body.locationBias = { circle: { center: { latitude: bias.lat, longitude: bias.lng }, radius: 10_000 } }
  }

  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type':    'application/json',
      'X-Goog-Api-Key':  apiKey,
      'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.location,places.photos',
    },
    body: JSON.stringify(body),
  })
  if (!res.ok) return []
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = await res.json() as { places?: any[] }
  return (data.places ?? []).map((p: any) => {
    const photoName = p.photos?.[0]?.name ?? null
    return {
      placeId:  p.id,
      name:     p.displayName?.text ?? trimmed,
      address:  p.formattedAddress ?? '',
      lat:      p.location?.latitude  ?? 0,
      lng:      p.location?.longitude ?? 0,
      photoUrl: photoName ? photoProxyUrl(photoName, 320) : null,
    }
  })
}

export async function searchHotelSuggestions(query: string): Promise<HotelSuggestion[]> {
  if (!query.trim()) return []
  return hotelSuggCache(query.trim().toLowerCase(), () => searchHotelSuggestionsUncached(query))
}

async function searchHotelSuggestionsUncached(query: string): Promise<HotelSuggestion[]> {
  if (!(await enforceQuota('maps'))) return []
  const apiKey = MAPS_KEY
  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type':    'application/json',
      'X-Goog-Api-Key':  apiKey,
      'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.location',
    },
    body: JSON.stringify({ textQuery: query, maxResultCount: 5, includedType: 'lodging', languageCode: 'es' }),
  })
  if (!res.ok) return []
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = await res.json() as { places?: any[] }
  return (data.places ?? []).map((p: any) => ({
    placeId: p.id,
    name:    p.displayName?.text ?? query,
    address: p.formattedAddress ?? '',
    lat:     p.location?.latitude  ?? 0,
    lng:     p.location?.longitude ?? 0,
  }))
}

// ─── Nearby food recommendations (Google Places New · searchNearby) ────────────

export interface FoodSuggestion {
  placeId: string
  name: string
  address: string
  lat: number
  lng: number
  rating: number | null
  ratingCount: number | null
  cuisine: string | null
  priceLevel: string | null   // "$", "$$", "$$$", "$$$$"
  photoUrl: string | null
}

const PRICE_MAP: Record<string, string> = {
  PRICE_LEVEL_INEXPENSIVE: '$',
  PRICE_LEVEL_MODERATE: '$$',
  PRICE_LEVEL_EXPENSIVE: '$$$',
  PRICE_LEVEL_VERY_EXPENSIVE: '$$$$',
}

export async function searchNearbyFood(
  lat: number,
  lng: number,
  radius = 1200,
): Promise<FoodSuggestion[]> {
  // Bucket to ~110m so nearby anchors share a cache entry.
  const key = `${lat.toFixed(3)},${lng.toFixed(3)}|${radius}`
  return nearbyFoodCache(key, () => searchNearbyFoodUncached(lat, lng, radius))
}

async function searchNearbyFoodUncached(
  lat: number,
  lng: number,
  radius = 1200,
): Promise<FoodSuggestion[]> {
  if (!(await enforceQuota('maps'))) return []
  const apiKey = MAPS_KEY
  const res = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
    method: 'POST',
    headers: {
      'Content-Type':    'application/json',
      'X-Goog-Api-Key':  apiKey,
      'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.userRatingCount,places.photos,places.priceLevel,places.primaryTypeDisplayName',
    },
    body: JSON.stringify({
      includedTypes: ['restaurant'],
      maxResultCount: 18,
      rankPreference: 'POPULARITY',
      locationRestriction: { circle: { center: { latitude: lat, longitude: lng }, radius } },
      languageCode: 'es',
    }),
  })
  if (!res.ok) return []
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = await res.json() as { places?: any[] }
  return (data.places ?? [])
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .map((p: any): FoodSuggestion => {
      const photoName = p.photos?.[0]?.name ?? null
      return {
        placeId:     p.id,
        name:        p.displayName?.text ?? 'Restaurante',
        address:     p.formattedAddress ?? '',
        lat:         p.location?.latitude  ?? 0,
        lng:         p.location?.longitude ?? 0,
        rating:      p.rating ?? null,
        ratingCount: p.userRatingCount ?? null,
        cuisine:     p.primaryTypeDisplayName?.text ?? null,
        priceLevel:  p.priceLevel ? (PRICE_MAP[p.priceLevel] ?? null) : null,
        photoUrl:    photoName ? photoProxyUrl(photoName, 400) : null,
      }
    })
    .sort((a: FoodSuggestion, b: FoodSuggestion) => (b.rating ?? 0) - (a.rating ?? 0))
}
