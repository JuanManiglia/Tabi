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
  // Horario prestado de otra ficha de Google del mismo sitio (ver pickSibling).
  hoursFrom?: { placeId: string; name: string } | null
  hoursLooked?: boolean     // ya se buscó una ficha hermana con horario (la haya o no)
  typeLabel?: string | null // primaryTypeDisplayName.text ('Agencia inmobiliaria'); las fichas ya guardadas no lo tienen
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
  'primaryTypeDisplayName',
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
    typeLabel: isObj(g.primaryTypeDisplayName) ? str(g.primaryTypeDisplayName.text) : null,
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

// '4.5 ★ · 1.2K'; null si no hay valoración.
export function ratingLabel(card: Pick<PlaceCard, 'rating' | 'ratingCount'>): string | null {
  if (card.rating == null) return null
  const n = card.ratingCount
  return `${card.rating.toFixed(1)} ★${n != null ? ` · ${n >= 1000 ? `${Math.round(n / 100) / 10}K` : n}` : ''}`
}

// Posición de hoy en weekdayText, que empieza en lunes (getDay() empieza en domingo).
export function mondayIndex(date: Date): number {
  return (date.getDay() + 6) % 7
}

// Solo el dominio, sin esquema, 'www.' ni ruta. A mano: el URL de React Native está incompleto.
export function webHost(url: string): string {
  return url.trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').split(/[/?#]/)[0].replace(/^www\./i, '')
}

export function telUrl(phone: string): string {
  return `tel:${phone.replace(/[^+\d]/g, '')}`
}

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

// Franjas en que abre el día de la semana `weekday`, en minutos desde medianoche y
// recortadas a ese día (lo que viene de la noche anterior cuenta desde las 00:00).
// 'always' = abierto 24 h; null = no publica horario; [] = ese día no abre.
export type DayBand = { openMin: number; closeMin: number }

export function dayBands(card: Pick<PlaceCard, 'periods'>, weekday: number): DayBand[] | 'always' | null {
  if (card.periods.length === 0) return null
  const periods = card.periods.filter(p => p.close)
  if (periods.length === 0) return 'always'
  const dayStart = weekday * 1440
  const bands: DayBand[] = []
  for (const p of periods) {
    const o = minOfWeek(p.open)
    let c = minOfWeek(p.close!)
    if (c <= o) c += WEEK_MIN
    for (const shift of [0, -WEEK_MIN, WEEK_MIN]) {
      const from = Math.max(o + shift, dayStart)
      const to = Math.min(c + shift, dayStart + 1440)
      if (to > from) bands.push({ openMin: from - dayStart, closeMin: to - dayStart })
    }
  }
  return bands.sort((a, b) => a.openMin - b.openMin)
}

// ¿Cabe entera una visita que empieza en `startMin` y dura `stayMin`? Sin horario
// conocido (null) se da por buena; con [] ese día no abre.
export function fitsBands(bands: DayBand[] | null, startMin: number, stayMin: number): boolean {
  if (bands == null) return true
  return bands.some(b => startMin >= b.openMin && startMin + stayMin <= b.closeMin)
}

// ¿Está abierto ese día de la semana (0 = domingo) en ese minuto? null = sin horario.
export function isOpenAt(card: Pick<PlaceCard, 'periods'>, weekday: number, minutesOfDay: number): boolean | null {
  const bands = dayBands(card, weekday)
  if (bands === null) return null
  return bands === 'always' || bands.some(b => minutesOfDay >= b.openMin && minutesOfDay < b.closeMin)
}

// Lo mismo con la hora escrita ('HH:MM'). Una hora que no se entiende ('--:--')
// no bloquea nada.
export function fitsAtTime(bands: DayBand[] | null, time: string, stayMin: number): boolean {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time)
  if (!m) return true
  return fitsBands(bands, Number(m[1]) * 60 + Number(m[2]), stayMin)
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

// ── Horario prestado de una ficha hermana ─────────────────────────────────────
// Google tiene a veces varias fichas del mismo sitio: la conocida (miles de
// reseñas, sin horario) y otra del edificio principal con su horario. Si la ficha
// de la parada no publica horario, se busca una vecina con el mismo nombre.

const SIBLING_TYPES = new Set([
  'buddhist_temple', 'shinto_shrine', 'hindu_temple', 'church', 'mosque', 'synagogue', 'place_of_worship',
  'museum', 'art_gallery', 'tourist_attraction', 'historical_landmark', 'historical_place', 'cultural_landmark',
  'monument', 'castle', 'garden', 'botanical_garden', 'zoo', 'aquarium', 'observation_deck',
])
// Tipos que la búsqueda por cercanía de Google no acepta como filtro.
const UNSEARCHABLE_TYPES = new Set(['place_of_worship', 'point_of_interest', 'establishment', 'historical_place'])
export const SIBLING_RADIUS_M = 250

// No exige coordenadas: las fichas guardadas antes de tenerlas también cuentan,
// y el servidor las vuelve a pedir a Google antes de buscar (ver hasCoords).
export function wantsSiblingHours(card: PlaceCard): boolean {
  return card.periods.length === 0 && card.hoursLooked !== true && !!card.name
    && card.types.some(t => SIBLING_TYPES.has(t))
}

export function hasCoords(card: PlaceCard): boolean {
  return typeof card.lat === 'number' && typeof card.lng === 'number'
}

// Tipo por el que filtrar la búsqueda de vecinas, o null si ninguno sirve.
export function siblingSearchType(card: PlaceCard): string | null {
  return card.types.find(t => SIBLING_TYPES.has(t) && !UNSEARCHABLE_TYPES.has(t)) ?? null
}

// 'Sensō-ji' y 'Senso-ji' son el mismo nombre: sin acentos, guiones ni espacios.
const compactName = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '')

function metersBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dLat = (a.lat - b.lat) * 111_320
  const dLng = (a.lng - b.lng) * 111_320 * Math.cos((a.lat * Math.PI) / 180)
  return Math.hypot(dLat, dLng)
}

export type SiblingHours = { placeId: string; name: string; periods: CardPeriod[]; weekdayText: string[] }

// Entre los lugares devueltos por Google, el que es el mismo sitio y sí publica un
// horario con cierre. Solo vale el mismo nombre exacto (ya compactado): una sala o
// una puerta del recinto no cuentan. Entre varios, el más cercano.
export function pickSibling(card: PlaceCard, googlePlaces: unknown): SiblingHours | null {
  const target = card.name ? compactName(card.name) : ''
  if (target.length < 4 || typeof card.lat !== 'number' || typeof card.lng !== 'number') return null
  let best: (SiblingHours & { dist: number }) | null = null
  for (const g of Array.isArray(googlePlaces) ? googlePlaces : []) {
    if (!isObj(g)) continue
    const id = str(g.id)
    if (!id || id === card.placeId) continue
    const c = toPlaceCard(id, g, card.fetchedAt)
    if (!c.name || compactName(c.name) !== target) continue
    if (typeof c.lat !== 'number' || typeof c.lng !== 'number') continue
    const dist = metersBetween({ lat: card.lat, lng: card.lng }, { lat: c.lat, lng: c.lng })
    if (dist > SIBLING_RADIUS_M) continue
    const periods = c.periods.filter(p => p.close)
    if (periods.length === 0) continue // sin horario o "abierto 24 h": no aporta nada
    if (!best || dist < best.dist) best = { placeId: id, name: c.name, periods: c.periods, weekdayText: c.weekdayText, dist }
  }
  if (!best) return null
  const { dist: _dist, ...sibling } = best
  return sibling
}

// La ficha con el resultado de la búsqueda apuntado, haya hermana o no.
export function withSiblingHours(card: PlaceCard, sibling: SiblingHours | null): PlaceCard {
  if (!sibling) return { ...card, hoursFrom: null, hoursLooked: true }
  return { ...card, periods: sibling.periods, weekdayText: sibling.weekdayText, hoursFrom: { placeId: sibling.placeId, name: sibling.name }, hoursLooked: true }
}
