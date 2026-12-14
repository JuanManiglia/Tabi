import AsyncStorage from '@react-native-async-storage/async-storage'
import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { isGuideFresh, type PlaceGuide, type VisitHours } from '@/lib/places/guide'
import { supabase } from './supabase'

// Guías de lugar: caché en memoria (suscribible) respaldada por AsyncStorage,
// una clave por guía. La API compartida solo se consulta por lo que falte o caduque.
// Generar una guía puede tardar (Wikipedia + modelo), por eso los lotes son pequeños
// y van de uno en uno.

const API_BASE = process.env.EXPO_PUBLIC_API_URL ?? 'https://tabi-app-six.vercel.app'
const KEY = (id: string) => `tabi.guide.v1.${id}`
const BATCH = 6

const memory = new Map<string, PlaceGuide>()
const hydrated = new Set<string>() // ids ya buscados en disco (haya guía o no)
const inflight = new Map<string, Promise<void>>()
const listeners = new Set<() => void>()

function emit() {
  for (const l of listeners) l()
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => { listeners.delete(l) }
}

function isGuide(v: unknown): v is PlaceGuide {
  return typeof v === 'object' && v !== null && typeof (v as PlaceGuide).placeId === 'string' && typeof (v as PlaceGuide).createdAt === 'string'
}

async function hydrate(ids: string[]) {
  const pending = ids.filter(id => !memory.has(id) && !hydrated.has(id))
  if (pending.length === 0) return
  try {
    const rows = await AsyncStorage.multiGet(pending.map(KEY))
    let changed = false
    rows.forEach(([, raw], i) => {
      hydrated.add(pending[i])
      if (!raw || memory.has(pending[i])) return
      try {
        const parsed: unknown = JSON.parse(raw)
        if (isGuide(parsed)) { memory.set(pending[i], parsed); changed = true }
      } catch { /* guía corrupta: se vuelve a pedir */ }
    })
    if (changed) emit()
  } catch { /* disco no disponible: seguimos con lo que haya en memoria */ }
}

async function fetchBatch(ids: string[], token: string) {
  try {
    const res = await fetch(`${API_BASE}/api/place-guide-card?ids=${ids.join(',')}`, { headers: { Authorization: `Bearer ${token}` } })
    if (!res.ok) return
    const body = (await res.json()) as { guides?: unknown }
    const guides = Array.isArray(body.guides) ? body.guides.filter(isGuide) : []
    if (guides.length === 0) return
    for (const g of guides) memory.set(g.placeId, g)
    emit()
    try {
      await AsyncStorage.multiSet(guides.map(g => [KEY(g.placeId), JSON.stringify(g)] as [string, string]))
    } catch { /* persistencia best-effort */ }
  } catch { /* sin red o error: nos quedamos con lo que haya */ }
}

// `urgent` (la ficha abierta): pide ya esos ids por su cuenta, sin esperar a la
// cola del día. Generar una guía tarda unos 10 s; sin esto, abrir una parada
// esperaba a que terminasen todas las del día.
export async function prefetchGuides(placeIds: string[], opts: { urgent?: boolean } = {}): Promise<void> {
  try {
    const ids = Array.from(new Set(placeIds.filter(Boolean)))
    if (ids.length === 0) return
    await hydrate(ids)

    const now = new Date()
    const need = ids.filter(id => {
      const g = memory.get(id)
      return !g || !isGuideFresh(g, now)
    })
    if (opts.urgent) {
      if (need.length === 0 || !supabase) return
      const token = (await supabase.auth.getSession()).data.session?.access_token
      if (token) await fetchBatch(need.slice(0, BATCH), token)
      return
    }
    const waiting = need.filter(id => inflight.has(id)).map(id => inflight.get(id)!)
    const fresh = need.filter(id => !inflight.has(id))

    if (fresh.length > 0 && supabase) {
      let token: string | undefined
      try {
        token = (await supabase.auth.getSession()).data.session?.access_token
      } catch { /* sin sesión */ }
      if (token) {
        const t = token
        const run = (async () => {
          // De uno en uno: cada lote puede tardar decenas de segundos en el servidor.
          for (let i = 0; i < fresh.length; i += BATCH) await fetchBatch(fresh.slice(i, i + BATCH), t)
        })()
        const done = run.finally(() => { for (const id of fresh) inflight.delete(id) })
        for (const id of fresh) inflight.set(id, done)
        waiting.push(done)
      }
    }
    await Promise.all(waiting)
  } catch { /* nunca lanza */ }
}

export function useGuide(placeId: string | null): PlaceGuide | null {
  const getSnapshot = useCallback(() => (placeId ? memory.get(placeId) ?? null : null), [placeId])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

// Interior/exterior de varios lugares a la vez (para decidir qué mover si llueve).
// La instantánea es una cadena estable mientras no cambie ningún valor.
export function useSettings(placeIds: string[]): Record<string, PlaceGuide['setting']> {
  const key = placeIds.join(',')
  const getSnapshot = useCallback(
    () => key.split(',').filter(Boolean).map(id => `${id}=${memory.get(id)?.setting ?? ''}`).join('|'),
    [key],
  )
  const snap = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  const out: Record<string, PlaceGuide['setting']> = {}
  for (const pair of snap.split('|')) {
    const at = pair.lastIndexOf('=')
    if (at <= 0) continue
    const value = pair.slice(at + 1)
    out[pair.slice(0, at)] = value === 'interior' || value === 'exterior' || value === 'mixto' ? value : null
  }
  return out
}

// Franja real de visita según la guía, de varios lugares a la vez.
// La instantánea es una cadena estable mientras no cambie ningún valor.
export function useVisitHours(placeIds: (string | null)[]): Record<string, VisitHours> {
  const key = placeIds.filter(Boolean).join(',')
  const getSnapshot = useCallback(
    () => JSON.stringify(key.split(',').filter(Boolean).map(id => [id, memory.get(id)?.visitHours ?? null]).filter(pair => pair[1] != null)),
    [key],
  )
  const snap = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  return useMemo(() => Object.fromEntries(JSON.parse(snap) as [string, VisitHours][]), [snap])
}
