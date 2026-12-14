// Ficha de lugar (fotos, valoración, horario, resumen) a partir de Google Places (New).
// Módulo PURO: sin next/*, sin supabase, sin DOM. Lo importan la web y la app nativa.

export type CardPeriod = {
  open: { day: number; hour: number; minute: number }
  close: { day: number; hour: number; minute: number } | null
}

export type PlaceCard = {
  placeId: string
  name: string | null
  photos: string[]          // nombres de recurso de Google "places/X/photos/Y", máx. 8
  rating: number | null
  ratingCount: number | null
  summary: string | null    // editorialSummary.text
  weekdayText: string[]     // regularOpeningHours.weekdayDescriptions; [] si no publica
  periods: CardPeriod[]     // regularOpeningHours.periods; day 0 = domingo
  website: string | null
  phone: string | null      // internationalPhoneNumber
  mapsUrl: string | null    // googleMapsUri
  priceLevel: string | null
  types: string[]
  fetchedAt: string         // ISO
  // Añadidos después: las fichas ya guardadas no los tienen (tolerar undefined).
  lat?: number | null       // location.latitude
  lng?: number | null       // location.longitude
  address?: string | null   // formattedAddress
}

export const CARD_FIELD_MASK = [
  'displayName',
  'photos',
  'rating',
  'userRatingCount',
  'editorialSummary',
  'regularOpeningHours',
  'websiteUri',
  'internationalPhoneNumber',
  'googleMapsUri',
  'priceLevel',
  'types',
  'location',
  'formattedAddress',
].join(',')

export const CARD_TTL_DAYS = 30
const MAX_PHOTOS = 8
const WEEK_MIN = 7 * 1440

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

function point(v: unknown): { day: number; hour: number; minute: number } | null {
  if (!isObj(v)) return null
  const day = num(v.day)
  if (day === null || day < 0 || day > 6) return null
  return { day, hour: num(v.hour) ?? 0, minute: num(v.minute) ?? 0 }
}

export function toPlaceCard(placeId: string, google: unknown, nowIso: string): PlaceCard {
  const g = isObj(google) ? google : {}
  const roh = isObj(g.regularOpeningHours) ? g.regularOpeningHours : {}

  const photos = (Array.isArray(g.photos) ? g.photos : [])
    .map(p => (isObj(p) ? str(p.name) : null))
    .filter((n): n is string => n !== null)
    .slice(0, MAX_PHOTOS)

  const periods: CardPeriod[] = []
  for (const p of Array.isArray(roh.periods) ? roh.periods : []) {
    if (!isObj(p)) continue
    const open = point(p.open)
    if (!open) continue
    periods.push({ open, close: point(p.close) })
  }

  return {
    placeId,
    name: isObj(g.displayName) ? str(g.displayName.text) : null,
    photos,
    rating: num(g.rating),
    ratingCount: num(g.userRatingCount),
    summary: isObj(g.editorialSummary) ? str(g.editorialSummary.text) : null,
    weekdayText: (Array.isArray(roh.weekdayDescriptions) ? roh.weekdayDescriptions : []).filter((s): s is string => typeof s === 'string'),
    periods,
    website: str(g.websiteUri),
    phone: str(g.internationalPhoneNumber),
    mapsUrl: str(g.googleMapsUri),
    priceLevel: str(g.priceLevel),
    types: (Array.isArray(g.types) ? g.types : []).filter((s): s is string => typeof s === 'string'),
    fetchedAt: nowIso,
    lat: isObj(g.location) ? num(g.location.latitude) : null,
    lng: isObj(g.location) ? num(g.location.longitude) : null,
    address: str(g.formattedAddress),
  }
}

export function isCardFresh(card: Pick<PlaceCard, 'fetchedAt'>, now: Date): boolean {
  const t = Date.parse(card.fetchedAt)
  if (!Number.isFinite(t)) return false
  return now.getTime() - t < CARD_TTL_DAYS * 86_400_000
}

export function photoUrl(base: string, name: string, w: number): string {
  return `${base.replace(/\/+$/, '')}/api/place-photo?name=${encodeURIComponent(name)}&w=${Math.round(w)}`
}

const pad = (n: number) => String(n).padStart(2, '0')
const hhmm = (p: { hour: number; minute: number }) => `${pad(p.hour)}:${pad(p.minute)}`
const minOfWeek = (p: { day: number; hour: number; minute: number }) => p.day * 1440 + p.hour * 60 + p.minute
const DAYS = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB']

// Estado con la hora local del dispositivo (en el viaje coincide con la del lugar).
export function openStatus(card: PlaceCard, now: Date): { state: 'open' | 'closed' | 'unknown'; label: string } {
  const periods = card.periods
  if (periods.length === 0) return { state: 'unknown', label: '' }

  // Un único periodo que abre el domingo a las 00:00 y no cierra = abierto siempre.
  if (periods.length === 1 && periods[0].close === null && periods[0].open.day === 0 && periods[0].open.hour === 0 && periods[0].open.minute === 0) {
    return { state: 'open', label: 'ABIERTO 24 H' }
  }

  const nowMin = now.getDay() * 1440 + now.getHours() * 60 + now.getMinutes()

  let nextOpen: { delta: number; day: number; hour: number; minute: number } | null = null
  for (const p of periods) {
    if (!p.close) continue
    const o = minOfWeek(p.open)
    let c = minOfWeek(p.close)
    if (c <= o) c += WEEK_MIN // cruza medianoche (o el fin de semana)
    // Se prueba también con el desplazamiento de una semana para los periodos que envuelven.
    for (const shift of [0, WEEK_MIN]) {
      if (nowMin + shift >= o && nowMin + shift < c) {
        return { state: 'open', label: `ABIERTO · CIERRA ${hhmm(p.close)}` }
      }
    }
    const delta = (o - nowMin + WEEK_MIN) % WEEK_MIN
    if (delta > 0 && (!nextOpen || delta < nextOpen.delta)) nextOpen = { delta, ...p.open }
  }

  if (!nextOpen) return { state: 'unknown', label: '' }
  const dayOffset = Math.floor((nowMin + nextOpen.delta) / 1440) - Math.floor(nowMin / 1440)
  const when = dayOffset === 0 ? '' : dayOffset === 1 ? 'MAÑANA ' : `${DAYS[nextOpen.day]} `
  return { state: 'closed', label: `CERRADO · ABRE ${when}${hhmm(nextOpen)}` }
}

// Encaje de una visita planificada con el horario oficial: se llega el día de la
// semana `weekday` (0 = domingo) en el minuto `arriveMin` y se está `stayMin`.
// null = encaja, abre siempre o no hay horario publicado.
export type VisitFit =
  | { kind: 'closedDay' } // ese día no abre
  | { kind: 'early'; opens: string } // aún no ha abierto
  | { kind: 'late'; closed: string } // ya ha cerrado
  | { kind: 'short'; closes: string; leftMin: number } // cierra antes de terminar la visita

export function visitFit(card: Pick<PlaceCard, 'periods'>, weekday: number, arriveMin: number, stayMin: number): VisitFit | null {
  const periods = card.periods.filter(p => p.close)
  if (periods.length === 0) return null // sin horario, o abierto 24 h (periodo sin cierre)

  const at = weekday * 1440 + arriveMin
  const dayStart = weekday * 1440
  const dayEnd = dayStart + 1440
  let opensLater: { min: number; label: string } | null = null
  let closedEarlier: { min: number; label: string } | null = null
  for (const p of periods) {
    const o = minOfWeek(p.open)
    let c = minOfWeek(p.close!)
    if (c <= o) c += WEEK_MIN // cruza medianoche
    for (const shift of [0, -WEEK_MIN]) {
      const from = o + shift
      const to = c + shift
      if (at >= from && at < to) {
        const leftMin = to - at
        return leftMin < stayMin ? { kind: 'short', closes: hhmm(p.close!), leftMin } : null
      }
      if (from > at && from < dayEnd && (!opensLater || from < opensLater.min)) opensLater = { min: from, label: hhmm(p.open) }
      if (to <= at && to > dayStart && (!closedEarlier || to > closedEarlier.min)) closedEarlier = { min: to, label: hhmm(p.close!) }
    }
  }
  if (opensLater) return { kind: 'early', opens: opensLater.label }
  if (closedEarlier) return { kind: 'late', closed: closedEarlier.label }
  return { kind: 'closedDay' }
}

// Lo mismo para una franja diaria sencilla (la de la guía o la puesta a mano),
// en minutos desde medianoche.
export function windowFit(openMin: number, closeMin: number, arriveMin: number, stayMin: number): VisitFit | null {
  if (arriveMin < openMin) return { kind: 'early', opens: hhmm({ hour: Math.floor(openMin / 60), minute: openMin % 60 }) }
  const closes = hhmm({ hour: Math.floor(closeMin / 60), minute: closeMin % 60 })
  if (arriveMin >= closeMin) return { kind: 'late', closed: closes }
  const leftMin = closeMin - arriveMin
  return leftMin < stayMin ? { kind: 'short', closes, leftMin } : null
}
