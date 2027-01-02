import { useEffect, useMemo, useSyncExternalStore } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'
import type { LegRequest } from '@/lib/maps/legTimes'
import { decodePolyline } from '@/lib/maps/polyline'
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
// Trazado de cada tramo (polilínea codificada), en su propio JSON. Con tope de
// entradas y de tamaño: Android no lee valores de AsyncStorage de varios MB.
const PATHS_KEY = 'tabi.routes.paths.v1'
const MAX_PATHS = 600
const MAX_PATH_CHARS = 1_500_000
let paths = new Map<string, string>()
let pathChars = 0
let pathSnapshot: Record<string, string> = {}
const decoded = new Map<string, { enc: string; points: { lat: number; lng: number }[] }>()
// Tramos ya pedidos en esta sesión: el trazado que falte no se vuelve a pedir.
const pathAsked = new Set<string>()
// El servidor desplegado aún no manda trazados: no se repiten tramos ya conocidos.
let oldServer = false
const listeners = new Set<() => void>()
let loaded: Promise<void> | null = null
// Sube al cerrar sesión: las respuestas que lleguen después se descartan.
let epoch = 0

function subscribe(l: () => void) {
  listeners.add(l)
  return () => { listeners.delete(l) }
}
const getSnapshot = () => snapshot
const getPathSnapshot = () => pathSnapshot

function publish() {
  snapshot = Object.fromEntries(known)
  pathSnapshot = Object.fromEntries(paths)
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

function forgetPath(key: string) {
  pathChars -= paths.get(key)?.length ?? 0
  paths.delete(key)
}

function rememberPath(key: string, encoded: string) {
  forgetPath(key)
  paths.set(key, encoded)
  pathChars += encoded.length
  while (paths.size > MAX_PATHS || pathChars > MAX_PATH_CHARS) {
    const oldest = paths.keys().next().value
    if (oldest === undefined) break
    forgetPath(oldest)
    decoded.delete(oldest)
  }
}

async function persist() {
  try { await AsyncStorage.setItem(KEY, JSON.stringify(snapshot)) } catch { /* solo memoria */ }
}

async function persistPaths() {
  try { await AsyncStorage.setItem(PATHS_KEY, JSON.stringify(pathSnapshot)) } catch { /* solo memoria */ }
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
    try {
      const raw = await AsyncStorage.getItem(PATHS_KEY)
      const disk = raw ? JSON.parse(raw) as Record<string, unknown> : {}
      for (const [k, v] of Object.entries(disk)) if (typeof v === 'string' && v !== '') rememberPath(k, v)
      publish()
    } catch { /* sin copia guardada */ }
  })()
  return loaded
}

type Answer = { times: Record<string, unknown>; paths: Record<string, unknown> | null }

async function fetchBatch(batch: LegRequest[], token: string): Promise<Answer | null> {
  try {
    const res = await fetch(`${PHOTO_BASE}/api/route-times`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ legs: batch }),
    })
    if (!res.ok) return null
    const body = (await res.json()) as { times?: unknown; paths?: unknown }
    if (!body.times || typeof body.times !== 'object') return null
    return {
      times: body.times as Record<string, unknown>,
      paths: body.paths && typeof body.paths === 'object' ? body.paths as Record<string, unknown> : null,
    }
  } catch {
    return null
  }
}

// `wantPath`: quien va a dibujar el tramo pide otra vez los que tienen minutos pero no trazado.
async function request(legs: LegRequest[], wantPath = false): Promise<void> {
  await ensureLoaded()
  if (!supabase || !isOnline()) return
  const seen = new Set<string>()
  const todo = legs.filter(l => {
    if (seen.has(l.key) || inflight.has(l.key) || noRoute.has(l.key)) return false
    seen.add(l.key)
    if (known.has(l.key)) return wantPath && !oldServer && !paths.has(l.key) && !pathAsked.has(l.key)
    return !failed.has(l.key)
  })
  if (todo.length === 0) return
  // Se apartan antes de esperar a la sesión: otra pantalla no los pide a la vez.
  todo.forEach(l => inflight.add(l.key))
  const mine = epoch

  let token: string | undefined
  try {
    token = (await supabase.auth.getSession()).data.session?.access_token
  } catch { /* sin sesión */ }
  if (mine !== epoch) return
  if (!token) {
    todo.forEach(l => inflight.delete(l.key))
    return
  }

  for (let i = 0; i < todo.length; i += BATCH) {
    const batch = todo.slice(i, i + BATCH)
    batch.forEach(l => pathAsked.add(l.key))
    void (async () => {
      const res = await fetchBatch(batch, token)
      if (mine !== epoch) return
      if (res && !res.paths) oldServer = true
      let added = false
      let drawn = false
      let none = false
      for (const l of batch) {
        inflight.delete(l.key)
        const path = res?.paths?.[l.key]
        if (typeof path === 'string' && path !== '') {
          rememberPath(l.key, path)
          drawn = true
        }
        const v = res?.times[l.key]
        if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
          remember(l.key, v)
          added = true
        } else if (!known.has(l.key)) {
          failed.add(l.key)
          if (v === null) { noRoute.add(l.key); none = true }
        }
      }
      if (none) void persistNone()
      if (added || drawn) {
        publish()
        if (added) void persist()
        if (drawn) void persistPaths()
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

// Trazado real de estos tramos, ya decodificado; los que faltan se piden y
// aparecen solos. Sin entrada, ese tramo no tiene trazado conocido.
export function useLegPaths(legs: LegRequest[], enabled: boolean): Record<string, { lat: number; lng: number }[]> {
  const sig = JSON.stringify(legs)
  const parsed = useMemo(() => JSON.parse(sig) as LegRequest[], [sig])
  const all = useSyncExternalStore(subscribe, getPathSnapshot, getPathSnapshot)

  useEffect(() => {
    if (enabled && parsed.length > 0) void request(parsed, true)
  }, [parsed, enabled])

  return useMemo(() => {
    const out: Record<string, { lat: number; lng: number }[]> = {}
    if (!enabled) return out
    for (const l of parsed) {
      const enc = all[l.key]
      if (enc === undefined) continue
      let hit = decoded.get(l.key)
      if (!hit || hit.enc !== enc) {
        hit = { enc, points: decodePolyline(enc) }
        decoded.set(l.key, hit)
      }
      if (hit.points.length > 1) out[l.key] = hit.points
    }
    return out
  }, [all, parsed, enabled])
}

// Cierre de sesión: borra los tiempos y trazados guardados.
export async function clearRoutes(): Promise<void> {
  epoch += 1
  known = new Map()
  failed.clear()
  noRoute.clear()
  inflight.clear()
  paths = new Map()
  pathChars = 0
  decoded.clear()
  pathAsked.clear()
  oldServer = false
  loaded = Promise.resolve()
  publish()
  try { await AsyncStorage.multiRemove([KEY, NONE_KEY, PATHS_KEY]) } catch { /* sin copia guardada */ }
}
