'use client'
import { useEffect, useState } from 'react'
import { getDayForecast, weatherMeta, type DayForecast } from '@/lib/weather/forecast'

// Compact weather chip for the day header meta row. Renders nothing until a
// forecast is available (past days, > 16 days ahead, no coords, or offline).
export function DayWeatherBadge({ date, lat, lng }: {
  date: string | null
  lat: number | null
  lng: number | null
}) {
  const [forecast, setForecast] = useState<DayForecast | null>(null)

  useEffect(() => {
    if (!date || lat == null || lng == null) { setForecast(null); return }
    let alive = true
    getDayForecast(lat, lng, date).then(f => { if (alive) setForecast(f) })
    return () => { alive = false }
  }, [date, lat, lng])

  if (!forecast) return null

  const meta  = weatherMeta(forecast.code)
  const Icon  = meta.icon
  const rainy = forecast.precipProb != null && forecast.precipProb >= 50

  const title = forecast.typical
    ? `Clima típico para esta fecha (media de años anteriores) · ${meta.label}`
    : `${meta.label}${forecast.precipProb != null ? ` · ${forecast.precipProb}% prob. de lluvia` : ''}`

  return (
    <>
      <span className="text-ink-faint/30">·</span>
      <span className="inline-flex items-center gap-1 text-[11px] text-ink-faint" title={title}>
        <Icon size={12} className={meta.color} />
        <span className="tabular-nums">
          {forecast.typical && '≈'}{Math.round(forecast.tMax)}°/{Math.round(forecast.tMin)}°
        </span>
        {rainy && (
          <span className="font-semibold text-sky-600 dark:text-sky-300">☂ {forecast.precipProb}%</span>
        )}
      </span>
    </>
  )
}
