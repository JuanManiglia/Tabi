// F5 — extraído de components/map/DirectionsPanel.tsx para reusarlo desde
// TransitStepsCard (acción "Abrir en Google Maps") sin duplicar el builder
// del deep link.
import { type TravelMode } from '@/lib/trips/routes'

const MAPS_TRAVELMODE: Record<TravelMode, string> = {
  WALKING:      'walking',
  DRIVING:      'driving',
  TRANSIT:      'transit',
  TRANSIT_RAIL: 'transit',
  SHINKANSEN:   'transit',
  BICYCLING:    'bicycling',
}

/** Forma mínima que necesita el deep link — evita acoplar este módulo al
 *  tipo `Place` completo. */
export interface MapsLocation {
  lat: number | null
  lng: number | null
  google_place_id?: string | null
}

export function buildGoogleMapsUrl(dest: MapsLocation, mode: TravelMode, origin: MapsLocation | null): string {
  const params = new URLSearchParams({
    api: '1',
    destination: dest.google_place_id ? `place_id:${dest.google_place_id}` : `${dest.lat},${dest.lng}`,
    travelmode: MAPS_TRAVELMODE[mode],
  })
  if (dest.google_place_id) params.set('destination_place_id', dest.google_place_id)
  if (origin?.lat != null && origin?.lng != null) {
    params.set('origin', origin.google_place_id ? `place_id:${origin.google_place_id}` : `${origin.lat},${origin.lng}`)
    if (origin.google_place_id) params.set('origin_place_id', origin.google_place_id)
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`
}
