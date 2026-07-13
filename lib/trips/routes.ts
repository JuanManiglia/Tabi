import { Footprints, Bike, Bus, TrainFront, Car } from 'lucide-react'

// TRANSIT = bus; TRANSIT_RAIL = metro/tren (ambos van a Google como 'transit'
// pero con distinto filtro transit_mode). Ver app/actions/routes.ts.
export type TravelMode = 'WALKING' | 'BICYCLING' | 'TRANSIT' | 'TRANSIT_RAIL' | 'DRIVING'

export const DAY_COLORS = [
  '#FF6B6B', '#4B9EF5', '#4CAF82', '#FF9F43',
  '#9B59D4', '#00C2CB', '#FF7043', '#78909C',
]

export const TRAVEL_MODE_CONFIG = [
  { id: 'WALKING'      as TravelMode, icon: Footprints, label: 'A pie',       shortLabel: 'Pie'   },
  { id: 'BICYCLING'    as TravelMode, icon: Bike,       label: 'Bici',        shortLabel: 'Bici'  },
  { id: 'TRANSIT'      as TravelMode, icon: Bus,        label: 'Bus',         shortLabel: 'Bus'   },
  { id: 'TRANSIT_RAIL' as TravelMode, icon: TrainFront, label: 'Tren / Metro', shortLabel: 'Tren'  },
  { id: 'DRIVING'      as TravelMode, icon: Car,        label: 'Coche',       shortLabel: 'Coche' },
]

/**
 * Deep link that opens a day's route in the Google Maps app/web — free, no
 * API. The /dir/ path accepts ~10 stops, so longer days are truncated.
 */
export function gmapsDayUrl(stops: Array<{ lat: number | null; lng: number | null }>): string | null {
  const pts = stops.filter(s => s.lat != null && s.lng != null).slice(0, 10)
  if (pts.length < 2) return null
  return 'https://www.google.com/maps/dir/' + pts.map(p => `${p.lat},${p.lng}`).join('/')
}
