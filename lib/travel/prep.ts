// Pre-trip planning knowledge base: what to book and how far ahead, country
// tips, and the entry-registration system per country (Visit Japan Web, ESTA…).
//
// Destinations in Tabi are free text ("Tokio", "Japón", "Nueva York"), and the
// stored `country` is often empty — so we detect the country from keywords in
// the city/country text rather than trusting a structured field.

export interface EntrySystem {
  /** Stable key persisted in trip_entry_docs.system */
  id: string
  country: string
  name: string
  flag: string
  url: string
  /** What it is (es) */
  blurb: string
  /** When to do it (es) */
  whenHint: string
  /** Visit Japan Web produces a scannable QR; ESTA/eTA are authorizations. */
  producesQr: boolean
  /** Label for the saved artifact, e.g. "QR de Visit Japan Web" */
  docLabel: string
}

export interface BookingItem {
  id: string
  emoji: string
  label: string
  detail: string
  daysBefore: number
}

export interface Tip {
  id: string
  emoji: string
  title: string
  body: string
}

// ─── Country detection ─────────────────────────────────────────────────────────

const DIACRITICS = new RegExp('[\\u0300-\\u036f]', 'g')
const norm = (s: string) =>
  s.normalize('NFD').replace(DIACRITICS, '').toLowerCase().trim()

// Canonical country → keywords (country names + major tourist cities), all
// matched accent-insensitively against the destination text.
const COUNTRY_KEYWORDS: Record<string, string[]> = {
  Japan: [
    'japan', 'japon', 'nippon', 'nihon',
    'tokyo', 'tokio', 'kyoto', 'kioto', 'osaka', 'nara', 'hiroshima', 'sapporo',
    'fukuoka', 'okinawa', 'nagoya', 'hakone', 'nikko', 'kanazawa', 'kobe',
    'yokohama', 'kamakura', 'takayama', 'shibuya', 'shinjuku',
  ],
  'United States': [
    'united states', 'usa', 'u.s.a', 'u.s.', 'estados unidos', 'eeuu', 'ee.uu', 'america',
    'new york', 'nueva york', 'los angeles', 'san francisco', 'miami', 'chicago',
    'las vegas', 'orlando', 'washington', 'boston', 'seattle', 'hawaii', 'honolulu',
    'san diego', 'new orleans', 'nueva orleans', 'austin', 'philadelphia',
  ],
  Canada: [
    'canada', 'canadá', 'toronto', 'vancouver', 'montreal', 'quebec', 'ottawa', 'calgary', 'banff',
  ],
  Australia: [
    'australia', 'sydney', 'sídney', 'melbourne', 'brisbane', 'perth', 'cairns', 'gold coast',
  ],
  'United Kingdom': [
    'united kingdom', 'reino unido', 'inglaterra', 'england', 'london', 'londres',
    'scotland', 'escocia', 'edinburgh', 'edimburgo', 'manchester', 'liverpool',
  ],
}

/** Returns the set of canonical countries detected across all destinations. */
export function detectCountries(
  destinations: Array<{ city?: string | null; country?: string | null }>,
): string[] {
  const hay = norm(destinations.map(d => `${d.city ?? ''} ${d.country ?? ''}`).join(' | '))
  const found: string[] = []
  for (const [country, keywords] of Object.entries(COUNTRY_KEYWORDS)) {
    if (keywords.some(k => hay.includes(k))) found.push(country)
  }
  return found
}

// ─── Entry systems ───────────────────────────────────────────────────────────

const ENTRY_SYSTEMS: Record<string, EntrySystem> = {
  Japan: {
    id: 'visit_japan_web',
    country: 'Japan',
    name: 'Visit Japan Web',
    flag: '🇯🇵',
    url: 'https://www.vjw.digital.go.jp/',
    blurb: 'Registra inmigración y aduanas online y recibe un QR para pasar más rápido al llegar a Japón.',
    whenHint: 'Disponible desde 2 semanas antes. Haz el registro unos días antes de volar.',
    producesQr: true,
    docLabel: 'QR de Visit Japan Web',
  },
  'United States': {
    id: 'esta',
    country: 'United States',
    name: 'ESTA',
    flag: '🇺🇸',
    url: 'https://esta.cbp.dhs.gov/',
    blurb: 'Autorización de viaje obligatoria (Visa Waiver) para volar a EE. UU. sin visado.',
    whenHint: 'Solicítala al menos 72 h antes de viajar. Válida 2 años.',
    producesQr: false,
    docLabel: 'Nº de solicitud ESTA',
  },
  Canada: {
    id: 'eta_canada',
    country: 'Canada',
    name: 'eTA Canadá',
    flag: '🇨🇦',
    url: 'https://www.canada.ca/es/inmigracion-refugiados-ciudadania/servicios/visite-canada/eta.html',
    blurb: 'Autorización electrónica de viaje obligatoria para entrar a Canadá por avión.',
    whenHint: 'Solicítala antes de comprar el vuelo. Se aprueba en minutos.',
    producesQr: false,
    docLabel: 'Nº de eTA',
  },
  Australia: {
    id: 'eta_australia',
    country: 'Australia',
    name: 'ETA Australia',
    flag: '🇦🇺',
    url: 'https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-listing/electronic-travel-authority-601',
    blurb: 'Visa electrónica (subclase 601) necesaria para visitar Australia.',
    whenHint: 'Solicítala desde la app oficial antes de viajar.',
    producesQr: false,
    docLabel: 'Nº de ETA',
  },
  'United Kingdom': {
    id: 'eta_uk',
    country: 'United Kingdom',
    name: 'UK ETA',
    flag: '🇬🇧',
    url: 'https://www.gov.uk/eta',
    blurb: 'Autorización electrónica de viaje para entrar al Reino Unido.',
    whenHint: 'Solicítala al menos 3 días antes de viajar.',
    producesQr: false,
    docLabel: 'Nº de UK ETA',
  },
}

export function entrySystemsForTrip(
  destinations: Array<{ city?: string | null; country?: string | null }>,
): EntrySystem[] {
  return detectCountries(destinations)
    .map(c => ENTRY_SYSTEMS[c])
    .filter((s): s is EntrySystem => Boolean(s))
}

// ─── Booking timelines ─────────────────────────────────────────────────────────

const GENERIC_TIMELINE: BookingItem[] = [
  { id: 'flights',     emoji: '✈️', label: 'Vuelos',                detail: 'Mejor precio y elección de asiento',  daysBefore: 120 },
  { id: 'hotel',       emoji: '🏨', label: 'Alojamiento',           detail: 'Más opciones y mejores tarifas',      daysBefore: 90 },
  { id: 'attractions', emoji: '🎟️', label: 'Atracciones top',       detail: 'Evita colas; reserva online',         daysBefore: 30 },
  { id: 'restaurants', emoji: '🍽️', label: 'Restaurantes populares', detail: 'Los sitios top se reservan pronto',   daysBefore: 30 },
  { id: 'transport',   emoji: '🚆', label: 'Trenes / transporte',   detail: 'Mejores precios y asientos',          daysBefore: 30 },
]

// Faithful to the user's Japan planning infographic.
const JAPAN_TIMELINE: BookingItem[] = [
  { id: 'flights',    emoji: '✈️', label: 'Vuelos',                  detail: 'Mejor precio y elección de asiento', daysBefore: 360 },
  { id: 'hotel',      emoji: '🏨', label: 'Hotel',                   detail: 'Más opciones y mejores tarifas',     daysBefore: 120 },
  { id: 'restaurants',emoji: '🍽️', label: 'Restaurantes',            detail: 'Los sitios populares se llenan',     daysBefore: 90 },
  { id: 'teamlab',    emoji: '🎨', label: 'teamLab',                 detail: 'Compra entradas con antelación',     daysBefore: 90 },
  { id: 'ghibli_park',emoji: '🌳', label: 'Ghibli Park',             detail: 'Reserva anticipada obligatoria',     daysBefore: 90 },
  { id: 'disney',     emoji: '🏰', label: 'Tokyo Disney',            detail: 'Reserva pronto para asegurar entrada', daysBefore: 60 },
  { id: 'usj',        emoji: '🎢', label: 'Universal Studios Japan', detail: 'Compra entradas con antelación',     daysBefore: 60 },
  { id: 'nintendo',   emoji: '🎮', label: 'Museo Nintendo (Kioto)',  detail: 'Lotería con antelación',             daysBefore: 60 },
  { id: 'night_bus',  emoji: '🚌', label: 'Autobús nocturno',        detail: 'Las rutas populares se agotan',      daysBefore: 60 },
  { id: 'shinkansen', emoji: '🚄', label: 'Shinkansen (tren bala)',  detail: 'Reserva pronto los mejores asientos', daysBefore: 30 },
  { id: 'pokemon',    emoji: '🍩', label: 'Pokémon Café',            detail: 'Reserva exactamente 31 días antes',  daysBefore: 31 },
  { id: 'ghibli_mus', emoji: '🎬', label: 'Museo Ghibli',            detail: 'La lotería abre el día 10 del mes',  daysBefore: 30 },
  { id: 'kirby',      emoji: '⭐', label: 'Kirby Café',              detail: 'La lotería abre el día 10 del mes',  daysBefore: 30 },
  { id: 'shibuya_sky',emoji: '🌆', label: 'Shibuya Sky',             detail: 'Reserva online con antelación',      daysBefore: 30 },
  { id: 'harry',      emoji: '⚡', label: 'Warner Bros Studio (HP)', detail: 'Reserva pronto para asegurar entrada', daysBefore: 25 },
]

export function bookingTimelineForTrip(
  destinations: Array<{ city?: string | null; country?: string | null }>,
): BookingItem[] {
  const countries = detectCountries(destinations)
  if (countries.includes('Japan')) return JAPAN_TIMELINE
  return GENERIC_TIMELINE
}

// ─── Tips ───────────────────────────────────────────────────────────────────

const GENERIC_TIPS: Tip[] = [
  { id: 'insurance', emoji: '🛡️', title: 'Seguro de viaje', body: 'Contrata uno con cobertura médica antes de salir.' },
  { id: 'esim',      emoji: '🛜', title: 'Internet',         body: 'Una eSIM local te evita el roaming caro.' },
  { id: 'docs',      emoji: '📄', title: 'Documentos',       body: 'Lleva copias digitales de pasaporte y reservas.' },
  { id: 'money',     emoji: '💳', title: 'Dinero',           body: 'Avisa a tu banco y lleva algo de efectivo local.' },
  { id: 'plug',      emoji: '🔌', title: 'Enchufes',         body: 'Comprueba el tipo de enchufe y lleva adaptador.' },
  { id: 'visa',      emoji: '🛂', title: 'Visado',           body: 'Comprueba los requisitos de entrada para tu nacionalidad.' },
]

const COUNTRY_TIPS: Record<string, Tip[]> = {
  Japan: [
    { id: 'jr_pass',  emoji: '🚄', title: 'Japan Rail Pass', body: 'Decide si te compensa antes del viaje; debe comprarse fuera de Japón.' },
    { id: 'esim',     emoji: '🛜', title: 'Internet',        body: 'Consigue una eSIM de Japón o un pocket WiFi antes de salir.' },
    { id: 'cash',     emoji: '💴', title: 'Efectivo',        body: 'Lleva yenes en efectivo: muchos sitios aún no aceptan tarjeta.' },
    { id: 'apps',     emoji: '📍', title: 'Apps útiles',     body: 'Japan Travel by NAVITIME, Google Maps y Tabelog para comer.' },
    { id: 'etiquette',emoji: '🙇', title: 'Etiqueta',        body: 'No comas ni bebas caminando y respeta las normas locales.' },
    { id: 'visa',     emoji: '🛂', title: 'Visado',          body: 'Comprueba los requisitos de entrada para tu nacionalidad.' },
  ],
  'United States': [
    { id: 'esta_tip',  emoji: '🛂', title: 'ESTA obligatorio', body: 'Solicita el ESTA antes de volar; sin él no te dejan embarcar.' },
    { id: 'tipping',   emoji: '💵', title: 'Propinas',         body: 'Se espera propina del 15–20 % en restaurantes y taxis.' },
    { id: 'esim',      emoji: '🛜', title: 'Internet',         body: 'Una eSIM de EE. UU. te evita el roaming.' },
    { id: 'insurance', emoji: '🛡️', title: 'Seguro médico',    body: 'La sanidad es cara: viaja con buen seguro médico.' },
  ],
}

export function tipsForTrip(
  destinations: Array<{ city?: string | null; country?: string | null }>,
): Tip[] {
  const countries = detectCountries(destinations)
  const out: Tip[] = []
  const seen = new Set<string>()
  const push = (t: Tip) => { if (!seen.has(t.id)) { seen.add(t.id); out.push(t) } }

  for (const c of countries) (COUNTRY_TIPS[c] ?? []).forEach(push)
  GENERIC_TIPS.forEach(push)
  return out.slice(0, 7)
}

// ─── Date helper ───────────────────────────────────────────────────────────────

/** The calendar date by which an item should be booked, or null if no start date. */
export function bookingDeadline(startDate: string | null | undefined, daysBefore: number): Date | null {
  if (!startDate) return null
  const d = new Date(startDate + 'T00:00:00')
  d.setDate(d.getDate() - daysBefore)
  return d
}
