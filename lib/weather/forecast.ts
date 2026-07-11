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
 * Forecast for a specific local date at a location, or null when the date is
 * outside Open-Meteo's window (past days, or > 16 days ahead) — callers hide
 * the badge in that case. Never throws.
 */
export async function getDayForecast(lat: number, lng: number, dateISO: string): Promise<DayForecast | null> {
  const today  = new Date(); today.setHours(0, 0, 0, 0)
  const target = new Date(dateISO + 'T00:00:00')
  if (isNaN(target.getTime())) return null
  const diffDays = Math.round((target.getTime() - today.getTime()) / 86_400_000)
  if (diffDays < 0 || diffDays >= FORECAST_DAYS) return null

  const map = await getForecastMap(lat, lng)
  return map?.[dateISO] ?? null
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
