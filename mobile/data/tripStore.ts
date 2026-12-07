import { useSyncExternalStore } from 'react'
import { applyOutbox, drain, enqueue } from '@/lib/sync'
import type { DeadOp, Op, Sender, Snapshot } from '@/lib/sync'
import { loadTripState, saveTripState } from './db'

export type TripView = { view: Snapshot; pending: number; dead: DeadOp[]; online: boolean }
type DistributiveOmit<T, K extends keyof any> = T extends unknown ? Omit<T, K> : never
export type NewOp = DistributiveOmit<Op, 'opId' | 'createdAt'>

type Entry = {
  snapshot: Snapshot
  /** Ops que se están enviando ahora mismo. Se apartan de `outbox` para que un
   *  cambio nuevo no se fusione con una op que quizá ya llegó al servidor. */
  inflight: Op[]
  outbox: Op[]
  dead: DeadOp[]
  fetchedAt: number
  flushing: boolean
  cached: TripView | null
}

const entries = new Map<string, Entry>()
const listeners = new Set<() => void>()
let counter = 0
let online = true
let sender: Sender = async () => ({ ok: false, retry: true, reason: 'sin sender' })
let seed: (tripId: string) => Snapshot = () => ({ places: [], trip_days: [] })
let pull: (tripId: string) => Promise<Snapshot | null> = async () => null

export function setSender(s: Sender) { sender = s }
export function setSeed(s: (tripId: string) => Snapshot) { seed = s }
export function setPull(p: (tripId: string) => Promise<Snapshot | null>) { pull = p }
export function isOnline() { return online }

export function setOnline(value: boolean) {
  if (online === value) return
  online = value
  for (const e of entries.values()) e.cached = null
  emit()
}

function emit() { listeners.forEach(l => l()) }

function subscribe(l: () => void) {
  listeners.add(l)
  return () => { listeners.delete(l) }
}

// Carga perezosa: SQLite si hay estado guardado, si no el seed (que se guarda).
function ensure(tripId: string): Entry {
  let e = entries.get(tripId)
  if (e) return e
  const saved = loadTripState(tripId)
  e = {
    snapshot: saved?.snapshot ?? seed(tripId),
    inflight: [],
    outbox: saved?.outbox ?? [],
    dead: saved?.dead ?? [],
    fetchedAt: saved?.fetchedAt ?? Date.now(),
    flushing: false,
    cached: null,
  }
  entries.set(tripId, e)
  if (!saved) persist(tripId, e)
  return e
}

// Todo lo no confirmado, en orden: lo que está en vuelo y lo encolado después.
function pendingOps(e: Entry): Op[] {
  return e.inflight.length ? [...e.inflight, ...e.outbox] : e.outbox
}

function persist(tripId: string, e: Entry) {
  // Ops que apuntan a una fila que ya no existe pasan a muertas
  const { orphaned } = applyOutbox(e.snapshot, pendingOps(e))
  if (orphaned.length) {
    const ids = new Set(orphaned.map(o => o.opId))
    const now = Date.now()
    // Las que están en vuelo no se tocan: su resultado lo decide el envío.
    const dropped = e.outbox.filter(o => ids.has(o.opId))
    if (dropped.length) {
      e.outbox = e.outbox.filter(o => !ids.has(o.opId))
      e.dead = [...e.dead, ...dropped.map(op => ({ op, reason: 'la fila ya no existe', failedAt: now }))]
    }
  }
  // Se guarda también lo que está en vuelo: si la app muere a mitad de envío se
  // reenvía al abrir, así que el envío real tiene que ser idempotente.
  saveTripState(tripId, { snapshot: e.snapshot, outbox: pendingOps(e), dead: e.dead, fetchedAt: e.fetchedAt })
}

function commit(tripId: string, e: Entry) {
  persist(tripId, e)
  e.cached = null
  emit()
}

function getView(tripId: string): TripView {
  const e = ensure(tripId)
  if (!e.cached) {
    const ops = pendingOps(e)
    e.cached = { view: applyOutbox(e.snapshot, ops).view, pending: ops.length, dead: e.dead, online }
  }
  return e.cached
}

export function useTrip(tripId: string): TripView {
  return useSyncExternalStore(subscribe, () => getView(tripId))
}

export function mutate(tripId: string, partial: NewOp) {
  const e = ensure(tripId)
  const op = { ...partial, opId: `${Date.now()}-${counter++}`, createdAt: Date.now() } as Op
  e.outbox = enqueue(e.outbox, op)
  commit(tripId, e)
  void flush(tripId)
}

export async function flush(tripId: string): Promise<void> {
  const e = ensure(tripId)
  if (e.flushing) return
  e.flushing = true
  try {
    while (e.outbox.length > 0) {
      // Lo que se envía se aparta; lo que llegue mientras tanto se encola aparte.
      e.inflight = e.outbox
      e.outbox = []
      const res = await drain(e.inflight, sender, Date.now)
      // Lo no enviado vuelve delante, y lo nuevo se fusiona encima con las reglas
      // de siempre (un borrado sobre un alta que no salió cancela los dos).
      e.outbox = e.outbox.reduce(enqueue, res.remaining)
      e.inflight = []
      if (res.dead.length) e.dead = [...e.dead, ...res.dead]
      if (res.sent.length > 0) {
        // Lo confirmado pasa a la copia local ya, por si el refetch falla o tarda:
        // sin esto el cambio desaparecería de la pantalla hasta la siguiente descarga.
        e.snapshot = applyOutbox(e.snapshot, res.sent).view
        try {
          const fresh = await pull(tripId)
          if (fresh) { e.snapshot = fresh; e.fetchedAt = Date.now() }
        } catch { /* sin refetch: se queda el snapshot anterior */ }
      }
      commit(tripId, e)
      if (res.remaining.length > 0) break
    }
  } finally {
    if (e.inflight.length) { e.outbox = e.outbox.reduce(enqueue, e.inflight); e.inflight = [] }
    e.flushing = false
  }
}
