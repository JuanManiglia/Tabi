import AsyncStorage from '@react-native-async-storage/async-storage'
import type { SQLiteDatabase } from 'expo-sqlite'
import type { DeadOp, Op, Snapshot, TripState } from '@/lib/sync'

// Apertura síncrona: el primer pintado no necesita await.
// En Expo Go el módulo nativo de SQLite a veces no está al recargar la app sin
// cerrarla; la carga va protegida para que eso no tumbe el arranque.
function openDb(): SQLiteDatabase | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const sqlite = require('expo-sqlite') as typeof import('expo-sqlite')
    const opened = sqlite.openDatabaseSync('tabi.db')
    opened.execSync(`CREATE TABLE IF NOT EXISTS trip_state (
      trip_id TEXT PRIMARY KEY,
      snapshot_json TEXT NOT NULL,
      outbox_json TEXT NOT NULL,
      dead_json TEXT NOT NULL,
      fetched_at INTEGER NOT NULL
    )`)
    return opened
  } catch (e) {
    console.warn('SQLite no disponible; se usa el almacén de reserva', e)
    return null
  }
}

const db = openDb()

// Reserva sin SQLite: memoria, con copia en AsyncStorage para no perder la cola
// de cambios. Hasta que termina de leerse, un viaje se ve como "sin estado" y
// se descarga del servidor.
const FALLBACK_PREFIX = 'tabi.trip_state.'
const memory = new Map<string, TripState>()
if (!db) {
  void (async () => {
    try {
      const keys = (await AsyncStorage.getAllKeys()).filter(k => k.startsWith(FALLBACK_PREFIX))
      const pairs = await AsyncStorage.multiGet(keys)
      for (const [key, raw] of pairs) {
        const id = key.slice(FALLBACK_PREFIX.length)
        if (raw && !memory.has(id)) memory.set(id, JSON.parse(raw) as TripState)
      }
    } catch { /* sin reserva guardada */ }
  })()
}

type Row = { snapshot_json: string; outbox_json: string; dead_json: string; fetched_at: number }

// JSON corrupto o forma inesperada: se trata como "sin estado", nunca se lanza a la UI.
export function loadTripState(tripId: string): TripState | null {
  if (!db) return memory.get(tripId) ?? null
  try {
    const r = db.getFirstSync<Row>(
      'SELECT snapshot_json, outbox_json, dead_json, fetched_at FROM trip_state WHERE trip_id = ?',
      [tripId],
    )
    if (!r) return null
    const snapshot = JSON.parse(r.snapshot_json) as Snapshot
    const outbox = JSON.parse(r.outbox_json) as Op[]
    const dead = JSON.parse(r.dead_json) as DeadOp[]
    if (!Array.isArray(snapshot?.places) || !Array.isArray(snapshot?.trip_days)) return null
    if (!Array.isArray(outbox) || !Array.isArray(dead)) return null
    return { snapshot, outbox, dead, fetchedAt: Number(r.fetched_at) || 0 }
  } catch (e) {
    console.warn('loadTripState', e)
    return null
  }
}

// Borra los viajes guardados salvo el indicado (la demo). Para el cierre de sesión.
export async function clearTripStates(keepId: string): Promise<void> {
  for (const id of [...memory.keys()]) if (id !== keepId) memory.delete(id)
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter(k => k.startsWith(FALLBACK_PREFIX) && k !== FALLBACK_PREFIX + keepId)
    if (keys.length) await AsyncStorage.multiRemove(keys)
  } catch { /* sin reserva guardada */ }
  if (!db) return
  try {
    db.runSync('DELETE FROM trip_state WHERE trip_id != ?', [keepId])
  } catch (e) {
    console.warn('clearTripStates', e)
  }
}

// Borra lo guardado de un solo viaje (al eliminarlo).
export function deleteTripState(tripId: string): void {
  memory.delete(tripId)
  AsyncStorage.removeItem(FALLBACK_PREFIX + tripId).catch(() => { /* sin reserva guardada */ })
  if (!db) return
  try {
    db.runSync('DELETE FROM trip_state WHERE trip_id = ?', [tripId])
  } catch (e) {
    console.warn('deleteTripState', e)
  }
}

// Cambios sin enviar guardados en el móvil, sumando todos los viajes salvo el indicado.
export function countPendingOps(keepId: string): number {
  const size = (raw: string): number => {
    try { const ops = JSON.parse(raw) as unknown; return Array.isArray(ops) ? ops.length : 0 } catch { return 0 }
  }
  if (!db) {
    let n = 0
    memory.forEach((state, id) => { if (id !== keepId) n += state.outbox.length })
    return n
  }
  try {
    const rows = db.getAllSync<{ outbox_json: string }>('SELECT outbox_json FROM trip_state WHERE trip_id != ?', [keepId])
    return rows.reduce((n, r) => n + size(r.outbox_json), 0)
  } catch {
    return 0
  }
}

// Una sola fila por viaje: el upsert es atómico.
export function saveTripState(tripId: string, state: TripState): void {
  if (!db) {
    memory.set(tripId, state)
    AsyncStorage.setItem(FALLBACK_PREFIX + tripId, JSON.stringify(state)).catch(() => { /* solo memoria */ })
    return
  }
  try {
    db.runSync(
      `INSERT INTO trip_state (trip_id, snapshot_json, outbox_json, dead_json, fetched_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(trip_id) DO UPDATE SET
         snapshot_json = excluded.snapshot_json,
         outbox_json = excluded.outbox_json,
         dead_json = excluded.dead_json,
         fetched_at = excluded.fetched_at`,
      [tripId, JSON.stringify(state.snapshot), JSON.stringify(state.outbox), JSON.stringify(state.dead), state.fetchedAt],
    )
  } catch (e) {
    console.warn('saveTripState', e)
  }
}
