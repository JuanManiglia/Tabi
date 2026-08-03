import { Footprints, Bike, Bus, TrainFront, TrainFrontTunnel, Car } from 'lucide-react'
import { type DayWithPlaces } from './places'

// TRANSIT = bus; TRANSIT_RAIL = metro/tren; SHINKANSEN = tren bala (los tres
// van a Google como 'transit' pero con distinto filtro transit_mode — el
// mismo que TRANSIT_RAIL, Google no separa alta velocidad aparte). Ver
// app/actions/routes.ts.
export type TravelMode = 'WALKING' | 'BICYCLING' | 'TRANSIT' | 'TRANSIT_RAIL' | 'DRIVING' | 'SHINKANSEN'

export const DAY_COLORS = [
  '#FF6B6B', '#4B9EF5', '#4CAF82', '#FF9F43',
  '#9B59D4', '#00C2CB', '#FF7043', '#78909C',
]

export const TRAVEL_MODE_CONFIG = [
  { id: 'WALKING'      as TravelMode, icon: Footprints, label: 'A pie',       shortLabel: 'Pie'   },
  { id: 'BICYCLING'    as TravelMode, icon: Bike,       label: 'Bici',        shortLabel: 'Bici'  },
  { id: 'TRANSIT'      as TravelMode, icon: Bus,        label: 'Bus',         shortLabel: 'Bus'   },
  { id: 'TRANSIT_RAIL' as TravelMode, icon: TrainFront,       label: 'Tren / Metro', shortLabel: 'Tren'       },
  { id: 'SHINKANSEN'   as TravelMode, icon: TrainFrontTunnel, label: 'Shinkansen',   shortLabel: 'Shinkansen' },
  { id: 'DRIVING'      as TravelMode, icon: Car,              label: 'Coche',        shortLabel: 'Coche'      },
]

const VALID_TRAVEL_MODES = new Set<string>(TRAVEL_MODE_CONFIG.map(c => c.id))

/**
 * Reconstruye el mapa de modos por tramo (`${fromId}-${toId}` → modo)
 * leyendo `next_mode` (persistido) de la parada de origen de cada tramo.
 * Ignora valores no reconocidos (datos legacy antes de esta columna, o
 * corrupción) — esos tramos simplemente caen al modo por defecto (a pie).
 */
export function deriveSegmentModes(days: DayWithPlaces[]): Record<string, TravelMode> {
  const out: Record<string, TravelMode> = {}
  for (const day of days) {
    const places = day.places
    for (let i = 0; i < places.length - 1; i++) {
      const mode = places[i].next_mode
      if (mode && VALID_TRAVEL_MODES.has(mode)) {
        out[`${places[i].id}-${places[i + 1].id}`] = mode as TravelMode
      }
    }
  }
  return out
}

/**
 * Deep link that opens a day's route in the Google Maps app/web — free, no
 * API. The /dir/ path accepts ~10 stops, so longer days are truncated.
 */
export function gmapsDayUrl(stops: Array<{ lat: number | null; lng: number | null }>): string | null {
  const pts = stops.filter(s => s.lat != null && s.lng != null).slice(0, 10)
  if (pts.length < 2) return null
  return 'https://www.google.com/maps/dir/' + pts.map(p => `${p.lat},${p.lng}`).join('/')
}
