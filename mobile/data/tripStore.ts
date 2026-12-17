import { useSyncExternalStore } from 'react'
import { createTripStore } from '@/lib/sync'
import type { NewOp, Sender, Snapshot, StoreDeps, TripView } from '@/lib/sync'
import { clearTripStates, countPendingOps, loadTripState, saveTripState } from './db'

export type { NewOp, TripView }

export const DEMO_TRIP_ID = 'demo-kioto'
// Borradores creados en el móvil sin cuenta: viven solo aquí hasta que se suben.
export const DRAFT_PREFIX = 'draft-'
export const isDraftTrip = (tripId: string) => tripId.startsWith(DRAFT_PREFIX)

// La lógica vive en lib/sync/store.ts (pura y con tests); aquí se cablean dos
// almacenes con SQLite: el de la demo (servidor falso) y el real (Supabase).
function makeDeps(): StoreDeps {
  return {
    load: loadTripState,
    save: saveTripState,
    send: async () => ({ ok: false, retry: true, reason: 'sin sender' }),
    pull: async () => null,
    seed: () => ({ places: [], trip_days: [] }),
    now: Date.now,
  }
}

type Wiring = { send: Sender; pull: (tripId: string) => Promise<Snapshot | null>; seed: (tripId: string) => Snapshot }

const demoDeps = makeDeps()
const remoteDeps = makeDeps()
const draftDeps = makeDeps()
const demoStore = createTripStore(demoDeps)
const remoteStore = createTripStore(remoteDeps)
const draftStore = createTripStore(draftDeps)

export function configureDemo(w: Wiring) { Object.assign(demoDeps, w) }
export function configureRemote(w: Wiring) { Object.assign(remoteDeps, w) }
export function configureDraft(w: Wiring) { Object.assign(draftDeps, w) }

const storeFor = (tripId: string) => (tripId === DEMO_TRIP_ID ? demoStore : isDraftTrip(tripId) ? draftStore : remoteStore)
// Tras escribir un borrador en disco: se suelta lo que hubiera en memoria para leerlo de nuevo.
export const resetDrafts = () => draftStore.clear()

// Viajes reales tocados en esta sesión: son los que se vacían al volver la red.
const loadedReal = new Set<string>()
function track(tripId: string) {
  if (tripId !== DEMO_TRIP_ID && !isDraftTrip(tripId)) loadedReal.add(tripId)
}
export const loadedRealTrips = () => [...loadedReal]

// Estado de red compartido; la demo tiene además su interruptor propio.
export const isOnline = () => remoteStore.isOnline()
export function setOnline(value: boolean) {
  remoteStore.setOnline(value)
  demoStore.setOnline(value)
}
export const setDemoOnline = (value: boolean) => demoStore.setOnline(value)

// Última edición hecha en este móvil: sirve para no avisar de cambios propios.
const lastEdit = new Map<string, number>()
export const lastLocalEdit = (tripId: string) => lastEdit.get(tripId) ?? 0

export function mutate(tripId: string, op: NewOp) {
  track(tripId)
  lastEdit.set(tripId, Date.now())
  storeFor(tripId).mutate(tripId, op)
}
export function flush(tripId: string) {
  track(tripId)
  return storeFor(tripId).flush(tripId)
}
export function refresh(tripId: string) {
  track(tripId)
  return storeFor(tripId).refresh(tripId)
}

// Cambios de viajes reales que aún no han llegado al servidor.
export const pendingRealOps = () => countPendingOps(DEMO_TRIP_ID)

// Intenta enviar lo pendiente de los viajes abiertos en esta sesión, con tope de tiempo.
export async function flushRealTrips(): Promise<void> {
  const ids = [...loadedReal].filter(id => remoteStore.pendingCount(id) > 0)
  if (ids.length === 0 || !remoteStore.isOnline()) return
  await Promise.race([
    Promise.allSettled(ids.map(id => remoteStore.flush(id))),
    new Promise(resolve => setTimeout(resolve, 4000)),
  ])
}

// Cierre de sesión: envía lo que pueda y borra los viajes reales de memoria y
// disco. La demo se queda.
export async function clearRealTrips(): Promise<void> {
  await flushRealTrips()
  loadedReal.clear()
  remoteStore.clear()
  await clearTripStates(DEMO_TRIP_ID)
}

export function useTrip(tripId: string): TripView {
  const store = storeFor(tripId)
  track(tripId)
  return useSyncExternalStore(store.subscribe, () => store.getView(tripId))
}
