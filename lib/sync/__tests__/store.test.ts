import { describe, expect, it, vi } from 'vitest'
import { createTripStore, type StoreDeps, type TripState } from '../store'
import type { SendResult } from '../drain'
import type { Op, Snapshot } from '../types'

const T = 't1'
const snap = (): Snapshot => ({
  places: [{ id: 'p1', name: 'A' }, { id: 'p2', name: 'B' }],
  trip_days: [],
})
const upd = (opId: string, rowId: string, patch: Record<string, unknown>): Op =>
  ({ opId, table: 'places', rowId, kind: 'update', patch, createdAt: 1 })
const names = (s: Snapshot) => s.places.map(p => p.id).sort()
const tick = () => new Promise<void>(r => setTimeout(r, 0))

// Entorno: almacenamiento en memoria que clona (detecta referencias compartidas),
// sender controlable con promesas diferidas y reloj falso.
function makeEnv(storage = new Map<string, TripState>()) {
  let clock = 1000
  const calls: Op[] = []
  const waiting: Array<(r: SendResult) => void> = []
  const env = {
    storage,
    calls,
    hold: false,
    auto: { ok: true } as SendResult | ((op: Op) => SendResult),
    pullResult: null as Snapshot | null,
    pullCalls: 0,
    seed: vi.fn((_id: string) => snap()),
    advance: (ms: number) => { clock += ms },
    // Resuelve el envío retenido número i
    release: (i: number, r: SendResult = { ok: true }) => waiting[i](r),
  }
  const deps: StoreDeps = {
    load: id => { const s = storage.get(id); return s ? structuredClone(s) : null },
    save: (id, s) => { storage.set(id, structuredClone(s)) },
    send: op => {
      calls.push(op)
      if (env.hold) return new Promise<SendResult>(res => { waiting.push(res) })
      return Promise.resolve(typeof env.auto === 'function' ? env.auto(op) : env.auto)
    },
    pull: async () => { env.pullCalls++; return env.pullResult },
    seed: id => env.seed(id),
    now: () => clock,
  }
  const store = createTripStore(deps)
  return { ...env, env, deps, store }
}

const offline = { ok: false, retry: true, reason: 'sin red' } as const

describe('createTripStore', () => {
  it('sin nada guardado usa el seed y lo guarda; un reinicio carga lo guardado', () => {
    const a = makeEnv()
    expect(a.store.getView(T).view).toEqual(snap())
    expect(a.env.seed).toHaveBeenCalledTimes(1)
    expect(a.storage.get(T)?.snapshot).toEqual(snap())

    const b = makeEnv(a.storage)
    expect(b.store.getView(T).view).toEqual(snap())
    expect(b.env.seed).not.toHaveBeenCalled()
  })

  it('getView es estable hasta que algo cambia', async () => {
    const { store, env } = makeEnv()
    env.auto = offline
    const v0 = store.getView(T)
    expect(store.getView(T)).toBe(v0)

    store.mutate(T, { table: 'places', rowId: 'p1', kind: 'update', patch: { name: 'X' } })
    const v1 = store.getView(T)
    expect(v1).not.toBe(v0)
    await tick()
    const v2 = store.getView(T) // el flush fallido también confirma
    expect(v2).not.toBe(v1)
    expect(store.getView(T)).toBe(v2)

    store.setOnline(false)
    const v3 = store.getView(T)
    expect(v3).not.toBe(v2)
    expect(v3.online).toBe(false)

    env.pullResult = snap()
    await store.refresh(T)
    expect(store.getView(T)).not.toBe(v3)
  })

  it('un flush completado produce una vista nueva', async () => {
    const { store, env } = makeEnv()
    env.hold = true
    store.mutate(T, { table: 'places', rowId: 'p1', kind: 'update', patch: { name: 'X' } })
    const v = store.getView(T)
    env.release(0)
    await tick()
    const after = store.getView(T)
    expect(after).not.toBe(v)
    expect(after.pending).toBe(0)
  })

  it('mutate sin conexión: la op queda pendiente, se guarda, sobrevive al reinicio y se ve', async () => {
    const a = makeEnv()
    a.env.auto = offline
    a.store.mutate(T, { table: 'places', rowId: 'p1', kind: 'update', patch: { name: 'X' } })
    await tick()
    const v = a.store.getView(T)
    expect(v.pending).toBe(1)
    expect(v.view.places.find(p => p.id === 'p1')?.name).toBe('X')
    expect(a.storage.get(T)?.outbox).toHaveLength(1)

    const b = makeEnv(a.storage)
    const vb = b.store.getView(T)
    expect(vb.pending).toBe(1)
    expect(vb.view.places.find(p => p.id === 'p1')?.name).toBe('X')
  })

  it('flush correcto: pending a 0 y el cambio queda en el snapshot aunque pull devuelva null', async () => {
    const { store, storage } = makeEnv()
    store.mutate(T, { table: 'places', rowId: 'p1', kind: 'update', patch: { name: 'X' } })
    await tick()
    const v = store.getView(T)
    expect(v.pending).toBe(0)
    expect(v.view.places.find(p => p.id === 'p1')?.name).toBe('X')
    expect(storage.get(T)?.snapshot.places.find(p => p.id === 'p1')?.name).toBe('X')
    expect(storage.get(T)?.outbox).toEqual([])
  })

  it('flush correcto: si pull devuelve un snapshot, ese gana', async () => {
    const { store, env } = makeEnv()
    env.pullResult = { places: [{ id: 'p1', name: 'del servidor' }], trip_days: [] }
    store.mutate(T, { table: 'places', rowId: 'p1', kind: 'update', patch: { name: 'X' } })
    await tick()
    const v = store.getView(T)
    expect(v.pending).toBe(0)
    expect(v.view.places).toEqual([{ id: 'p1', name: 'del servidor' }])
  })

  it('un update que llega con otro ya enviado en vuelo no se pierde', async () => {
    const { store, env, calls } = makeEnv()
    env.hold = true
    store.mutate(T, { table: 'places', rowId: 'p1', kind: 'update', patch: { name: 'X' } })
    expect(calls).toHaveLength(1)
    store.mutate(T, { table: 'places', rowId: 'p1', kind: 'update', patch: { note: 'N' } })
    expect(store.getView(T).pending).toBe(2)
    env.release(0)
    await tick()
    expect(calls).toHaveLength(2)
    expect(calls[1]).toMatchObject({ kind: 'update', patch: { note: 'N' } })
    env.release(1)
    await tick()
    const v = store.getView(T)
    expect(v.pending).toBe(0)
    expect(v.view.places.find(p => p.id === 'p1')).toEqual({ id: 'p1', name: 'X', note: 'N' })
  })

  it('un delete tras un insert ya enviado llega al sender como delete (no se cancela)', async () => {
    const { store, env, calls } = makeEnv()
    env.hold = true
    store.mutate(T, { table: 'places', rowId: 'p9', kind: 'insert', row: { id: 'p9', name: 'Nuevo' } })
    store.mutate(T, { table: 'places', rowId: 'p9', kind: 'delete' })
    expect(store.getView(T).pending).toBe(2)
    env.release(0)
    await tick()
    expect(calls.map(c => c.kind)).toEqual(['insert', 'delete'])
    env.release(1)
    await tick()
    const v = store.getView(T)
    expect(v.pending).toBe(0)
    expect(names(v.view)).toEqual(['p1', 'p2'])
  })

  it('un cambio que llega con una op aún no enviada (fallo con retry) se fusiona con ella', async () => {
    const { store, env, calls } = makeEnv()
    env.hold = true
    store.mutate(T, { table: 'places', rowId: 'p9', kind: 'insert', row: { id: 'p9' } })
    store.mutate(T, { table: 'places', rowId: 'p9', kind: 'delete' })
    env.release(0, offline)
    await tick()
    expect(calls).toHaveLength(1)
    const v = store.getView(T)
    expect(v.pending).toBe(0)
    expect(names(v.view)).toEqual(['p1', 'p2'])
    expect(store.getView(T).dead).toEqual([])
  })

  it('dos flush concurrentes envían cada op una sola vez', async () => {
    const storage = new Map<string, TripState>()
    storage.set(T, { snapshot: snap(), outbox: [upd('a', 'p1', { name: 'X' }), upd('b', 'p2', { name: 'Y' })], dead: [], fetchedAt: 1 })
    const { store, calls } = makeEnv(storage)
    await Promise.all([store.flush(T), store.flush(T)])
    expect(calls.map(c => c.opId)).toEqual(['a', 'b'])
    expect(store.getView(T).pending).toBe(0)
  })

  it('el estado guardado a mitad de envío incluye las ops en vuelo (simula un cierre brusco)', () => {
    const a = makeEnv()
    a.env.hold = true
    a.store.mutate(T, { table: 'places', rowId: 'p1', kind: 'update', patch: { name: 'X' } })
    a.store.mutate(T, { table: 'places', rowId: 'p2', kind: 'update', patch: { name: 'Y' } })
    expect(a.env.calls).toHaveLength(1) // la primera sigue sin confirmar

    const b = makeEnv(a.storage)
    const v = b.store.getView(T)
    expect(v.pending).toBe(2)
    expect(a.storage.get(T)?.outbox.map(o => o.rowId)).toEqual(['p1', 'p2'])
  })

  it('un rechazo definitivo va a dead con su motivo y el resto sigue enviándose', async () => {
    const storage = new Map<string, TripState>()
    storage.set(T, { snapshot: snap(), outbox: [upd('a', 'p1', { name: 'X' }), upd('b', 'p2', { name: 'Y' })], dead: [], fetchedAt: 1 })
    const { store, env, calls } = makeEnv(storage)
    env.auto = op => (op.opId === 'a' ? { ok: false, retry: false, reason: '403 prohibido' } : { ok: true })
    env.advance(5)
    await store.flush(T)
    expect(calls.map(c => c.opId)).toEqual(['a', 'b'])
    const v = store.getView(T)
    expect(v.pending).toBe(0)
    expect(v.dead).toHaveLength(1)
    expect(v.dead[0]).toMatchObject({ reason: '403 prohibido', failedAt: 1005 })
    expect(v.dead[0].op.opId).toBe('a')
    expect(v.view.places.find(p => p.id === 'p2')?.name).toBe('Y')
  })

  it('una op huérfana tras un refresh pasa a dead con "la fila ya no existe"', async () => {
    const { store, env } = makeEnv()
    env.auto = offline
    store.mutate(T, { table: 'places', rowId: 'p1', kind: 'update', patch: { name: 'X' } })
    await tick()
    expect(store.getView(T).pending).toBe(1)
    env.pullResult = { places: [{ id: 'p2', name: 'B' }], trip_days: [] }
    await store.refresh(T)
    const v = store.getView(T)
    expect(v.pending).toBe(0)
    expect(v.dead).toHaveLength(1)
    expect(v.dead[0].reason).toBe('la fila ya no existe')
    expect(v.dead[0].op.rowId).toBe('p1')
  })

  it('una op huérfana tras el pull de un flush también pasa a dead', async () => {
    const storage = new Map<string, TripState>()
    storage.set(T, { snapshot: snap(), outbox: [upd('a', 'p1', { name: 'X' }), upd('b', 'p2', { name: 'Y' })], dead: [], fetchedAt: 1 })
    const { store, env } = makeEnv(storage)
    // 'a' sale bien, 'b' falla con retry; el pull ya no trae p2
    env.auto = op => (op.opId === 'a' ? { ok: true } : offline)
    env.pullResult = { places: [{ id: 'p1', name: 'X' }], trip_days: [] }
    await store.flush(T)
    const v = store.getView(T)
    expect(v.pending).toBe(0)
    expect(v.dead.map(d => d.reason)).toEqual(['la fila ya no existe'])
  })

  it('refresh mantiene las ops pendientes encima del snapshot nuevo', async () => {
    const { store, env, storage } = makeEnv()
    env.auto = offline
    store.mutate(T, { table: 'places', rowId: 'p1', kind: 'update', patch: { name: 'X' } })
    await tick()
    env.advance(10)
    env.pullResult = { places: [{ id: 'p1', name: 'S' }, { id: 'p3', name: 'C' }], trip_days: [] }
    await store.refresh(T)
    const v = store.getView(T)
    expect(v.pending).toBe(1)
    expect(v.view.places).toEqual([{ id: 'p1', name: 'X' }, { id: 'p3', name: 'C' }])
    expect(storage.get(T)?.snapshot.places).toHaveLength(2)
    expect(storage.get(T)?.fetchedAt).toBe(1010)
  })

  it('refresh sin snapshot (null) o con error no cambia nada ni lanza', async () => {
    const { store, deps } = makeEnv()
    const v = store.getView(T)
    await store.refresh(T)
    expect(store.getView(T)).toBe(v)
    deps.pull = async () => { throw new Error('caído') }
    await expect(store.refresh(T)).resolves.toBeUndefined()
    expect(store.getView(T)).toBe(v)
  })

  it('refresh durante un flush no pisa el resultado', async () => {
    const { store, env } = makeEnv()
    env.hold = true
    store.mutate(T, { table: 'places', rowId: 'p1', kind: 'update', patch: { name: 'X' } })
    env.pullResult = { places: [{ id: 'p1', name: 'viejo' }, { id: 'zz', name: 'Z' }], trip_days: [] }
    await store.refresh(T)
    expect(env.pullCalls).toBe(1)
    expect(names(store.getView(T).view)).toEqual(['p1', 'p2'])
    env.pullResult = null
    env.release(0)
    await tick()
    const v = store.getView(T)
    expect(env.pullCalls).toBe(2)
    expect(names(v.view)).toEqual(['p1', 'p2'])
    expect(v.view.places.find(p => p.id === 'p1')?.name).toBe('X')
  })

  it('notifica a los suscriptores en cada cambio y la baja funciona', async () => {
    const { store, env } = makeEnv()
    const l = vi.fn()
    const off = store.subscribe(l)
    store.getView(T)
    expect(l).not.toHaveBeenCalled()

    env.auto = offline
    store.mutate(T, { table: 'places', rowId: 'p1', kind: 'update', patch: { name: 'X' } })
    expect(l).toHaveBeenCalledTimes(1)
    await tick() // el flush confirma
    expect(l).toHaveBeenCalledTimes(2)

    store.setOnline(false)
    expect(l).toHaveBeenCalledTimes(3)
    store.setOnline(false) // sin cambio: no avisa
    expect(l).toHaveBeenCalledTimes(3)
    expect(store.isOnline()).toBe(false)

    env.pullResult = snap()
    await store.refresh(T)
    expect(l).toHaveBeenCalledTimes(4)

    off()
    store.setOnline(true)
    expect(l).toHaveBeenCalledTimes(4)
  })

  it('clear olvida lo cargado y un envío que seguía en marcha no vuelve a guardar', async () => {
    const { store, env, storage } = makeEnv()
    env.hold = true
    store.mutate(T, { table: 'places', rowId: 'p1', kind: 'update', patch: { name: 'X' } })
    expect(store.pendingCount(T)).toBe(1)

    const seen = vi.fn()
    store.subscribe(seen)
    store.clear()
    storage.clear() // quien llama borra el disco
    expect(seen).toHaveBeenCalledTimes(1)
    expect(store.pendingCount(T)).toBe(0)

    env.release(0)
    await tick()
    expect(storage.has(T)).toBe(false)
  })
})
