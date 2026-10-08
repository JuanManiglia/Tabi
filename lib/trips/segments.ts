// F5 — helpers puros para "Trayectos del viaje sin conexión". Sin red ni
// estado: listar los tramos del itinerario, decidir cuán fresca es una ruta
// guardada, y formatear la tarifa. Ver docs/vault/.../spec-f5 para el modelo
// completo (segment-routes en IndexedDB, lib/offline/segmentRoutes.ts).

import { type DayWithPlaces } from '@/lib/trips/places'
import { type PlaceMap } from '@/components/itinerary/ItineraryBoard'
import { type TravelMode } from '@/lib/trips/routes'
import { type Fare } from '@/app/actions/routes'
import { convertAmount } from '@/lib/currency/rates'
import { currencySymbol } from '@/lib/context/CurrencyContext'

export interface TripSegment {
  dayId: string
  dayNumber: number
  date: string | null
  fromId: string
  toId: string
  fromTitle: string
  toTitle: string
  /** `${fromId}-${toId}` — misma clave que segmentModes/segmentDurations/segmentRoutes. */
  key: string
  mode: TravelMode
  /** false si a alguna de las dos paradas le falta lat/lng — no se puede pedir ruta. */
  hasCoords: boolean
}

/** Tramos consecutivos del itinerario (solo entre paradas del MISMO día,
 *  nunca saltando de un día a otro). `items` manda sobre `day.places` — son
 *  las paradas EN VIVO (igual que `daysForMap` en TripDetailView). */
export function listTripSegments(
  itinerary: DayWithPlaces[],
  items: PlaceMap,
  segmentModes: Record<string, TravelMode>,
): TripSegment[] {
  const out: TripSegment[] = []
  for (const day of itinerary) {
    const places = items[day.id] ?? day.places
    for (let i = 0; i < places.length - 1; i++) {
      const from = places[i]
      const to   = places[i + 1]
      const key  = `${from.id}-${to.id}`
      out.push({
        dayId: day.id,
        dayNumber: day.day_number,
        date: day.date,
        fromId: from.id,
        toId: to.id,
        fromTitle: from.title,
        toTitle: to.title,
        key,
        mode: segmentModes[key] ?? 'WALKING',
        hasCoords: from.lat != null && from.lng != null && to.lat != null && to.lng != null,
      })
    }
  }
  return out
}

export type SegmentFreshness = 'static' | 'fresh' | 'stale'

const STATIC_MODES = new Set<string>(['WALKING', 'BICYCLING', 'DRIVING'])
const TRANSIT_STALE_MS = 7 * 24 * 60 * 60 * 1000 // 7 días

/**
 * A pie/bici/coche no caducan ("static" — nunca cambian). Transit (bus/tren-
 * metro/shinkansen) sí: los horarios de Google se refrescan con el tiempo,
 * así que un trayecto guardado hace más de 7 días pasa a "stale" (se sigue
 * mostrando, solo con la advertencia de comprobar horarios).
 */
export function segmentFreshness(savedAt: number, mode: string, now: number): SegmentFreshness {
  if (STATIC_MODES.has(mode)) return 'static'
  return (now - savedAt) < TRANSIT_STALE_MS ? 'fresh' : 'stale'
}

/** "hace 2 h" / "hace 9 días" — para el chip de frescura (TransitStepsCard,
 *  TripSegmentsOfflineCard). Redondea al minuto/hora/día más cercano. */
export function fmtTimeAgo(savedAt: number, now: number): string {
  const diffMin = Math.max(0, Math.round((now - savedAt) / 60000))
  if (diffMin < 60) return diffMin <= 1 ? 'hace 1 min' : `hace ${diffMin} min`
  const diffH = Math.round(diffMin / 60)
  if (diffH < 24) return diffH === 1 ? 'hace 1 h' : `hace ${diffH} h`
  const diffD = Math.round(diffH / 24)
  return diffD === 1 ? 'hace 1 día' : `hace ${diffD} días`
}

/**
 * "¥150" en la moneda nativa de la tarifa, o "¥150 ≈ 0,81 €" si se conoce el
 * tipo de cambio hacia la moneda del viaje y son distintas. Sin `rate` (API
 * de cambio caída, o moneda fuera de la lista del BCE) se queda solo con el
 * importe nativo — nunca inventa una conversión.
 */
export function fmtFare(fare: Fare | null, tripCurrency: string, rate: number | null): string | null {
  if (!fare) return null
  const native = fare.text || `${fare.value} ${fare.currency}`
  if (fare.currency === tripCurrency || rate == null) return native
  const converted = convertAmount(fare.value, rate)
  const symbol = currencySymbol(tripCurrency)
  return `${native} ≈ ${converted.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${symbol}`
}
