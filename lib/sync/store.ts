import { drain } from './drain'
import type { Sender } from './drain'
import { enqueue } from './outbox'
import { applyOutbox } from './overlay'
import type { DeadOp, Op, Snapshot } from './types'

export type TripState = { snapshot: Snapshot; outbox: Op[]; dead: DeadOp[]; fetchedAt: number }
export type TripView = { view: Snapshot; pending: number; dead: DeadOp[]; online: boolean }
type DistributiveOmit<T, K extends keyof any> = T extends unknown ? Omit<T, K> : never
export type NewOp = DistributiveOmit<Op, 'opId' | 'createdAt'>

export type StoreDeps = {
  load: (tripId: string) => TripState | null
  save: (tripId: string, state: TripState) => void
  send: Sender
  pull: (tripId: string) => Promise<Snapshot | null>
  seed: (tripId: string) => Snapshot
  now: () => number
}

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

// Almacén de un viaje con cola offline. Puro: todo lo externo entra por `deps`,
// que se lee en cada llamada (el llamador puede cambiar deps.send/pull/seed).
export function createTripStore(deps: StoreDeps) {
  const entries = new Map<string, Entry>()
  const listeners = new Set<() => void>()
  let counter = 0
  let online = true

  function emit() { listeners.forEach(l => l()) }

  function subscribe(l: () => void) {
    listeners.add(l)
    return () => { listeners.delete(l) }
  }

  function isOnline() { return online }

  function setOnline(value: boolean) {
    if (online === value) return
    online = value
    entries.forEach(e => { e.cached = null })
    emit()
  }

  // Carga perezosa: el estado guardado si lo hay, si no el seed (que se guarda).
  function ensure(tripId: string): Entry {
    let e = entries.get(tripId)
    if (e) return e
    const saved = deps.load(tripId)
    e = {
      snapshot: saved?.snapshot ?? deps.seed(tripId),
      inflight: [],
      outbox: saved?.outbox ?? [],
      dead: saved?.dead ?? [],
      fetchedAt: saved?.fetchedAt ?? deps.now(),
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
      const now = deps.now()
      // Las que están en vuelo no se tocan: su resultado lo decide el envío.
      const dropped = e.outbox.filter(o => ids.has(o.opId))
      if (dropped.length) {
        e.outbox = e.outbox.filter(o => !ids.has(o.opId))
        e.dead = [...e.dead, ...dropped.map(op => ({ op, reason: 'la fila ya no existe', failedAt: now }))]
      }
    }
    // Se guarda también lo que está en vuelo: si la app muere a mitad de envío se
    // reenvía al abrir, así que el envío real tiene que ser idempotente.
    deps.save(tripId, { snapshot: e.snapshot, outbox: pendingOps(e), dead: e.dead, fetchedAt: e.fetchedAt })
  }

  function commit(tripId: string, e: Entry) {
    // Tras clear(), un envío que seguía en marcha no debe volver a guardar nada.
    if (entries.get(tripId) !== e) return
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

  function mutate(tripId: string, partial: NewOp) {
    const e = ensure(tripId)
    const t = deps.now()
    const op = { ...partial, opId: `${t}-${counter++}`, createdAt: t } as Op
    e.outbox = enqueue(e.outbox, op)
    commit(tripId, e)
    void flush(tripId)
  }

  async function flush(tripId: string): Promise<void> {
    const e = ensure(tripId)
    if (e.flushing) return
    e.flushing = true
    try {
      while (e.outbox.length > 0) {
        // Lo que se envía se aparta; lo que llegue mientras tanto se encola aparte.
        e.inflight = e.outbox
        e.outbox = []
        const res = await drain(e.inflight, deps.send, deps.now)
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
            const fresh = await deps.pull(tripId)
            if (fresh) { e.snapshot = fresh; e.fetchedAt = deps.now() }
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

  // Descarga y reemplaza el snapshot; la cola pendiente sigue encima. Si hay un
  // flush en marcha al volver la descarga se descarta: el flush hace la suya.
  async function refresh(tripId: string): Promise<void> {
    const e = ensure(tripId)
    let fresh: Snapshot | null
    try {
      fresh = await deps.pull(tripId)
    } catch {
      return
    }
    if (!fresh || e.flushing) return
    e.snapshot = fresh
    e.fetchedAt = deps.now()
    commit(tripId, e)
  }

  // Cambios aún sin confirmar de un viaje ya cargado (0 si no se ha abierto).
  function pendingCount(tripId: string): number {
    const e = entries.get(tripId)
    return e ? pendingOps(e).length : 0
  }

  // Olvida todo lo cargado en memoria (cierre de sesión). Lo guardado en disco
  // lo borra quien llama; lo que estuviera enviándose ya no se vuelve a guardar.
  function clear() {
    entries.clear()
    emit()
  }

  return { subscribe, getView, mutate, flush, refresh, setOnline, isOnline, pendingCount, clear }
}
