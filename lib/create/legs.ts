// Tramos entre ciudades del borrador de «crear viaje». Módulo PURO: sin React y
// sin red.
import { cityOf } from './cities'
import type { DraftCity } from './draft'
import type { CatalogPlace } from './types'

export type RoutePoint = {
  city: string
  name: string
  lat: number
  lng: number
  excursion: boolean
  base: string | null
}

export type RouteLeg = {
  from: RoutePoint
  to: RoutePoint
  km: number                // línea recta entre centros, no por vía
  minutes: number | null    // tren; null si no hay dato
  excursion: boolean        // ida de la base a una excursión de día
}

// Minutos típicos del trayecto habitual más rápido en tren (Hiroshima–Miyajima
// incluye el ferry). Son ORIENTATIVOS y no están verificados contra horarios:
// solo los pares de los que hay una idea fiable. La clave va en un sentido; vale
// para los dos.
export const TRAIN_MIN: Record<string, number> = {
  'tokio-kamakura': 55,
  'tokio-hakone': 85,
  'tokio-nikko': 110,
  'tokio-kawaguchiko': 115,
  'tokio-kioto': 135,
  'tokio-osaka': 150,
  'tokio-kanazawa': 150,
  'tokio-hiroshima': 235,
  'kanazawa-kioto': 130,
  'kanazawa-osaka': 160,
  'kioto-osaka': 15,
  'kioto-nara': 45,
  'kioto-hiroshima': 100,
  'osaka-nara': 40,
  'osaka-koyasan': 105,
  'osaka-hiroshima': 85,
  'hiroshima-miyajima': 45,
}

export function trainMinutes(a: string, b: string): number | null {
  return TRAIN_MIN[`${a}-${b}`] ?? TRAIN_MIN[`${b}-${a}`] ?? null
}

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad
  const dLng = (b.lng - a.lng) * rad
  const h = Math.pow(Math.sin(dLat / 2), 2)
    + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.pow(Math.sin(dLng / 2), 2)
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)))
}

// Centro de la ciudad: el de la tabla y, si el catálogo trae una ciudad que aún
// no está en ella, la media de sus lugares.
function centerOf(city: string, places: CatalogPlace[]): { lat: number; lng: number } | null {
  const meta = cityOf(city)
  if (meta) return { lat: meta.lat, lng: meta.lng }
  const own = places.filter(p => p.city === city && Number.isFinite(p.lat) && Number.isFinite(p.lng))
  if (own.length === 0) return null
  return {
    lat: own.reduce((s, p) => s + p.lat, 0) / own.length,
    lng: own.reduce((s, p) => s + p.lng, 0) / own.length,
  }
}

// Puntos en el orden del viaje y tramos: por cada base, primero sus excursiones
// y después el traslado a la base siguiente. Una ciudad sin coordenadas se omite.
export function routeLegs(
  cityDays: Pick<DraftCity, 'city' | 'excursion' | 'base'>[],
  places: CatalogPlace[],
): { points: RoutePoint[]; legs: RouteLeg[] } {
  const points: RoutePoint[] = []
  for (const c of cityDays) {
    if (points.some(p => p.city === c.city)) continue
    const center = centerOf(c.city, places)
    if (!center) continue
    points.push({
      city: c.city, name: cityOf(c.city)?.name ?? c.city,
      lat: center.lat, lng: center.lng, excursion: c.excursion, base: c.base,
    })
  }

  const leg = (from: RoutePoint, to: RoutePoint, excursion: boolean): RouteLeg => ({
    from, to, excursion, km: Math.round(haversineKm(from, to)), minutes: trainMinutes(from.city, to.city),
  })
  const bases = points.filter(p => !p.excursion)
  const legs: RouteLeg[] = []
  bases.forEach((base, i) => {
    for (const p of points) if (p.excursion && p.base === base.city) legs.push(leg(base, p, true))
    if (i + 1 < bases.length) legs.push(leg(base, bases[i + 1], false))
  })
  return { points, legs }
}

// `≈ 45 MIN`, `≈ 2 H`, `≈ 2 H 15`
export function formatLeg(minutes: number): string {
  if (minutes < 60) return `≈ ${minutes} MIN`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m === 0 ? `≈ ${h} H` : `≈ ${h} H ${m < 10 ? '0' : ''}${m}`
}
