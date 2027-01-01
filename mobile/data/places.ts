import type { Row, Snapshot } from '@/lib/sync'

// Forma única para las pantallas, venga de la demo o de Supabase.
export type Stop = {
  id: string
  dayId: string | null
  title: string
  titleJa: string | null
  time: string
  // La hora la puso alguien a mano (fija); si no, se calcula con el resto del día.
  pinned: boolean
  nextMode: string | null
  walkMin: number | null
  tag: string | null
  kind: 'place' | 'food'
  visited: boolean
  visitedBy: string | null
  category: string | null
  address: string | null
  notes: string | null
  lat: number | null
  lng: number | null
  googlePlaceId: string | null
  photoUrl: string | null
  endTime: string | null
  durationMin: number | null
  // Horario de visita puesto a mano (minutos desde medianoche); manda sobre el oficial.
  openMin: number | null
  closeMin: number | null
  sortOrder: number
  // Punto de guía: la ruta pasa por él sin detenerse. No cuenta como parada.
  via: boolean
  // Puntos de guía pegados a esta parada en el día (solo en `stopsOfDay`): así el
  // horario los recorre sin que las pantallas los traten como paradas.
  viaBefore?: Stop[]
  viaAfter?: Stop[]
}

export type Day = {
  id: string
  number: number
  total: number
  date: string | null
  // Hora de salida propia de este día (minutos desde medianoche); null = la del viaje.
  startMin: number | null
  // Hora de salida del viaje, la que vale si el día no tiene la suya.
  tripStartMin: number | null
  title: string | null
  city: string | null
  cityJa: string | null
}

export const pad2 = (n: number) => String(n).padStart(2, '0')

const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)
const num = (v: unknown): number | null => {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v)
  return null
}

export function toStop(r: Row): Stop {
  const start = str(r.start_time)
  const photo = str(r.photo_url)
  // La columna puede no existir todavía en el servidor: sin ella no hay puntos de guía.
  const via = r.is_via === true
  return {
    id: r.id,
    dayId: str(r.trip_day_id),
    title: str(r.title) ?? '',
    titleJa: str(r.title_ja),
    time: start ? start.slice(0, 5) : '--:--',
    pinned: start != null,
    nextMode: str(r.next_mode),
    walkMin: num(r.walk_min),
    tag: str(r.tag),
    kind: r.category === 'food' || r.kind === 'food' ? 'food' : 'place',
    visited: !via && r.visited_at != null,
    visitedBy: !via && r.visited_at != null ? str(r.visited_by) : null,
    category: str(r.category),
    address: str(r.address),
    notes: str(r.notes),
    lat: num(r.lat),
    lng: num(r.lng),
    googlePlaceId: str(r.google_place_id),
    photoUrl: photo && photo.startsWith('http') ? photo : null,
    endTime: str(r.end_time)?.slice(0, 5) ?? null,
    durationMin: num(r.duration_min),
    openMin: num(r.visit_open_min),
    closeMin: num(r.visit_close_min),
    sortOrder: num(r.sort_order) ?? 0,
    via,
  }
}

export function selectDays(view: Snapshot): Day[] {
  const rows = [...view.trip_days].sort((a, b) => (num(a.day_number) ?? 0) - (num(b.day_number) ?? 0))
  return rows.map(r => ({
    id: r.id,
    number: num(r.day_number) ?? 0,
    total: num(r.total_days) ?? rows.length,
    date: str(r.date)?.slice(0, 10) ?? null,
    startMin: num(r.day_start_min),
    tripStartMin: num(r.trip_start_min),
    title: str(r.title),
    city: str(r.city),
    cityJa: str(r.city_ja),
  }))
}

const sortedRows = (view: Snapshot): Stop[] =>
  [...view.places]
    .sort((a, b) => (num(a.sort_order) ?? 0) - (num(b.sort_order) ?? 0))
    .map(toStop)

// Todas las paradas del viaje (sin los puntos de guía).
export function selectAllStops(view: Snapshot): Stop[] {
  return sortedRows(view).filter(s => !s.via)
}

// Recorrido de un día: paradas y puntos de guía, ordenados por sort_order.
export function routeOfDay(view: Snapshot, dayId: string | null): Stop[] {
  return dayId ? sortedRows(view).filter(s => s.dayId === dayId) : []
}

// El recorrido con las paradas en otro orden: cada punto de guía conserva su hueco.
export function withVias(stops: Stop[], route: Stop[]): Stop[] {
  let k = 0
  const out: Stop[] = []
  for (const r of route) {
    if (r.via) out.push(r)
    else if (k < stops.length) out.push(stops[k++])
  }
  return out.concat(stops.slice(k))
}

// Paradas de un día, ya ordenadas; cada una con los puntos de guía que la preceden
// (y la última, con los que van detrás).
export function stopsOfDay(view: Snapshot, dayId: string | null): Stop[] {
  const stops: Stop[] = []
  let pending: Stop[] = []
  for (const r of routeOfDay(view, dayId)) {
    if (r.via) pending.push(r)
    else {
      stops.push(pending.length > 0 ? { ...r, viaBefore: pending } : r)
      pending = []
    }
  }
  if (pending.length > 0 && stops.length > 0) stops[stops.length - 1] = { ...stops[stops.length - 1], viaAfter: pending }
  return stops
}

export function localDateString(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

// El día de hoy; si no hay, el primero posterior; si no, el primero.
export function pickDayIndex(days: Day[], today: string = localDateString()): number {
  if (days.length === 0) return 0
  const exact = days.findIndex(d => d.date === today)
  if (exact >= 0) return exact
  const later = days.findIndex(d => d.date != null && d.date > today)
  return later >= 0 ? later : 0
}

const MONTHS = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC']
const WEEKDAYS = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB']

function parts(date: string) {
  const [y, m, d] = date.slice(0, 10).split('-').map(Number)
  return { y, m, d, wd: new Date(y, m - 1, d).getDay() }
}

// `JUE 12 NOV`
export function formatDayDate(date: string | null): string | null {
  if (!date) return null
  const { m, d, wd } = parts(date)
  if (!m || !d) return null
  return `${WEEKDAYS[wd]} ${d} ${MONTHS[m - 1]}`
}

// `12 NOV → 25 NOV 2026`; null si no hay ninguna fecha.
export function formatRange(start: string | null, end: string | null): string | null {
  const s = start ? parts(start) : null
  const e = end ? parts(end) : null
  const fmt = (p: { y: number; m: number; d: number }, year: boolean) => `${p.d} ${MONTHS[p.m - 1]}${year ? ` ${p.y}` : ''}`
  if (s && e) return `${fmt(s, s.y !== e.y)} → ${fmt(e, true)}`
  if (s) return fmt(s, true)
  if (e) return fmt(e, true)
  return null
}

export const CATEGORY_LABEL: Record<string, string> = {
  attraction: 'LUGAR', nature: 'NATURALEZA', food: 'COMIDA', hotel: 'HOTEL', transport: 'TRANSPORTE',
  event: 'EVENTO', shopping: 'COMPRAS', nightlife: 'NOCHE', sport: 'DEPORTE', wellness: 'BIENESTAR', custom: 'OTRO',
}

// Trayecto entre dos paradas en Google Maps: para los tramos en transporte, que
// Google no calcula por API en Japón pero sí en su app.
type MapPoint = Pick<Stop, 'lat' | 'lng' | 'googlePlaceId'>
export function legUrl(from: MapPoint, to: MapPoint, mode: string | null): string | null {
  if (from.lat == null || from.lng == null || to.lat == null || to.lng == null) return null
  const travel = mode === 'WALKING' ? 'walking' : mode === 'DRIVING' ? 'driving' : mode === 'BICYCLING' ? 'bicycling' : 'transit'
  let url = `https://www.google.com/maps/dir/?api=1&origin=${from.lat},${from.lng}&destination=${to.lat},${to.lng}&travelmode=${travel}`
  if (from.googlePlaceId) url += `&origin_place_id=${encodeURIComponent(from.googlePlaceId)}`
  if (to.googlePlaceId) url += `&destination_place_id=${encodeURIComponent(to.googlePlaceId)}`
  return url
}

export function mapsUrl(s: Stop): string | null {
  if (s.lat == null || s.lng == null) return null
  const base = `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}&travelmode=transit`
  return s.googlePlaceId ? `${base}&destination_place_id=${encodeURIComponent(s.googlePlaceId)}` : base
}
