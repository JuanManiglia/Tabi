// Tiempo por día y por hora a partir de Open-Meteo (gratis, sin clave de API).
// Módulo PURO: sin red, sin next/*, sin React. Lo importa la app nativa.
// (Convive con `forecast.ts`, que es el módulo de la web con iconos y caché propia.)

export type HourWeather = { hour: number; temp: number | null; rainProb: number | null; code: number | null }

export type DayWeather = {
  date: string // 'YYYY-MM-DD'
  tempMax: number | null
  tempMin: number | null
  code: number | null // código WMO del día
  rainProbMax: number | null
  hours: HourWeather[] // las 24 horas del día, en orden
  fetchedAt: string // ISO
}

// `to` es exclusiva: lluvia de 15:00 a 17:59 → { from: 15, to: 18 }
export type RainWindow = { from: number; to: number }

const VISIT_FROM = 8
const VISIT_TO = 22 // exclusiva: la última hora de visita es la de las 21:00
const RAIN_PROB = 50
const FORECAST_PAST_DAYS = 90
const FORECAST_AHEAD_DAYS = 15
const FRESH_HOURS = 3
const DAY_MS = 24 * 60 * 60 * 1000

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function num(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

function list(v: unknown): unknown[] {
  return Array.isArray(v) ? v : []
}

function obj(v: unknown): Record<string, unknown> | null {
  return typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : null
}

export function toDayWeather(date: string, json: unknown, nowIso: string): DayWeather | null {
  const root = obj(json)
  if (!root) return null
  const hourly = obj(root.hourly)
  const daily = obj(root.daily)

  const hours: HourWeather[] = Array.from({ length: 24 }, (_, hour) => ({ hour, temp: null, rainProb: null, code: null }))
  let hasHours = false
  if (hourly) {
    const times = list(hourly.time)
    const temps = list(hourly.temperature_2m)
    const probs = list(hourly.precipitation_probability)
    const codes = list(hourly.weather_code)
    times.forEach((t, i) => {
      if (typeof t !== 'string' || !t.startsWith(date) || t.length < 13) return
      const hour = parseInt(t.slice(11, 13), 10)
      if (!Number.isInteger(hour) || hour < 0 || hour > 23) return
      hours[hour] = { hour, temp: num(temps[i]), rainProb: num(probs[i]), code: num(codes[i]) }
      hasHours = true
    })
  }

  let tempMax: number | null = null
  let tempMin: number | null = null
  let code: number | null = null
  let rainProbMax: number | null = null
  let hasDaily = false
  if (daily) {
    const i = list(daily.time).indexOf(date)
    if (i >= 0) {
      tempMax = num(list(daily.temperature_2m_max)[i])
      tempMin = num(list(daily.temperature_2m_min)[i])
      code = num(list(daily.weather_code)[i])
      rainProbMax = num(list(daily.precipitation_probability_max)[i])
      hasDaily = true
    }
  }

  if (!hasHours && !hasDaily) return null

  // Sin datos diarios, se deducen de las horas
  if (tempMax === null || tempMin === null) {
    const temps = hours.map(h => h.temp).filter((t): t is number => t !== null)
    if (temps.length > 0) {
      if (tempMax === null) tempMax = Math.max(...temps)
      if (tempMin === null) tempMin = Math.min(...temps)
    }
  }
  if (rainProbMax === null) {
    const probs = hours.map(h => h.rainProb).filter((p): p is number => p !== null)
    if (probs.length > 0) rainProbMax = Math.max(...probs)
  }

  return { date, tempMax, tempMin, code, rainProbMax, hours, fetchedAt: nowIso }
}

export function forecastUrl(lat: number, lng: number, date: string): string {
  const params = [
    `latitude=${lat.toFixed(2)}`,
    `longitude=${lng.toFixed(2)}`,
    'hourly=temperature_2m,precipitation_probability,weather_code',
    'daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    'timezone=auto',
    `start_date=${date}`,
    `end_date=${date}`,
  ]
  return `https://api.open-meteo.com/v1/forecast?${params.join('&')}`
}

function dayNumber(date: string): number | null {
  if (!DATE_RE.test(date)) return null
  const ms = Date.parse(`${date}T00:00:00Z`)
  return Number.isNaN(ms) ? null : Math.round(ms / DAY_MS)
}

export function isForecastable(date: string, today: string): boolean {
  const d = dayNumber(date)
  const t = dayNumber(today)
  if (d === null || t === null) return false
  const diff = d - t
  return diff >= -FORECAST_PAST_DAYS && diff <= FORECAST_AHEAD_DAYS
}

function isRainCode(code: number): boolean {
  return (code >= 51 && code <= 67) || (code >= 71 && code <= 77) || (code >= 80 && code <= 86) || (code >= 95 && code <= 99)
}

function isRainyHour(h: HourWeather): boolean {
  if (h.rainProb !== null) return h.rainProb >= RAIN_PROB
  return h.code !== null && isRainCode(h.code)
}

export function rainWindows(day: DayWeather): RainWindow[] {
  const wet: number[] = []
  for (let h = VISIT_FROM; h < VISIT_TO; h++) {
    const hw = day.hours.find(x => x.hour === h)
    if (hw && isRainyHour(hw)) wet.push(h)
  }
  const out: RainWindow[] = []
  for (const h of wet) {
    const last = out[out.length - 1]
    // Una sola hora seca entre dos mojadas no corta el tramo
    if (last && h - last.to <= 1) last.to = h + 1
    else out.push({ from: h, to: h + 1 })
  }
  return out
}

export function rainLabel(day: DayWeather): string | null {
  const w = rainWindows(day)
  if (w.length === 0) return null
  const base = `LLUVIA ${w[0].from}–${w[0].to}`
  return w.length > 1 ? `${base} +${w.length - 1}` : base
}

export function isRainyAt(day: DayWeather, time: string): boolean {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time)
  if (!m) return false
  const hour = parseInt(m[1], 10)
  if (hour > 23 || parseInt(m[2], 10) > 59) return false
  return rainWindows(day).some(w => hour >= w.from && hour < w.to)
}

export function weatherText(code: number | null): string {
  if (code === null) return ''
  if (code === 0) return 'DESPEJADO'
  if (code === 1 || code === 2) return 'POCO NUBOSO'
  if (code === 3) return 'NUBLADO'
  if (code === 45 || code === 48) return 'NIEBLA'
  if (code >= 51 && code <= 57) return 'LLOVIZNA'
  if (code === 61 || code === 63 || code === 66) return 'LLUVIA'
  if (code === 65 || code === 67) return 'LLUVIA FUERTE'
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'NIEVE'
  if (code >= 80 && code <= 82) return 'CHUBASCOS'
  if (code >= 95 && code <= 99) return 'TORMENTA'
  return ''
}

export function centroid(points: { lat: number | null; lng: number | null }[]): { lat: number; lng: number } | null {
  let lat = 0
  let lng = 0
  let n = 0
  for (const p of points) {
    if (typeof p.lat !== 'number' || typeof p.lng !== 'number' || !Number.isFinite(p.lat) || !Number.isFinite(p.lng)) continue
    lat += p.lat
    lng += p.lng
    n++
  }
  return n === 0 ? null : { lat: lat / n, lng: lng / n }
}

export function isWeatherFresh(day: DayWeather, today: string, now: Date): boolean {
  if (day.date < today) return true
  const fetched = Date.parse(day.fetchedAt)
  if (Number.isNaN(fetched)) return false
  return now.getTime() - fetched < FRESH_HOURS * 60 * 60 * 1000
}
