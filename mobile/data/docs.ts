import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { Directory, File, Paths } from 'expo-file-system'
import { supabase } from './supabase'
import { searchPlaces } from './search'
import { isDraftTrip } from './tripStore'

// Reservas y archivos del viaje (vuelos, alojamientos, entradas, documentos).
// La lista se guarda en el móvil y los archivos se descargan a disco, para
// poder enseñar una entrada sin cobertura.

export type DocFile = {
  id: string
  parentType: string
  parentId: string | null
  name: string
  mime: string | null
  path: string
  size: number | null
  // Tipo de documento suelto: 'flight' | 'train' | 'hotel' | 'other' (o sin clasificar).
  docType: string | null
}

export type BookingKind = 'flight' | 'train' | 'shinkansen' | 'bus' | 'ferry' | 'stay' | 'car' | 'tour' | 'ticket' | 'restaurant' | 'other'

export type Booking = {
  id: string
  kind: BookingKind
  title: string
  subtitle: string | null
  date: string | null
  time: string | null
  endDate: string | null
  endTime: string | null
  code: string | null
  notes: string | null
  files: DocFile[]
  // Solo alojamientos: dónde está, para salir de él y volver en el plan del día.
  lat?: number | null
  lng?: number | null
}

export type TripDocs = {
  bookings: Booking[]
  // Archivos generales del viaje o colgados de una parada.
  loose: DocFile[]
  fetchedAt: number
}

const KEY = (tripId: string) => `tabi.docs.v1.${tripId}`
const BUCKET = 'trip-docs'

type R = Record<string, unknown>
const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)
const hhmm = (v: unknown): string | null => str(v)?.slice(0, 5) ?? null
const day = (v: unknown): string | null => str(v)?.slice(0, 10) ?? null

function toFile(r: R): DocFile | null {
  const id = str(r.id)
  const path = str(r.file_path)
  if (!id || !path) return null
  return {
    id, path,
    parentType: str(r.parent_type) ?? 'trip',
    parentId: str(r.parent_id),
    name: str(r.file_name) ?? 'archivo',
    mime: str(r.mime_type),
    size: typeof r.size_bytes === 'number' ? r.size_bytes : null,
    docType: str(r.doc_type),
  }
}

async function fetchDocs(tripId: string): Promise<TripDocs | null> {
  if (!supabase) return null
  try {
    const [flights, stays, bookings, files] = await Promise.all([
      supabase.from('flights').select('*').eq('trip_id', tripId),
      supabase.from('accommodations').select('*').eq('trip_id', tripId),
      supabase.from('trip_bookings').select('*').eq('trip_id', tripId),
      supabase.from('trip_attachments').select('*').eq('trip_id', tripId),
    ])
    // La lista de archivos es imprescindible; el resto degrada a vacío.
    if (files.error) return null
    const all = ((files.data ?? []) as R[]).map(toFile).filter((f): f is DocFile => f != null)
    const of = (type: string, id: string) => all.filter(f => f.parentType === type && f.parentId === id)
    const out: Booking[] = []

    for (const r of (flights.data ?? []) as R[]) {
      const id = str(r.id)
      if (!id) continue
      const from = str(r.departure_airport) ?? str(r.departure_city)
      const to = str(r.arrival_airport) ?? str(r.arrival_city)
      const label = [str(r.airline), str(r.flight_number)].filter(Boolean).join(' ')
      // La tabla de vuelos guarda todo el transporte; transport_type dice cuál
      // (mismos valores que TransportType en lib/trips/flightTypes.ts).
      const transport = str(r.transport_type)
      const kind: BookingKind = transport === 'train' || transport === 'shinkansen' || transport === 'bus' || transport === 'ferry' ? transport : 'flight'
      const fallback = { flight: 'Vuelo', train: 'Tren', shinkansen: 'Shinkansen', bus: 'Autobús', ferry: 'Ferri' }[kind]
      out.push({
        id, kind,
        title: from && to ? `${from} → ${to}` : (label || fallback),
        subtitle: from && to ? (label || null) : null,
        date: day(r.departure_date), time: hhmm(r.departure_time),
        endDate: day(r.arrival_date), endTime: hhmm(r.arrival_time),
        code: str(r.confirmation_no), notes: str(r.notes), files: of('flight', id),
      })
    }
    for (const r of (stays.data ?? []) as R[]) {
      const id = str(r.id)
      if (!id) continue
      out.push({
        id, kind: 'stay', title: str(r.name) ?? 'Alojamiento', subtitle: str(r.address),
        date: day(r.check_in_date), time: hhmm(r.check_in_time),
        endDate: day(r.check_out_date), endTime: hhmm(r.check_out_time),
        code: str(r.confirmation_no), notes: str(r.notes), files: of('accommodation', id),
        lat: typeof r.lat === 'number' ? r.lat : null, lng: typeof r.lng === 'number' ? r.lng : null,
      })
    }
    for (const r of (bookings.data ?? []) as R[]) {
      const id = str(r.id)
      if (!id) continue
      const kind = str(r.kind)
      out.push({
        id, kind: kind === 'car' || kind === 'tour' || kind === 'ticket' || kind === 'restaurant' ? kind : 'other',
        title: str(r.title) ?? 'Reserva', subtitle: str(r.location),
        date: day(r.booking_date), time: hhmm(r.booking_time),
        endDate: day(r.end_date), endTime: null,
        code: str(r.confirmation_no), notes: str(r.notes), files: of('booking', id),
      })
    }
    out.sort((a, b) => `${a.date ?? '9999'} ${a.time ?? '99:99'}`.localeCompare(`${b.date ?? '9999'} ${b.time ?? '99:99'}`))
    const used = new Set(out.flatMap(b => b.files.map(f => f.id)))
    return { bookings: out, loose: all.filter(f => !used.has(f.id)), fetchedAt: Date.now() }
  } catch {
    return null
  }
}

// ── Ubicación de los alojamientos ────────────────────────────────────────────
// Muchos alojamientos llegan sin coordenadas (los escritos a mano o sacados de un
// correo). Se buscan una vez por nombre y dirección, se guardan en el móvil y, si
// el usuario puede editar el viaje, también en el servidor para todos.

const STAY_QUERY_MAX = 80
const GEO_KEY = (id: string) => `tabi.staygeo.v1.${id}`
const stayGeo = new Map<string, { lat: number; lng: number }>()
const stayTried = new Set<string>() // ya se buscó en esta sesión (se encontrara o no)
const stayRuns = new Map<string, Promise<void>>()

function withStayGeo(docs: TripDocs): TripDocs {
  let changed = false
  const bookings = docs.bookings.map(b => {
    const g = b.kind === 'stay' && (b.lat == null || b.lng == null) ? stayGeo.get(b.id) : undefined
    if (!g) return b
    changed = true
    return { ...b, lat: g.lat, lng: g.lng }
  })
  return changed ? { ...docs, bookings } : docs
}

const compactName = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '')

// Para el resto del grupo y la web; si no hay permiso de edición, se queda en el móvil.
async function shareStayGeo(id: string, geo: { lat: number; lng: number }): Promise<void> {
  try { await supabase?.from('accommodations').update(geo).eq('id', id).is('lat', null) } catch { /* sin permiso o sin red */ }
}

async function locateOne(b: Booking): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(GEO_KEY(b.id))
    const saved = raw ? JSON.parse(raw) as { lat?: unknown; lng?: unknown } : null
    if (saved && typeof saved.lat === 'number' && typeof saved.lng === 'number') {
      const geo = { lat: saved.lat, lng: saved.lng }
      stayGeo.set(b.id, geo)
      // Por si la primera vez no se pudo guardar en el servidor (sin red).
      void shareStayGeo(b.id, geo)
      return
    }
  } catch { /* sin copia: se busca */ }
  // El buscador admite 80 caracteres: nombre y lo que quepa de la dirección; si
  // así no sale nada (dirección rara o cortada), solo el nombre.
  const find = async (q: string) => {
    const res = await searchPlaces(q.slice(0, STAY_QUERY_MAX).trim())
    if (!res.ok) return undefined
    // Mejor un resultado que sea alojamiento; si no hay, el primero con coordenadas.
    // Solo vale un resultado que se llame igual: esto se guarda para todo el grupo
    // y un hotel equivocado mandaría la ruta del día a otro sitio. Sin coincidencia
    // clara, el alojamiento se queda sin situar.
    const want = compactName(b.title)
    const located = res.hits.filter((h): h is typeof h & { lat: number; lng: number } => {
      if (h.lat == null || h.lng == null) return false
      const got = compactName(h.name)
      return want.length >= 4 && got.length >= 4 && (got.includes(want) || want.includes(got))
    })
    return located.find(h => h.types.includes('lodging') || h.types.includes('hotel')) ?? located[0]
  }
  const full = [b.title, b.subtitle].filter(Boolean).join(' ')
  const hit = await find(full) ?? (full !== b.title ? await find(b.title) : undefined)
  if (!hit) return
  const geo = { lat: hit.lat, lng: hit.lng }
  stayGeo.set(b.id, geo)
  try { await AsyncStorage.setItem(GEO_KEY(b.id), JSON.stringify(geo)) } catch { /* solo memoria */ }
  await shareStayGeo(b.id, geo)
}

// Completa las coordenadas que falten. Devuelve los documentos con ellas puestas.
async function locateStays(tripId: string, docs: TripDocs): Promise<TripDocs> {
  const missing = docs.bookings.filter(b => b.kind === 'stay' && (b.lat == null || b.lng == null) && !stayGeo.has(b.id) && !stayTried.has(b.id))
  if (missing.length > 0) {
    for (const b of missing) stayTried.add(b.id)
    const run = (async () => { for (const b of missing) await locateOne(b) })()
    stayRuns.set(tripId, (stayRuns.get(tripId) ?? Promise.resolve()).then(() => run))
  }
  // Otras pantallas del mismo viaje esperan a la búsqueda en curso en vez de repetirla.
  await stayRuns.get(tripId)
  return withStayGeo(docs)
}

export function allFiles(docs: TripDocs | null): DocFile[] {
  return docs ? [...docs.bookings.flatMap(b => b.files), ...docs.loose] : []
}

// ── Archivos en disco ────────────────────────────────────────────────────────

export type FileState = 'saved' | 'loading' | 'missing' | 'error'
const states = new Map<string, FileState>()
const listeners = new Set<() => void>()
let version = 0
function setState(id: string, s: FileState) {
  if (states.get(id) === s) return
  states.set(id, s)
  version += 1
  listeners.forEach(l => l())
}
function subscribe(l: () => void) {
  listeners.add(l)
  return () => { listeners.delete(l) }
}

// Cierre de sesión: borra las listas de reservas guardadas y los archivos descargados.
export async function clearDocs(): Promise<void> {
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter(k => k.startsWith('tabi.docs.v1.'))
    if (keys.length) await AsyncStorage.multiRemove(keys)
  } catch { /* sin copia guardada */ }
  try {
    const dir = new Directory(Paths.document, 'trip-docs')
    if (dir.exists) dir.delete()
  } catch { /* sin archivos */ }
  states.clear()
  version += 1
  listeners.forEach(l => l())
}

function localFile(tripId: string, f: DocFile): File {
  const safe = f.name.replace(/[^A-Za-z0-9._-]/g, '_').slice(-60)
  return new File(Paths.document, 'trip-docs', tripId, `${f.id}-${safe}`)
}

function checkLocal(tripId: string, f: DocFile): boolean {
  try { return localFile(tripId, f).exists } catch { return false }
}

async function download(tripId: string, f: DocFile): Promise<File | null> {
  if (!supabase) return null
  const dest = localFile(tripId, f)
  try {
    if (dest.exists) { setState(f.id, 'saved'); return dest }
    setState(f.id, 'loading')
    new Directory(Paths.document, 'trip-docs', tripId).create({ intermediates: true, idempotent: true })
    const signed = await supabase.storage.from(BUCKET).createSignedUrl(f.path, 300)
    if (signed.error || !signed.data?.signedUrl) { setState(f.id, 'error'); return null }
    await File.downloadFileAsync(signed.data.signedUrl, dest, { idempotent: true })
    setState(f.id, 'saved')
    return dest
  } catch {
    setState(f.id, checkLocal(tripId, f) ? 'saved' : 'error')
    return null
  }
}

// Descarga lo que falte, de uno en uno para no saturar la conexión del móvil.
export async function saveAll(tripId: string, files: DocFile[]): Promise<void> {
  for (const f of files) {
    if (states.get(f.id) === 'saved' || states.get(f.id) === 'loading') continue
    await download(tripId, f)
  }
}

// Ruta local lista para abrir; descarga si hace falta.
export async function ensureLocal(tripId: string, f: DocFile): Promise<string | null> {
  const file = await download(tripId, f)
  return file ? file.uri : null
}

export const isImage = (f: DocFile) => (f.mime ?? '').startsWith('image/') || /\.(jpe?g|png|webp|heic)$/i.test(f.name)

export function useFileStates(): (id: string) => FileState {
  useSyncExternalStore(subscribe, () => version)
  return (id: string) => states.get(id) ?? 'missing'
}

export function useTripDocs(tripId: string, enabled: boolean) {
  const [docs, setDocs] = useState<TripDocs | null>(null)
  const [fromCache, setFromCache] = useState(false)
  const [loading, setLoading] = useState(enabled)

  const shownTrip = useRef(tripId)
  useEffect(() => { shownTrip.current = tripId }, [tripId])

  const reload = useCallback(async () => {
    // Los borradores locales no tienen reservas ni archivos en el servidor.
    if (!enabled || isDraftTrip(tripId)) { setLoading(false); return }
    setLoading(true)
    let cached: TripDocs | null = null
    try {
      const raw = await AsyncStorage.getItem(KEY(tripId))
      cached = raw ? JSON.parse(raw) as TripDocs : null
    } catch { /* sin copia guardada */ }
    if (cached) { setDocs(cached); setFromCache(true) }
    const fresh = await fetchDocs(tripId)
    if (fresh) {
      setDocs(fresh)
      setFromCache(false)
      try { await AsyncStorage.setItem(KEY(tripId), JSON.stringify(fresh)) } catch { /* solo memoria */ }
    }
    const current = fresh ?? cached
    for (const f of allFiles(current)) setState(f.id, checkLocal(tripId, f) ? 'saved' : (states.get(f.id) === 'loading' ? 'loading' : 'missing'))
    setLoading(false)
    // Con datos frescos hay red: se guardan los archivos que falten y se sitúan
    // los alojamientos sin coordenadas.
    if (fresh) {
      void saveAll(tripId, allFiles(fresh))
      void locateStays(tripId, fresh).then(async located => {
        // La búsqueda puede acabar cuando la pantalla ya enseña otro viaje.
        if (located === fresh || shownTrip.current !== tripId) return
        setDocs(located)
        try { await AsyncStorage.setItem(KEY(tripId), JSON.stringify(located)) } catch { /* solo memoria */ }
      })
    }
  }, [tripId, enabled])

  useEffect(() => { void reload() }, [reload])

  return { docs, fromCache, loading, reload }
}
