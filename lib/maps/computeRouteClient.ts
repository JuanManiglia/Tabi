// Ruta calculada CLIENTE con el DirectionsService ya cargado de Google Maps
// JS — sin ida y vuelta a Vercel, así que es rápido. Extraído de
// DirectionsPanel.tsx ("Cómo llegar") para reusarlo en el primer tramo del
// GPS en vivo (Ronda E), que necesita exactamente el mismo parseo de ruta.
import { type TravelMode } from '@/lib/trips/routes'
import { type RouteResult, type PlaceLocation, type DirectionStep } from '@/app/actions/routes'

export async function computeRouteClient(
  svc: google.maps.DirectionsService,
  origin: PlaceLocation,
  destination: PlaceLocation,
  mode: TravelMode,
): Promise<RouteResult | null> {
  const toLoc = (l: PlaceLocation) =>
    l.googlePlaceId ? { placeId: l.googlePlaceId } : { lat: l.lat, lng: l.lng }
  const req: google.maps.DirectionsRequest = {
    origin: toLoc(origin),
    destination: toLoc(destination),
    travelMode: ((mode === 'TRANSIT_RAIL' || mode === 'SHINKANSEN') ? 'TRANSIT' : mode) as google.maps.TravelMode,
  }
  if (mode === 'TRANSIT' || mode === 'TRANSIT_RAIL' || mode === 'SHINKANSEN') {
    req.transitOptions = {
      departureTime: new Date(),
      // TRANSIT = bus; TRANSIT_RAIL/SHINKANSEN = metro/tren (rail).
      modes: ((mode === 'TRANSIT_RAIL' || mode === 'SHINKANSEN')
        ? ['SUBWAY', 'TRAIN', 'TRAM', 'RAIL']
        : ['BUS']) as google.maps.TransitMode[],
    }
  }

  let res: google.maps.DirectionsResult
  try { res = await svc.route(req) }
  catch { return null }
  const route = res.routes?.[0]
  const leg = route?.legs?.[0]
  if (!route || !leg) return null

  const path = (route.overview_path ?? []).map(p => ({ lat: p.lat(), lng: p.lng() }))
  const steps: DirectionStep[] = (leg.steps ?? []).map(s => {
    const distanceM = s.distance?.value ?? 0
    const durationMin = Math.max(1, Math.round((s.duration?.value ?? 0) / 60))
    const td = s.transit
    if (s.travel_mode === 'TRANSIT' && td) {
      return {
        kind: 'transit',
        line:          td.line?.short_name || td.line?.name || '',
        lineName:      td.line?.name,
        vehicleType:   td.line?.vehicle?.name || td.line?.vehicle?.type?.toString() || 'Transporte',
        lineColor:     td.line?.color,
        agency:        td.line?.agencies?.[0]?.name,
        departureStop: td.departure_stop?.name ?? '',
        arrivalStop:   td.arrival_stop?.name ?? '',
        departureTime: td.departure_time?.text,
        arrivalTime:   td.arrival_time?.text,
        // JS API: departure_time.value es un Date; REST da segundos — se
        // normaliza aquí para que departureEpoch siempre sean segundos.
        departureEpoch: td.departure_time?.value ? Math.floor(td.departure_time.value.getTime() / 1000) : undefined,
        numStops:      td.num_stops ?? 0,
        headsign:      td.headsign,
        distanceM,
        durationMin,
      }
    }
    return {
      kind: 'walk',
      distanceM,
      durationMin,
      instruction: (s.instructions ?? '').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim(),
    }
  })

  // F5 — tarifa del tramo (JS API: route.fare = { currency, value, text }),
  // mismo shape que la REST API.
  const fare = route.fare ? { value: route.fare.value, currency: route.fare.currency, text: route.fare.text } : undefined

  return { path, durationMin: Math.round((leg.duration?.value ?? 0) / 60), steps, fare }
}
