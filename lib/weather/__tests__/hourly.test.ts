import { describe, expect, it } from 'vitest'
import {
  centroid, forecastUrl, isForecastable, isRainyAt, isWeatherFresh, rainLabel, rainWindows, toDayWeather, weatherText,
  type DayWeather, type HourWeather,
} from '../hourly'

const NOW_ISO = '2026-12-08T10:00:00.000Z'
const DATE = '2026-12-10'

function isoHours(date: string) {
  return Array.from({ length: 24 }, (_, h) => `${date}T${String(h).padStart(2, '0')}:00`)
}

const realistic = {
  latitude: 35.7,
  longitude: 139.7,
  timezone: 'Asia/Tokyo',
  hourly: {
    time: isoHours(DATE),
    temperature_2m: Array.from({ length: 24 }, (_, h) => 8 + h / 4),
    precipitation_probability: Array.from({ length: 24 }, (_, h) => (h >= 15 && h <= 17 ? 70 : 10)),
    weather_code: Array.from({ length: 24 }, (_, h) => (h >= 15 && h <= 17 ? 61 : 3)),
  },
  daily: {
    time: [DATE],
    weather_code: [61],
    temperature_2m_max: [13.5],
    temperature_2m_min: [8],
    precipitation_probability_max: [70],
  },
}

function day(rain: Partial<Record<number, number | null>>, codes: Partial<Record<number, number | null>> = {}): DayWeather {
  const hours: HourWeather[] = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    temp: 10,
    rainProb: hour in rain ? (rain[hour] ?? null) : 0,
    code: hour in codes ? (codes[hour] ?? null) : null,
  }))
  return { date: DATE, tempMax: 12, tempMin: 6, code: 3, rainProbMax: 0, hours, fetchedAt: NOW_ISO }
}

describe('toDayWeather', () => {
  it('mapea una respuesta realista', () => {
    const d = toDayWeather(DATE, realistic, NOW_ISO)!
    expect(d.date).toBe(DATE)
    expect(d.tempMax).toBe(13.5)
    expect(d.tempMin).toBe(8)
    expect(d.code).toBe(61)
    expect(d.rainProbMax).toBe(70)
    expect(d.fetchedAt).toBe(NOW_ISO)
    expect(d.hours).toHaveLength(24)
    expect(d.hours[16]).toEqual({ hour: 16, temp: 12, rainProb: 70, code: 61 })
    expect(d.hours[0].hour).toBe(0)
  })

  it('tolera campos ausentes', () => {
    const d = toDayWeather(DATE, { daily: { time: [DATE], temperature_2m_max: [10] } }, NOW_ISO)!
    expect(d.tempMax).toBe(10)
    expect(d.tempMin).toBeNull()
    expect(d.code).toBeNull()
    expect(d.hours).toHaveLength(24)
    expect(d.hours.every(h => h.temp === null && h.rainProb === null && h.code === null)).toBe(true)
  })

  it('deduce máximas y mínimas de las horas si faltan los datos diarios', () => {
    const d = toDayWeather(DATE, { hourly: { time: [`${DATE}T09:00`, `${DATE}T10:00`], temperature_2m: [5, 9], precipitation_probability: [20, 40] } }, NOW_ISO)!
    expect(d.tempMax).toBe(9)
    expect(d.tempMin).toBe(5)
    expect(d.rainProbMax).toBe(40)
    expect(d.hours[9].temp).toBe(5)
  })

  it('ignora valores no numéricos', () => {
    const d = toDayWeather(DATE, { hourly: { time: [`${DATE}T09:00`], temperature_2m: ['x'], precipitation_probability: [null] } }, NOW_ISO)!
    expect(d.hours[9].temp).toBeNull()
    expect(d.hours[9].rainProb).toBeNull()
  })

  it('devuelve null sin horas ni datos diarios de esa fecha', () => {
    expect(toDayWeather(DATE, null, NOW_ISO)).toBeNull()
    expect(toDayWeather(DATE, 'texto', NOW_ISO)).toBeNull()
    expect(toDayWeather(DATE, {}, NOW_ISO)).toBeNull()
    expect(toDayWeather('2026-12-11', realistic, NOW_ISO)).toBeNull()
  })
})

describe('forecastUrl', () => {
  it('construye la URL con 2 decimales y un solo día', () => {
    const url = forecastUrl(35.68951, 139.69171, DATE)
    expect(url.startsWith('https://api.open-meteo.com/v1/forecast?')).toBe(true)
    expect(url).toContain('latitude=35.69')
    expect(url).toContain('longitude=139.69')
    expect(url).toContain('hourly=temperature_2m,precipitation_probability,weather_code')
    expect(url).toContain('daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max')
    expect(url).toContain('timezone=auto')
    expect(url).toContain(`start_date=${DATE}`)
    expect(url).toContain(`end_date=${DATE}`)
  })
})

describe('isForecastable', () => {
  const today = '2026-12-08'
  it('acepta de 90 días atrás a 15 por delante', () => {
    expect(isForecastable('2026-12-08', today)).toBe(true)
    expect(isForecastable('2026-12-23', today)).toBe(true)
    expect(isForecastable('2026-12-24', today)).toBe(false)
    expect(isForecastable('2026-09-09', today)).toBe(true)
    expect(isForecastable('2026-09-08', today)).toBe(false)
  })
  it('rechaza fechas inválidas', () => {
    expect(isForecastable('mañana', today)).toBe(false)
    expect(isForecastable(today, '')).toBe(false)
  })
})

describe('rainWindows', () => {
  it('sin lluvia no hay tramos', () => {
    expect(rainWindows(day({}))).toEqual([])
  })
  it('un tramo', () => {
    expect(rainWindows(day({ 15: 60, 16: 80, 17: 50 }))).toEqual([{ from: 15, to: 18 }])
  })
  it('varios tramos separados', () => {
    expect(rainWindows(day({ 9: 60, 10: 60, 15: 90 }))).toEqual([{ from: 9, to: 11 }, { from: 15, to: 16 }])
  })
  it('une tramos separados por una sola hora seca', () => {
    expect(rainWindows(day({ 10: 60, 12: 60 }))).toEqual([{ from: 10, to: 13 }])
    expect(rainWindows(day({ 10: 60, 13: 60 }))).toEqual([{ from: 10, to: 11 }, { from: 13, to: 14 }])
  })
  it('ignora lo que cae fuera de 08–22', () => {
    expect(rainWindows(day({ 3: 90, 7: 90, 22: 90, 23: 90 }))).toEqual([])
    expect(rainWindows(day({ 7: 90, 8: 90, 21: 90, 22: 90 }))).toEqual([{ from: 8, to: 9 }, { from: 21, to: 22 }])
  })
  it('usa el código WMO cuando no hay probabilidad', () => {
    expect(rainWindows(day({ 14: null, 15: null }, { 14: 63, 15: 80 }))).toEqual([{ from: 14, to: 16 }])
    expect(rainWindows(day({ 14: null }, { 14: 3 }))).toEqual([])
  })
  it('la probabilidad manda sobre el código', () => {
    expect(rainWindows(day({ 14: 10 }, { 14: 63 }))).toEqual([])
  })
})

describe('rainLabel', () => {
  it('null sin lluvia', () => {
    expect(rainLabel(day({}))).toBeNull()
  })
  it('un tramo', () => {
    expect(rainLabel(day({ 15: 60, 16: 80, 17: 50 }))).toBe('LLUVIA 15–18')
  })
  it('varios tramos añade +n', () => {
    expect(rainLabel(day({ 9: 60, 15: 60, 19: 60 }))).toBe('LLUVIA 9–10 +2')
    expect(rainLabel(day({ 9: 60, 15: 60 }))).toBe('LLUVIA 9–10 +1')
  })
})

describe('isRainyAt', () => {
  const d = day({ 15: 60, 16: 80, 17: 50 })
  it('respeta los bordes', () => {
    expect(isRainyAt(d, '14:59')).toBe(false)
    expect(isRainyAt(d, '15:00')).toBe(true)
    expect(isRainyAt(d, '17:59')).toBe(true)
    expect(isRainyAt(d, '18:00')).toBe(false)
  })
  it('false con formato inválido', () => {
    expect(isRainyAt(d, '--:--')).toBe(false)
    expect(isRainyAt(d, '')).toBe(false)
    expect(isRainyAt(d, '25:00')).toBe(false)
    expect(isRainyAt(d, '16:75')).toBe(false)
  })
})

describe('weatherText', () => {
  it('traduce los códigos', () => {
    expect(weatherText(0)).toBe('DESPEJADO')
    expect(weatherText(2)).toBe('POCO NUBOSO')
    expect(weatherText(3)).toBe('NUBLADO')
    expect(weatherText(45)).toBe('NIEBLA')
    expect(weatherText(53)).toBe('LLOVIZNA')
    expect(weatherText(61)).toBe('LLUVIA')
    expect(weatherText(65)).toBe('LLUVIA FUERTE')
    expect(weatherText(73)).toBe('NIEVE')
    expect(weatherText(81)).toBe('CHUBASCOS')
    expect(weatherText(95)).toBe('TORMENTA')
  })
  it('vacío si es null o desconocido', () => {
    expect(weatherText(null)).toBe('')
    expect(weatherText(42)).toBe('')
  })
})

describe('centroid', () => {
  it('promedia las coordenadas válidas', () => {
    expect(centroid([{ lat: 10, lng: 20 }, { lat: 20, lng: 40 }, { lat: null, lng: 5 }, { lat: 3, lng: null }])).toEqual({ lat: 15, lng: 30 })
  })
  it('null sin ninguna válida', () => {
    expect(centroid([])).toBeNull()
    expect(centroid([{ lat: null, lng: null }])).toBeNull()
  })
})

describe('isWeatherFresh', () => {
  const now = new Date('2026-12-08T12:00:00.000Z')
  const base = { ...day({}), date: '2026-12-08' }
  it('las fechas pasadas siempre valen', () => {
    expect(isWeatherFresh({ ...base, date: '2026-12-07', fetchedAt: '2026-01-01T00:00:00.000Z' }, '2026-12-08', now)).toBe(true)
  })
  it('hoy o futuras caducan a las 3 horas', () => {
    expect(isWeatherFresh({ ...base, fetchedAt: '2026-12-08T09:00:01.000Z' }, '2026-12-08', now)).toBe(true)
    expect(isWeatherFresh({ ...base, fetchedAt: '2026-12-08T09:00:00.000Z' }, '2026-12-08', now)).toBe(false)
    expect(isWeatherFresh({ ...base, date: '2026-12-12', fetchedAt: '2026-12-08T08:00:00.000Z' }, '2026-12-08', now)).toBe(false)
  })
  it('una fecha de captura inválida no es fresca', () => {
    expect(isWeatherFresh({ ...base, fetchedAt: 'ayer' }, '2026-12-08', now)).toBe(false)
  })
})
