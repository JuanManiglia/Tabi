import AsyncStorage from '@react-native-async-storage/async-storage'
import NetInfo from '@react-native-community/netinfo'
import { classifyError } from '@/lib/sync'
import type { Op, Row, Sender, SendResult, Snapshot } from '@/lib/sync'
import { deleteTripState } from './db'
import { supabase } from './supabase'
import { configureRemote, flush, isDraftTrip, isOnline, loadedRealTrips, refresh, setOnline } from './tripStore'

export type TripSummary = { id: string; title: string; start_date: string | null; end_date: string | null; cover_url?: string | null }

const TRIPS_KEY = 'tabi.trips.v1'

type PgError = { code?: string; message?: string } | null

// status 0 = fallo de red (fetch): cuenta como "sin status" y se reintenta.
function fail(status: number | undefined, error: PgError): SendResult {
  const c = classifyError({ status: status ? status : undefined, code: error?.code, message: error?.message })
  return { ok: false, ...c }
}

const send: Sender = async (op: Op) => {
  if (!supabase) return { ok: false, retry: true, reason: 'sin sesión' }
  if (!isOnline()) return { ok: false, retry: true, reason: 'sin red' }
  try {
    const { data } = await supabase.auth.getSession()
    if (!data.session) return { ok: false, retry: true, reason: 'sin sesión' }

    if (op.kind === 'update') {
      const res = await supabase.from(op.table).update(op.patch).eq('id', op.rowId).select('id')
      if (res.error) return fail(res.status, res.error)
      if (!res.data || res.data.length === 0) return { ok: false, retry: false, reason: 'sin permiso o fila borrada' }
      return { ok: true }
    }
    if (op.kind === 'insert') {
      // Idempotente: la op puede reenviarse tras un cierre a mitad de envío.
      const res = await supabase.from(op.table).upsert(op.row, { onConflict: 'id' })
      if (res.error) return fail(res.status, res.error)
      return { ok: true }
    }
    const res = await supabase.from(op.table).delete().eq('id', op.rowId)
    if (res.error) return fail(res.status, res.error)
    return { ok: true }
  } catch (e) {
    return { ok: false, retry: true, reason: e instanceof Error ? e.message : String(e) }
  }
}

async function pull(tripId: string): Promise<Snapshot | null> {
  if (!supabase) return null
  try {
    // Siempre '*': una columna que falte en producción no debe romper la descarga.
    const [days, places, trip] = await Promise.all([
      supabase.from('trip_days').select('*').eq('trip_id', tripId).order('day_number'),
      supabase.from('places').select('*').eq('trip_id', tripId).order('sort_order'),
      supabase.from('trips').select('day_start_min').eq('id', tripId).maybeSingle(),
    ])
    if (days.error || places.error) return null
    // La hora de salida del viaje viaja en cada día (no es columna de trip_days):
    // así queda guardada sin red junto al resto. Si falla, se usa la de por defecto.
    const tripStart = (trip.data as { day_start_min?: unknown } | null)?.day_start_min
    const dayRows = ((days.data ?? []) as Row[]).map(d => (typeof tripStart === 'number' ? { ...d, trip_start_min: tripStart } : d))
    return { trip_days: dayRows, places: (places.data ?? []) as Row[] }
  } catch {
    return null
  }
}

let openTripId: string | null = null

// Escucha cambios de `places` del viaje (mismo filtro que la web) y refresca con debounce.
// Un solo canal por viaje, compartido: varias pantallas del mismo viaje pueden
// estar montadas a la vez (Hoy bajo la ficha, el mapa encima) y Supabase no deja
// añadir escuchas a un canal ya suscrito.
const watchers = new Map<string, { count: number; stop: () => void }>()

// Escuchas extra de `trip_live` (las registra live.ts). Viven aquí y no al revés
// para que remote.ts no importe live.ts.
const liveListeners = new Set<(tripId: string) => void>()
export function onTripLiveChange(fn: (tripId: string) => void): () => void {
  liveListeners.add(fn)
  return () => { liveListeners.delete(fn) }
}

// Cada canal lleva un número propio: Supabase devuelve el canal antiguo si se pide
// el mismo nombre mientras aún se está cerrando (al pasar de Hoy al mapa, o al
// recargar en desarrollo), y a ese ya no se le pueden añadir escuchas.
let channelSeq = 0

export function subscribeTrip(tripId: string): () => void {
  // Un borrador local no existe en el servidor: no hay nada que escuchar.
  if (!supabase || isDraftTrip(tripId)) return () => {}
  const client = supabase
  openTripId = tripId
  let entry = watchers.get(tripId)
  if (!entry) {
    let timer: ReturnType<typeof setTimeout> | null = null
    const seq = `${Date.now().toString(36)}${++channelSeq}`
    const channel = client
      .channel(`trip-places-${tripId}-${seq}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'places', filter: `trip_id=eq.${tripId}` }, () => {
        if (timer) clearTimeout(timer)
        timer = setTimeout(() => { void refresh(tripId) }, 300)
      })
      .subscribe()
    // Quién guía al grupo: canal aparte. Si la tabla aún no está publicada en
    // Realtime, el servidor rechaza el canal entero, y eso no debe llevarse por
    // delante los cambios de `places`.
    const liveChannel = client
      .channel(`trip-live-${tripId}-${seq}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trip_live', filter: `trip_id=eq.${tripId}` }, () => {
        liveListeners.forEach(fn => fn(tripId))
      })
      .subscribe()
    entry = {
      count: 0,
      stop: () => {
        if (timer) clearTimeout(timer)
        void client.removeChannel(channel)
        void client.removeChannel(liveChannel)
      },
    }
    watchers.set(tripId, entry)
  }
  entry.count++
  const mine = entry
  let released = false
  return () => {
    if (released) return
    released = true
    mine.count--
    if (mine.count > 0) return
    if (watchers.get(tripId) === mine) watchers.delete(tripId)
    if (openTripId === tripId) openTripId = null
    mine.stop()
  }
}

async function readCache(): Promise<TripSummary[]> {
  try {
    const raw = await AsyncStorage.getItem(TRIPS_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed as TripSummary[] : []
  } catch {
    return []
  }
}

// Resumen de un viaje desde la lista guardada (título, fechas, portada), sin red.
export async function getTripSummary(tripId: string): Promise<TripSummary | null> {
  return (await readCache()).find(trip => trip.id === tripId) ?? null
}

export async function clearTripsCache(): Promise<void> {
  try { await AsyncStorage.removeItem(TRIPS_KEY) } catch { /* sin caché */ }
}

export async function listTrips(): Promise<{ trips: TripSummary[]; fromCache: boolean }> {
  if (supabase && isOnline()) {
    try {
      const { data, error } = await supabase
        .from('trips')
        .select('id, title, start_date, end_date, cover_url')
        .order('start_date', { ascending: false })
      if (!error && data) {
        const trips = data as TripSummary[]
        try { await AsyncStorage.setItem(TRIPS_KEY, JSON.stringify(trips)) } catch { /* sin caché */ }
        return { trips, fromCache: false }
      }
    } catch { /* cae a la caché */ }
  }
  return { trips: await readCache(), fromCache: true }
}

export type DeleteTripResult = 'ok' | 'offline' | 'forbidden' | 'error'

// Elimina un viaje del servidor, con todo lo que cuelga de él (días, paradas,
// reservas, gastos: se van en cascada). Solo puede quien lo creó: para los demás
// el servidor no borra nada y no da error, así que se mira cuántas filas cayeron.
export async function deleteTrip(tripId: string): Promise<DeleteTripResult> {
  if (!supabase || !isOnline()) return 'offline'
  try {
    const res = await supabase.from('trips').delete().eq('id', tripId).select('id')
    if (res.error) return res.status === 0 ? 'offline' : 'error'
    if (!res.data || res.data.length === 0) return 'forbidden'
    deleteTripState(tripId)
    try {
      await AsyncStorage.setItem(TRIPS_KEY, JSON.stringify((await readCache()).filter(trip => trip.id !== tripId)))
    } catch { /* sin caché */ }
    return 'ok'
  } catch {
    return 'offline'
  }
}

let installed = false

export function installRemote() {
  if (installed) return
  installed = true
  configureRemote({ send, pull, seed: () => ({ places: [], trip_days: [] }) })

  NetInfo.addEventListener(state => {
    const on = state.isConnected !== false
    const was = isOnline()
    setOnline(on)
    if (on && !was) {
      loadedRealTrips().forEach(id => { void flush(id) })
      if (openTripId) void refresh(openTripId)
    }
  })
}
