import AsyncStorage from '@react-native-async-storage/async-storage'
import { useCallback, useRef, useSyncExternalStore } from 'react'
import { isCardFresh, photoUrl, wantsSiblingHours, type PlaceCard } from '@/lib/places/card'
import { supabase } from './supabase'

// Fichas de lugar: caché en memoria (suscribible) respaldada por AsyncStorage,
// una clave por ficha. La API compartida solo se consulta por lo que falte o caduque.

const API_BASE = process.env.EXPO_PUBLIC_API_URL ?? 'https://tabi-app-six.vercel.app'
const KEY = (id: string) => `tabi.card.v1.${id}`
const BATCH = 20

const memory = new Map<string, PlaceCard>()
const hydrated = new Set<string>() // ids ya buscados en disco (haya ficha o no)
const inflight = new Map<string, Promise<void>>()
// Fichas por las que ya se preguntó en esta sesión por un horario prestado.
const siblingAsked = new Set<string>()
const listeners = new Set<() => void>()

function emit() {
  for (const l of listeners) l()
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => { listeners.delete(l) }
}

function isCard(v: unknown): v is PlaceCard {
  return typeof v === 'object' && v !== null && typeof (v as PlaceCard).placeId === 'string' && typeof (v as PlaceCard).fetchedAt === 'string'
}

export function photoSrc(name: string, w: number): string {
  return photoUrl(API_BASE, name, w)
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
        if (isCard(parsed)) { memory.set(pending[i], parsed); changed = true }
      } catch { /* ficha corrupta: se vuelve a pedir */ }
    })
    if (changed) emit()
  } catch { /* disco no disponible: seguimos con lo que haya en memoria */ }
}

async function fetchBatch(ids: string[], token: string) {
  try {
    const res = await fetch(`${API_BASE}/api/place-card?ids=${ids.join(',')}`, { headers: { Authorization: `Bearer ${token}` } })
    if (!res.ok) return
    const body = (await res.json()) as { cards?: unknown }
    const cards = Array.isArray(body.cards) ? body.cards.filter(isCard) : []
    if (cards.length === 0) return
    for (const c of cards) memory.set(c.placeId, c)
    emit()
    try {
      await AsyncStorage.multiSet(cards.map(c => [KEY(c.placeId), JSON.stringify(c)] as [string, string]))
    } catch { /* persistencia best-effort */ }
  } catch { /* sin red o error: nos quedamos con lo que haya */ }
}

export async function prefetchCards(placeIds: string[]): Promise<void> {
  const ids = Array.from(new Set(placeIds.filter(Boolean)))
  if (ids.length === 0) return
  await hydrate(ids)

  const now = new Date()
  const need = ids.filter(id => {
    const c = memory.get(id)
    // También las que aún no han probado a tomar el horario de una ficha hermana.
    return !c || !isCardFresh(c, now) || (wantsSiblingHours(c) && !siblingAsked.has(id))
  })
  for (const id of need) siblingAsked.add(id)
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
        const chunks: string[][] = []
        for (let i = 0; i < fresh.length; i += BATCH) chunks.push(fresh.slice(i, i + BATCH))
        await Promise.all(chunks.map(c => fetchBatch(c, t)))
      })()
      const done = run.finally(() => { for (const id of fresh) inflight.delete(id) })
      for (const id of fresh) inflight.set(id, done)
      waiting.push(done)
    }
  }
  await Promise.all(waiting)
}

export function useCard(placeId: string | null): PlaceCard | null {
  const getSnapshot = useCallback(() => (placeId ? memory.get(placeId) ?? null : null), [placeId])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

// Fichas de varios lugares a la vez (las que ya estén descargadas).
export function useCards(placeIds: (string | null)[]): Record<string, PlaceCard> {
  const sig = placeIds.filter(Boolean).join(',')
  const cache = useRef<{ sig: string; value: Record<string, PlaceCard> }>({ sig: '', value: {} })
  const getSnapshot = useCallback(() => {
    const prev = cache.current
    const ids = sig ? sig.split(',') : []
    const same = prev.sig === sig && ids.every(id => prev.value[id] === memory.get(id))
    if (same) return prev.value
    const value: Record<string, PlaceCard> = {}
    for (const id of ids) {
      const c = memory.get(id)
      if (c) value[id] = c
    }
    cache.current = { sig, value }
    return value
  }, [sig])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}
