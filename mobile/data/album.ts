import AsyncStorage from '@react-native-async-storage/async-storage'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { mergeEntries, type DishEntry } from '@/lib/album/album'
import { localDateString } from './places'
import { supabase } from './supabase'

// Álbum de comidas: almacén suscribible respaldado por AsyncStorage, uno por
// cuenta (y otro para quien aún no ha entrado). Con sesión se sincroniza con
// `dish_log`; si la tabla no existe o no hay red, se queda en el móvil y se
// reintenta la próxima vez que se abra.
// La sesión se lee aquí de Supabase y no de `auth.ts`, que (vía `wipe.ts`)
// importa este módulo.

const PREFIX = 'tabi.album.v1.'
const ANON = 'anon'
const KEY = (uid: string | null) => `${PREFIX}${uid ?? ANON}`

// `synced`: la versión (updatedAt) de cada plato que consta en el servidor.
type Stored = { entries: DishEntry[]; synced: Record<string, number> }
type Snapshot = { entries: DishEntry[]; ready: boolean }

const empty = (): Stored => ({ entries: [], synced: {} })
let owner: string | null | undefined // undefined: aún sin cargar
let data: Stored = empty()
let snapshot: Snapshot = { entries: [], ready: false }
let loads = 0
const listeners = new Set<() => void>()

function emit(ready: boolean) {
  snapshot = { entries: data.entries.filter(e => !e.deleted), ready }
  listeners.forEach(l => l())
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => { listeners.delete(l) }
}

const hasPending = (s: Stored) => s.entries.some(e => s.synced[e.dishId] !== e.updatedAt)

async function read(uid: string | null): Promise<Stored> {
  try {
    const raw = await AsyncStorage.getItem(KEY(uid))
    const parsed = raw ? (JSON.parse(raw) as Partial<Stored>) : null
    if (!parsed || !Array.isArray(parsed.entries)) return empty()
    return { entries: parsed.entries, synced: parsed.synced ?? {} }
  } catch {
    return empty()
  }
}

async function write(uid: string | null, value: Stored): Promise<boolean> {
  try {
    await AsyncStorage.setItem(KEY(uid), JSON.stringify(value))
    return true
  } catch {
    return false // solo memoria
  }
}

// ── Servidor ─────────────────────────────────────────────────────────────────

type Row = { dish_id: string; rating: number | null; tasted_at: string; updated_at: string; deleted: boolean }

const fromRow = (r: Row): DishEntry => ({
  dishId: r.dish_id, rating: r.rating, tastedAt: r.tasted_at, updatedAt: Date.parse(r.updated_at), deleted: r.deleted,
})

const toRow = (userId: string, e: DishEntry) => ({
  user_id: userId, dish_id: e.dishId, rating: e.rating, tasted_at: e.tastedAt,
  updated_at: new Date(e.updatedAt).toISOString(), deleted: e.deleted === true,
})

// Baja, fusiona y sube lo que el servidor no tiene. Nunca lanza.
async function syncOnce(uid: string) {
  if (!supabase) return
  try {
    const down = await supabase.from('dish_log').select('dish_id,rating,tasted_at,updated_at,deleted').eq('user_id', uid)
    if (down.error || !down.data || owner !== uid) return
    const remote = (down.data as Row[]).map(fromRow)
    const synced = { ...data.synced }
    for (const r of remote) synced[r.dishId] = r.updatedAt
    data = { entries: mergeEntries(data.entries, remote), synced }
    const pending = data.entries.filter(e => synced[e.dishId] !== e.updatedAt)
    emit(true)
    await write(uid, data)
    if (pending.length === 0 || owner !== uid) return
    const up = await supabase.from('dish_log').upsert(pending.map(e => toRow(uid, e)), { onConflict: 'user_id,dish_id' })
    if (up.error || owner !== uid) return
    const done = { ...data.synced }
    for (const e of pending) done[e.dishId] = e.updatedAt
    data = { entries: data.entries, synced: done }
    await write(uid, data)
  } catch { /* sin red: queda en local */ }
}

// Una sincronización a la vez; los cambios hechos mientras tanto fuerzan otra vuelta.
let running: Promise<void> | null = null
let again = false
function sync(): Promise<void> {
  again = true
  running ??= (async () => {
    while (again) {
      again = false
      if (owner) await syncOnce(owner)
    }
    running = null
  })()
  return running
}

async function open(uid: string | null) {
  if (owner === uid && snapshot.ready) { void sync(); return }
  const seq = ++loads
  owner = uid
  data = empty()
  emit(false)
  let next = await read(uid)
  // Al entrar, lo marcado sin cuenta pasa a la cuenta.
  if (uid) {
    const anon = await read(null)
    if (anon.entries.length > 0 && seq === loads) {
      next = { entries: mergeEntries(next.entries, anon.entries), synced: next.synced }
      if (await write(uid, next)) {
        try { await AsyncStorage.removeItem(KEY(null)) } catch { /* se volverá a fusionar */ }
      }
    }
  }
  if (seq !== loads) return
  data = next
  emit(true)
  void sync()
}

// ── Cambios ──────────────────────────────────────────────────────────────────

function change(dishId: string, make: (prev: DishEntry | undefined, now: number) => DishEntry | null) {
  if (owner === undefined || !snapshot.ready) return
  const prev = data.entries.find(e => e.dishId === dishId)
  // Siempre posterior a la versión anterior, aunque el reloj de otro móvil vaya adelantado.
  const next = make(prev, Math.max(Date.now(), (prev?.updatedAt ?? 0) + 1))
  if (!next) return
  data = { entries: data.entries.filter(e => e.dishId !== dishId).concat(next), synced: data.synced }
  emit(true)
  void write(owner, data).then(() => sync())
}

function mark(dishId: string, rating: number | null) {
  change(dishId, (prev, now) => ({
    dishId, rating, updatedAt: now, deleted: false,
    tastedAt: prev && !prev.deleted ? prev.tastedAt : localDateString(),
  }))
}

function unmark(dishId: string) {
  change(dishId, (prev, now) => (prev && !prev.deleted ? { ...prev, updatedAt: now, deleted: true } : null))
}

// ── Cierre de sesión ─────────────────────────────────────────────────────────

// Último intento de subir lo pendiente, con la sesión aún viva y con tope.
export async function flushAlbum(): Promise<void> {
  if (!owner || !hasPending(data)) return
  await Promise.race([sync(), new Promise<void>(r => setTimeout(r, 4000))])
}

// Borra los álbumes de cuenta que ya están en el servidor. Lo que aún no se ha
// podido subir se conserva bajo su cuenta (no lo ve nadie más) hasta que vuelva.
export async function clearAlbum(): Promise<void> {
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter(k => k.startsWith(PREFIX) && k !== KEY(null))
    for (const key of keys) {
      const uid = key.slice(PREFIX.length)
      if (hasPending(await read(uid))) continue
      await AsyncStorage.removeItem(key)
      if (owner === uid) {
        loads += 1
        owner = undefined
        data = empty()
        emit(false)
      }
    }
  } catch { /* sin almacenamiento: no hay nada que borrar */ }
}

// ── Hook ─────────────────────────────────────────────────────────────────────

function useUserId(): string | null | undefined {
  const [uid, setUid] = useState<string | null | undefined>(supabase ? undefined : null)
  useEffect(() => {
    if (!supabase) return
    let alive = true
    supabase.auth.getSession()
      .then(({ data: d }) => { if (alive) setUid(d.session?.user.id ?? null) })
      .catch(() => { if (alive) setUid(null) })
    // Aquí no se llama a Supabase: dentro de este aviso se bloquearía.
    const sub = supabase.auth.onAuthStateChange((_event, session) => { if (alive) setUid(session?.user.id ?? null) })
    return () => { alive = false; sub.data.subscription.unsubscribe() }
  }, [])
  return uid
}

export function useAlbum() {
  const uid = useUserId()
  const snap = useSyncExternalStore(subscribe, () => snapshot, () => snapshot)
  useEffect(() => { if (uid !== undefined) void open(uid) }, [uid])
  return { entries: snap.entries, ready: snap.ready, mark, unmark }
}
