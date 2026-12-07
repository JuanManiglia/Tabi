import { openDatabaseSync } from 'expo-sqlite'
import type { DeadOp, Op, Snapshot } from '@/lib/sync'

export type TripState = { snapshot: Snapshot; outbox: Op[]; dead: DeadOp[]; fetchedAt: number }

// Apertura síncrona: el primer pintado no necesita await.
const db = openDatabaseSync('tabi.db')
db.execSync(`CREATE TABLE IF NOT EXISTS trip_state (
  trip_id TEXT PRIMARY KEY,
  snapshot_json TEXT NOT NULL,
  outbox_json TEXT NOT NULL,
  dead_json TEXT NOT NULL,
  fetched_at INTEGER NOT NULL
)`)

type Row = { snapshot_json: string; outbox_json: string; dead_json: string; fetched_at: number }

// JSON corrupto o forma inesperada: se trata como "sin estado", nunca se lanza a la UI.
export function loadTripState(tripId: string): TripState | null {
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

// Una sola fila por viaje: el upsert es atómico.
export function saveTripState(tripId: string, state: TripState): void {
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
