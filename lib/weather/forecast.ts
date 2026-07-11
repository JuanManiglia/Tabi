// Per-day weather via Open-Meteo — free, no API key, no billing. One request
// returns the full 16-day forecast for a location, so a multi-day trip in one
// city costs a single fetch, cached on-device for a few hours (forecasts
// drift, so unlike routes this cache must expire).

import {
  Sun, CloudSun, Cloud, CloudFog, CloudDrizzle, CloudRain, CloudSnow,
  CloudLightning, type LucideIcon,
} from 'lucide-react'
import { cacheGet, cacheSet } from '@/lib/cache/clientStore'

export type DayForecast = {
  /** WMO weather code (0 = clear … 99 = thunderstorm with hail) */
  code: number
  tMax: number
  tMin: number
  /** Max precipitation probability for the day, 0-100. Null when unavailable. */
  precipProb: number | null
  /** True when this is climate ("typical years past") data, not a live forecast —
      trips are usually planned further out than the 16-day forecast horizon. */
  typical?: boolean
}

const TTL_MS = 3 * 60 * 60 * 1000
const FORECAST_DAYS = 16 // Open-Meteo's maximum horizon

// Dedupe concurrent requests: every DayColumn of a trip mounts at once and
// they all resolve to the same city-level forecast.
const inflight = new Map<string, Promise<Record<string, DayForecast> | null>>()

// 1 decimal ≈ 11 km — every day anchored anywhere in the same city shares one
// forecast request and one cache entry.
function locKey(lat: number, lng: number): string {
  return `${lat.toFixed(1)},${lng.toFixed(1)}`
}

async function getForecastMap(lat: number, lng: number): Promise<Record<string, DayForecast> | null> {
  const key = locKey(lat, lng)
  const cached = cacheGet<Record<string, DayForecast>>('weather', key)
  if (cached) return cached

  const pending = inflight.get(key)
  if (pending) return pending

  const request = (async () => {
    try {
      const params = new URLSearchParams({
        latitude:      lat.toFixed(2),
        longitude:     lng.toFixed(2),
        daily:         'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
        forecast_days: String(FORECAST_DAYS),
        // Local dates at the destination, so `daily.time` matches trip_days.date
        timezone:      'auto',
      })
      const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`)
      if (!res.ok) return null
      const data = await res.json()
      const daily = data?.daily
      if (!Array.isArray(daily?.time) || daily.time.length === 0) return null

      const map: Record<string, DayForecast> = {}
      daily.time.forEach((date: string, i: number) => {
        const tMax = daily.temperature_2m_max?.[i]
        const tMin = daily.temperature_2m_min?.[i]
        if (typeof tMax !== 'number' || typeof tMin !== 'number') return
        map[date] = {
          code:       daily.weather_code?.[i] ?? 3,
          tMax,
          tMin,
          precipProb: daily.precipitation_probability_max?.[i] ?? null,
        }
      })
      cacheSet('weather', key, map, TTL_MS)
      return map
    } catch {
      return null // weather is decoration — never let it break the itinerary
    } finally {
      inflight.delete(key)
    }
  })()

  inflight.set(key, request)
  return request
}

/**
 * Weather for a specific local date at a location. Within the next 16 days it
 * is a live forecast; further out it falls back to typical climate (the mean
 * of the same date over the last {ARCHIVE_YEARS} years, flagged `typical`) —
 * trips are usually planned months ahead. Past days return null (callers hide
 * the badge). Never throws.
 */
export async function getDayForecast(lat: number, lng: number, dateISO: string): Promise<DayForecast | null> {
  const today  = new Date(); today.setHours(0, 0, 0, 0)
  const target = new Date(dateISO + 'T00:00:00')
  if (isNaN(target.getTime())) return null
  const diffDays = Math.round((target.getTime() - today.getTime()) / 86_400_000)
  if (diffDays < 0) return null

  if (diffDays < FORECAST_DAYS) {
    const map = await getForecastMap(lat, lng)
    return map?.[dateISO] ?? null
  }
  return getTypicalDay(lat, lng, dateISO)
}

// ─── Typical climate (beyond the forecast horizon) ────────────────────────────

const ARCHIVE_YEARS = 3

/** Mean of the same calendar date over the last N years, via Open-Meteo's free
 *  archive API. Fetched one month × year per location and cached long (past
 *  weather never changes). */
async function getTypicalDay(lat: number, lng: number, dateISO: string): Promise<DayForecast | null> {
  const [, month, day] = dateISO.split('-')
  const nowYear = new Date().getFullYear()

  const months = await Promise.all(
    Array.from({ length: ARCHIVE_YEARS }, (_, i) => getArchiveMonth(lat, lng, nowYear - 1 - i, month)),
  )
  const samples = months
    .map(m => m?.[`${month}-${day}`])
    .filter((s): s is DayForecast => !!s)
  if (samples.length === 0) return null

  // Temps average cleanly; for the icon take the most frequent WMO code.
  const counts = new Map<number, number>()
  for (const s of samples) counts.set(s.code, (counts.get(s.code) ?? 0) + 1)
  const code = Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0][0]

  return {
    code,
    tMax: samples.reduce((t, s) => t + s.tMax, 0) / samples.length,
    tMin: samples.reduce((t, s) => t + s.tMin, 0) / samples.length,
    precipProb: null, // the archive has no probability — omit rather than fake it
    typical: true,
  }
}

/** One month of one past year at a location → map of "MM-DD" → day data. */
async function getArchiveMonth(
  lat: number, lng: number, year: number, month: string,
): Promise<Record<string, DayForecast> | null> {
  const key = `arch:${locKey(lat, lng)}:${year}-${month}`
  const cached = cacheGet<Record<string, DayForecast>>('weather', key)
  if (cached) return cached

  const pending = inflight.get(key)
  if (pending) return pending

  const request = (async () => {
    try {
      const lastDay = new Date(year, Number(month), 0).getDate()
      const params = new URLSearchParams({
        latitude:   lat.toFixed(2),
        longitude:  lng.toFixed(2),
        start_date: `${year}-${month}-01`,
        end_date:   `${year}-${month}-${String(lastDay).padStart(2, '0')}`,
        daily:      'weather_code,temperature_2m_max,temperature_2m_min',
        timezone:   'auto',
      })
      const res = await fetch(`https://archive-api.open-meteo.com/v1/archive?${params}`)
      if (!res.ok) return null
      const data = await res.json()
      const daily = data?.daily
      if (!Array.isArray(daily?.time) || daily.time.length === 0) return null

      const map: Record<string, DayForecast> = {}
      daily.time.forEach((date: string, i: number) => {
        const tMax = daily.temperature_2m_max?.[i]
        const tMin = daily.temperature_2m_min?.[i]
        if (typeof tMax !== 'number' || typeof tMin !== 'number') return
        map[date.slice(5)] = { code: daily.weather_code?.[i] ?? 3, tMax, tMin, precipProb: null }
      })
      cacheSet('weather', key, map, 30 * 24 * 60 * 60 * 1000) // past weather is immutable
      return map
    } catch {
      return null
    } finally {
      inflight.delete(key)
    }
  })()

  inflight.set(key, request)
  return request
}

// ─── WMO code → presentation ──────────────────────────────────────────────────

export type WeatherMeta = { label: string; icon: LucideIcon; color: string }

export function weatherMeta(code: number): WeatherMeta {
  if (code === 0)              return { label: 'Despejado',            icon: Sun,            color: 'text-amber-500 dark:text-amber-300' }
  if (code === 1)              return { label: 'Mayormente despejado', icon: Sun,            color: 'text-amber-500 dark:text-amber-300' }
  if (code === 2)              return { label: 'Parcialmente nublado', icon: CloudSun,       color: 'text-amber-500/80 dark:text-amber-300/80' }
  if (code === 3)              return { label: 'Nublado',              icon: Cloud,          color: 'text-ink-faint' }
  if (code === 45 || code === 48) return { label: 'Niebla',            icon: CloudFog,       color: 'text-ink-faint' }
  if (code >= 51 && code <= 57)   return { label: 'Llovizna',          icon: CloudDrizzle,   color: 'text-sky-500 dark:text-sky-300' }
  if (code >= 61 && code <= 67)   return { label: 'Lluvia',            icon: CloudRain,      color: 'text-sky-500 dark:text-sky-300' }
  if (code >= 71 && code <= 77)   return { label: 'Nieve',             icon: CloudSnow,      color: 'text-sky-400 dark:text-sky-200' }
  if (code >= 80 && code <= 82)   return { label: 'Chubascos',         icon: CloudRain,      color: 'text-sky-500 dark:text-sky-300' }
  if (code === 85 || code === 86) return { label: 'Chubascos de nieve', icon: CloudSnow,     color: 'text-sky-400 dark:text-sky-200' }
  if (code >= 95)                 return { label: 'Tormenta',          icon: CloudLightning, color: 'text-violet-500 dark:text-violet-300' }
  return { label: 'Nublado', icon: Cloud, color: 'text-ink-faint' }
}
