import { useEffect, useMemo, useSyncExternalStore } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'
import type { LegRequest } from '@/lib/maps/legTimes'
import { PHOTO_BASE } from './search'
import { supabase } from './supabase'
import { isOnline } from './tripStore'

export type { LegRequest, LegPoint } from '@/lib/maps/legTimes'
export { legKey } from '@/lib/maps/legTimes'

// Tiempo real de traslado entre paradas consecutivas (servidor: /api/route-times).
// Se guarda en el móvil (un solo JSON) para tenerlo también sin cobertura.

const KEY = 'tabi.routes.v1'
const MAX_ENTRIES = 3000
const BATCH = 12

// Minutos conocidos por clave de tramo. El orden de inserción es la antigüedad:
// al pasar el tope se descartan las primeras.
let known = new Map<string, number>()
let snapshot: Record<string, number> = {}
// Sin dato en esta sesión (Google sin ruta o petición fallida): no se reintenta ni se guarda.
const failed = new Set<string>()
const inflight = new Set<string>()
// Tramos para los que Google dice que no hay ruta (en Japón no da transporte
// público). Se guardan para no volver a pagarlos en cada arranque.
const NONE_KEY = 'tabi.routes.none.v1'
const noRoute = new Set<string>()
async function persistNone() {
  try { await AsyncStorage.setItem(NONE_KEY, JSON.stringify([...noRoute].slice(-MAX_ENTRIES))) } catch { /* solo memoria */ }
}
const listeners = new Set<() => void>()
let loaded: Promise<void> | null = null
// Sube al cerrar sesión: las respuestas que lleguen después se descartan.
let epoch = 0

function subscribe(l: () => void) {
  listeners.add(l)
  return () => { listeners.delete(l) }
}
const getSnapshot = () => snapshot

function publish() {
  snapshot = Object.fromEntries(known)
  listeners.forEach(l => l())
}

function remember(key: string, minutes: number) {
  known.delete(key)
  known.set(key, minutes)
  while (known.size > MAX_ENTRIES) {
    const oldest = known.keys().next().value
    if (oldest === undefined) break
    known.delete(oldest)
  }
}

async function persist() {
  try { await AsyncStorage.setItem(KEY, JSON.stringify(snapshot)) } catch { /* solo memoria */ }
}

function ensureLoaded(): Promise<void> {
  loaded ??= (async () => {
    try {
      const raw = await AsyncStorage.getItem(KEY)
      const disk = raw ? JSON.parse(raw) as Record<string, unknown> : {}
      const mine = known
      known = new Map()
      for (const [k, v] of Object.entries(disk)) {
        if (typeof v === 'number' && Number.isFinite(v) && v >= 0) known.set(k, v)
      }
      // Lo calculado en esta sesión antes de terminar de leer manda sobre lo del disco.
      for (const [k, v] of mine) remember(k, v)
      publish()
    } catch { /* sin copia guardada */ }
    try {
      const raw = await AsyncStorage.getItem(NONE_KEY)
      const list = raw ? JSON.parse(raw) as unknown : []
      if (Array.isArray(list)) for (const k of list) if (typeof k === 'string') { noRoute.add(k); failed.add(k) }
    } catch { /* sin copia guardada */ }
  })()
  return loaded
}

async function fetchBatch(batch: LegRequest[], token: string): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(`${PHOTO_BASE}/api/route-times`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ legs: batch }),
    })
    if (!res.ok) return null
    const times = ((await res.json()) as { times?: unknown }).times
    return times && typeof times === 'object' ? times as Record<string, unknown> : null
  } catch {
    return null
  }
}

async function request(legs: LegRequest[]): Promise<void> {
  await ensureLoaded()
  const seen = new Set<string>()
  const todo = legs.filter(l => {
    if (seen.has(l.key) || known.has(l.key) || failed.has(l.key) || inflight.has(l.key)) return false
    seen.add(l.key)
    return true
  })
  if (todo.length === 0 || !supabase || !isOnline()) return

  let token: string | undefined
  try {
    token = (await supabase.auth.getSession()).data.session?.access_token
  } catch { /* sin sesión */ }
  if (!token) return

  const mine = epoch
  for (let i = 0; i < todo.length; i += BATCH) {
    const batch = todo.slice(i, i + BATCH)
    batch.forEach(l => inflight.add(l.key))
    void (async () => {
      const times = await fetchBatch(batch, token)
      if (mine !== epoch) return
      let added = false
      let none = false
      for (const l of batch) {
        inflight.delete(l.key)
        const v = times?.[l.key]
        if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
          remember(l.key, v)
          added = true
        } else {
          failed.add(l.key)
          if (times && times[l.key] === null) { noRoute.add(l.key); none = true }
        }
      }
      if (none) void persistNone()
      if (added) {
        publish()
        void persist()
      }
    })()
  }
}

// Minutos de traslado ya conocidos para estos tramos; los que faltan se piden al
// servidor y aparecen solos al llegar. Solo hay datos con minutos reales.
export function useLegTimes(legs: LegRequest[], enabled: boolean): Record<string, number> {
  // Firma en texto: el array cambia de identidad en cada render, su contenido no.
  const sig = JSON.stringify(legs)
  const parsed = useMemo(() => JSON.parse(sig) as LegRequest[], [sig])
  const all = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)

  useEffect(() => {
    void ensureLoaded()
    if (enabled && parsed.length > 0) void request(parsed)
  }, [parsed, enabled])

  return useMemo(() => {
    const out: Record<string, number> = {}
    for (const l of parsed) {
      const v = all[l.key]
      if (v !== undefined) out[l.key] = v
    }
    return out
  }, [all, parsed])
}

// Cierre de sesión: borra los tiempos guardados.
export async function clearRoutes(): Promise<void> {
  epoch += 1
  known = new Map()
  failed.clear()
  noRoute.clear()
  inflight.clear()
  loaded = Promise.resolve()
  publish()
  try { await AsyncStorage.multiRemove([KEY, NONE_KEY]) } catch { /* sin copia guardada */ }
}
