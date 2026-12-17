import { useEffect, useSyncExternalStore } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { onTripLiveChange } from './remote'
import { PHOTO_BASE } from './search'
import { supabase } from './supabase'
import { isDraftTrip, isOnline } from './tripStore'

// Grupo en vivo y modo guía: quiénes forman el viaje y quién guía ahora mismo.
// Se guarda en el móvil para arrancar sin conexión. Los cambios en directo
// llegan por el canal compartido de subscribeTrip (remote.ts).

export type Member = { id: string; name: string }
export type TripLive = {
  ready: boolean
  members: Member[]
  guideId: string | null
  guideSince: string | null
  // Preferencia local: seguir al guía o ir a mi aire.
  following: boolean
}

type Result = { ok: true } | { ok: false; reason: 'offline' | 'forbidden' | 'unknown' }

const KEY = (tripId: string) => `tabi.live.v1.${tripId}`
const PREFIX = 'tabi.live.v1.'

const EMPTY: TripLive = { ready: false, members: [], guideId: null, guideSince: null, following: true }
const states = new Map<string, TripLive>()
// Viajes donde el usuario ya tocó "seguir": la copia guardada no lo pisa.
const touchedFollowing = new Set<string>()
const listeners = new Set<() => void>()

function subscribe(l: () => void) {
  listeners.add(l)
  return () => { listeners.delete(l) }
}

const get = (tripId: string): TripLive => states.get(tripId) ?? EMPTY

function put(tripId: string, patch: Partial<TripLive>) {
  states.set(tripId, { ...get(tripId), ...patch })
  listeners.forEach(l => l())
}

async function persist(tripId: string) {
  const { members, guideId, guideSince, following } = get(tripId)
  try { await AsyncStorage.setItem(KEY(tripId), JSON.stringify({ members, guideId, guideSince, following })) } catch { /* solo memoria */ }
}

type R = Record<string, unknown>
const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)

async function fetchMembers(tripId: string): Promise<Member[] | null> {
  if (!supabase) return null
  try {
    const [trip, collabs] = await Promise.all([
      supabase.from('trips').select('owner_id').eq('id', tripId).maybeSingle(),
      supabase.from('trip_collaborators').select('user_id').eq('trip_id', tripId).eq('status', 'accepted'),
    ])
    if (trip.error || collabs.error) return null
    const ids = new Set<string>()
    const owner = str((trip.data as R | null)?.owner_id)
    if (owner) ids.add(owner)
    for (const c of (collabs.data ?? []) as R[]) {
      const id = str(c.user_id)
      if (id) ids.add(id)
    }
    if (ids.size === 0) return []
    // La RLS de users (035) deja leer el perfil de quien comparte viaje contigo.
    const users = await supabase.from('users').select('id, name').in('id', [...ids])
    if (users.error) return null
    const names = new Map(((users.data ?? []) as R[]).map(u => [str(u.id), str(u.name)]))
    return [...ids].map(id => ({ id, name: names.get(id) ?? '' }))
  } catch {
    return null
  }
}

type Guide = { guideId: string | null; guideSince: string | null }

// null = no se pudo leer por falta de red (se conserva lo que había).
// Cualquier otro error (p. ej. la tabla aún no existe) se trata como "sin guía".
async function fetchGuide(tripId: string): Promise<Guide | null> {
  const none: Guide = { guideId: null, guideSince: null }
  if (!supabase) return none
  try {
    const res = await supabase.from('trip_live').select('*').eq('trip_id', tripId).maybeSingle()
    if (res.error) return isOnline() ? none : null
    const row = res.data as R | null
    return { guideId: str(row?.guide_user_id), guideSince: str(row?.guide_since) }
  } catch {
    return isOnline() ? none : null
  }
}

async function refreshGuide(tripId: string) {
  const guide = await fetchGuide(tripId)
  if (!guide) return
  const cur = get(tripId)
  if (cur.guideId === guide.guideId && cur.guideSince === guide.guideSince) return
  put(tripId, guide)
  void persist(tripId)
}

async function load(tripId: string) {
  try {
    const raw = await AsyncStorage.getItem(KEY(tripId))
    if (raw && !get(tripId).ready) {
      const c = JSON.parse(raw) as Partial<TripLive>
      put(tripId, {
        members: Array.isArray(c.members) ? c.members : [],
        guideId: c.guideId ?? null,
        guideSince: c.guideSince ?? null,
        ...(touchedFollowing.has(tripId) ? {} : { following: c.following !== false }),
      })
    }
  } catch { /* sin copia guardada */ }

  const [members, guide] = await Promise.all([fetchMembers(tripId), fetchGuide(tripId)])
  put(tripId, { ready: true, ...(members ? { members } : {}), ...(guide ?? {}) })
  void persist(tripId)
}

export function useTripLive(tripId: string, on: boolean): TripLive {
  // Un borrador local no tiene grupo.
  const enabled = on && !isDraftTrip(tripId)
  useEffect(() => {
    if (!enabled) return
    void load(tripId)
    // Un solo refresco por aviso; el canal lo abre subscribeTrip.
    let timer: ReturnType<typeof setTimeout> | null = null
    const off = onTripLiveChange(id => {
      if (id !== tripId) return
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => { void refreshGuide(tripId) }, 200)
    })
    return () => {
      if (timer) clearTimeout(timer)
      off()
    }
  }, [tripId, enabled])

  const state = useSyncExternalStore(subscribe, () => get(tripId))
  return enabled ? state : EMPTY
}

// Nombre de pila corto; null si no se conoce.
export function memberName(members: Member[], id: string | null): string | null {
  if (!id) return null
  const name = members.find(m => m.id === id)?.name.trim()
  return name ? name.split(/\s+/)[0] : null
}

async function currentUserId(): Promise<string | null> {
  if (!supabase) return null
  try {
    const { data } = await supabase.auth.getSession()
    return data.session?.user.id ?? null
  } catch {
    return null
  }
}

type PgError = { code?: string; message?: string; status?: number } | null
function reasonOf(error: NonNullable<PgError>, status?: number): 'offline' | 'forbidden' | 'unknown' {
  if (error.code === '42501' || status === 401 || status === 403) return 'forbidden'
  if (!status && !error.code) return 'offline'
  return 'unknown'
}

export async function startGuide(tripId: string): Promise<Result> {
  if (!supabase || !isOnline()) return { ok: false, reason: 'offline' }
  const me = await currentUserId()
  if (!me) return { ok: false, reason: 'forbidden' }
  const prev = { guideId: get(tripId).guideId, guideSince: get(tripId).guideSince }
  const now = new Date().toISOString()
  put(tripId, { guideId: me, guideSince: now })
  try {
    const res = await supabase.from('trip_live')
      .upsert({ trip_id: tripId, guide_user_id: me, guide_since: now, updated_at: now }, { onConflict: 'trip_id' })
    if (res.error) {
      put(tripId, prev)
      return { ok: false, reason: reasonOf(res.error, res.status) }
    }
    void persist(tripId)
    return { ok: true }
  } catch {
    put(tripId, prev)
    return { ok: false, reason: 'offline' }
  }
}

export async function stopGuide(tripId: string): Promise<Result> {
  if (!supabase || !isOnline()) return { ok: false, reason: 'offline' }
  const me = await currentUserId()
  if (!me) return { ok: false, reason: 'forbidden' }
  const prev = { guideId: get(tripId).guideId, guideSince: get(tripId).guideSince }
  if (prev.guideId === me) put(tripId, { guideId: null, guideSince: null })
  try {
    // Solo suelta la guía quien la tiene: si otro la tomó entre medias, no se toca.
    const now = new Date().toISOString()
    const res = await supabase.from('trip_live')
      .update({ guide_user_id: null, guide_since: null, updated_at: now })
      .eq('trip_id', tripId).eq('guide_user_id', me).select('trip_id')
    if (res.error) {
      put(tripId, prev)
      return { ok: false, reason: reasonOf(res.error, res.status) }
    }
    // Sin filas: ya no guiaba yo; se relee para reflejar quién guía de verdad.
    if (!res.data || res.data.length === 0) void refreshGuide(tripId)
    else void persist(tripId)
    return { ok: true }
  } catch {
    put(tripId, prev)
    return { ok: false, reason: 'offline' }
  }
}

export function setFollowing(tripId: string, on: boolean) {
  touchedFollowing.add(tripId)
  put(tripId, { following: on })
  void persist(tripId)
  void syncMute(tripId, on)
}

// Dejar de seguir al guía también corta sus avisos push (trip_live_mutes, 049).
// Sin bloquear y sin quejarse: si la tabla aún no existe o no hay red, queda solo
// la preferencia local.
async function syncMute(tripId: string, following: boolean) {
  if (!supabase) return
  try {
    const me = await currentUserId()
    if (!me) return
    if (following) await supabase.from('trip_live_mutes').delete().eq('trip_id', tripId).eq('user_id', me)
    else await supabase.from('trip_live_mutes').upsert({ trip_id: tripId, user_id: me }, { onConflict: 'trip_id,user_id', ignoreDuplicates: true })
  } catch { /* tabla ausente o sin red */ }
}

// Aviso push al grupo (/api/live-notify). Dispara y olvida: no hace nada sin
// sesión, sin red o si quien guía no soy yo. Los cambios de plan se agrupan: como
// mucho uno cada 20 s por viaje, enviado al final de la ventana.
const PLAN_WINDOW_MS = 20_000
const planTimers = new Map<string, ReturnType<typeof setTimeout>>()

async function sendNotify(tripId: string, kind: 'visited' | 'plan', stopId?: string) {
  try {
    if (!supabase || !isOnline()) return
    const me = await currentUserId()
    if (!me || get(tripId).guideId !== me) return
    const token = (await supabase.auth.getSession()).data.session?.access_token
    if (!token) return
    await fetch(`${PHOTO_BASE}/api/live-notify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(stopId ? { tripId, kind, stopId } : { tripId, kind }),
    })
  } catch { /* sin red: el aviso se pierde, el plan ya está guardado */ }
}

export function notifyGroup(tripId: string, kind: 'visited' | 'plan', stopId?: string): void {
  if (isDraftTrip(tripId)) return
  if (kind === 'visited') {
    void sendNotify(tripId, kind, stopId)
    return
  }
  if (planTimers.has(tripId)) return
  planTimers.set(tripId, setTimeout(() => {
    planTimers.delete(tripId)
    void sendNotify(tripId, 'plan')
  }, PLAN_WINDOW_MS))
}

// Cierre de sesión: fuera la copia guardada y el estado.
export async function clearLive(): Promise<void> {
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter(k => k.startsWith(PREFIX))
    if (keys.length) await AsyncStorage.multiRemove(keys)
  } catch { /* sin copia guardada */ }
  planTimers.forEach(t => clearTimeout(t))
  planTimers.clear()
  states.clear()
  touchedFollowing.clear()
  listeners.forEach(l => l())
}
