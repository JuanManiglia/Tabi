import AsyncStorage from '@react-native-async-storage/async-storage'
import { useCallback, useRef, useSyncExternalStore } from 'react'
import { forecastUrl, isForecastable, isWeatherFresh, toDayWeather, type DayWeather } from '@/lib/weather/hourly'

// Tiempo por día: caché en memoria (suscribible) respaldada por AsyncStorage,
// una clave por día y zona. Solo se consulta Open-Meteo por lo que falte o caduque.

const STORAGE_KEY = (key: string) => `tabi.weather.v1.${key}`
const MAX_PARALLEL = 4

const memory = new Map<string, DayWeather>()
const hydrated = new Set<string>() // claves ya buscadas en disco (haya copia o no)
const inflight = new Map<string, Promise<void>>()
const listeners = new Set<() => void>()

function emit() {
  for (const l of listeners) l()
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => { listeners.delete(l) }
}

function isDayWeather(v: unknown): v is DayWeather {
  if (typeof v !== 'object' || v === null) return false
  const d = v as DayWeather
  return typeof d.date === 'string' && typeof d.fetchedAt === 'string' && Array.isArray(d.hours)
}

function localToday(now: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`
}

export function weatherKey(date: string | null, point: { lat: number; lng: number } | null): string | null {
  if (!date || !point) return null
  if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) return null
  return `${date}|${point.lat.toFixed(1)},${point.lng.toFixed(1)}`
}

async function hydrate(keys: string[]) {
  const pending = keys.filter(k => !memory.has(k) && !hydrated.has(k))
  if (pending.length === 0) return
  try {
    const rows = await AsyncStorage.multiGet(pending.map(STORAGE_KEY))
    let changed = false
    rows.forEach(([, raw], i) => {
      hydrated.add(pending[i])
      if (!raw || memory.has(pending[i])) return
      try {
        const parsed: unknown = JSON.parse(raw)
        if (isDayWeather(parsed)) { memory.set(pending[i], parsed); changed = true }
      } catch { /* copia corrupta: se vuelve a pedir */ }
    })
    if (changed) emit()
  } catch { /* disco no disponible: seguimos con lo que haya en memoria */ }
}

async function fetchOne(key: string, lat: number, lng: number, date: string) {
  try {
    const res = await fetch(forecastUrl(lat, lng, date))
    if (!res.ok) return
    const day = toDayWeather(date, await res.json(), new Date().toISOString())
    if (!day) return
    memory.set(key, day)
    emit()
    try {
      await AsyncStorage.setItem(STORAGE_KEY(key), JSON.stringify(day))
    } catch { /* persistencia best-effort */ }
  } catch { /* sin red o error: nos quedamos con lo que haya */ }
}

export async function prefetchWeather(items: { date: string | null; point: { lat: number; lng: number } | null }[]): Promise<void> {
  const wanted = new Map<string, { lat: number; lng: number; date: string }>()
  for (const it of items) {
    const key = weatherKey(it.date, it.point)
    if (!key || !it.date || !it.point || wanted.has(key)) continue
    wanted.set(key, { lat: it.point.lat, lng: it.point.lng, date: it.date })
  }
  if (wanted.size === 0) return

  const now = new Date()
  const today = localToday(now)
  const keys = Array.from(wanted.keys()).filter(k => isForecastable(wanted.get(k)!.date, today))
  if (keys.length === 0) return
  await hydrate(keys)

  const need = keys.filter(k => {
    const d = memory.get(k)
    return !d || !isWeatherFresh(d, today, now)
  })
  const waiting = need.filter(k => inflight.has(k)).map(k => inflight.get(k)!)
  const fresh = need.filter(k => !inflight.has(k))

  if (fresh.length > 0) {
    const queue = [...fresh]
    const workers = Array.from({ length: Math.min(MAX_PARALLEL, queue.length) }, () => (async () => {
      for (let k = queue.shift(); k !== undefined; k = queue.shift()) {
        const w = wanted.get(k)!
        const p = fetchOne(k, w.lat, w.lng, w.date)
        inflight.set(k, p)
        try { await p } finally { inflight.delete(k) }
      }
    })())
    waiting.push(...workers)
  }
  await Promise.all(waiting)
}

export function useDayWeather(key: string | null): DayWeather | null {
  const getSnapshot = useCallback(() => (key ? memory.get(key) ?? null : null), [key])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

// El tiempo de varios días a la vez (los que ya estén descargados), por clave.
export function useWeathers(keys: (string | null)[]): Record<string, DayWeather> {
  const sig = keys.filter(Boolean).join(';')
  const cache = useRef<{ sig: string; value: Record<string, DayWeather> }>({ sig: '', value: {} })
  const getSnapshot = useCallback(() => {
    const prev = cache.current
    const list = sig ? sig.split(';') : []
    if (prev.sig === sig && list.every(k => prev.value[k] === memory.get(k))) return prev.value
    const value: Record<string, DayWeather> = {}
    for (const k of list) {
      const d = memory.get(k)
      if (d) value[k] = d
    }
    cache.current = { sig, value }
    return value
  }, [sig])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}
