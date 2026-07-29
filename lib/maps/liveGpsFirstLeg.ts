'use client'
// GPS en vivo (Ronda E) — calcula el trayecto desde la posición del usuario
// hasta la primera parada sin visitar del día. Dos niveles: un aproximado
// instantáneo (sin red) y un refino con ruta real client-side cuando el SDK
// de Google Maps ya está cargado en la página.
import { haversineKm, approxTravelMin } from '@/lib/trips/schedule'
import { type TravelMode } from '@/lib/trips/routes'
import { type PlaceLocation } from '@/app/actions/routes'
import { withRouteCache } from './routeClientCache'
import { computeRouteClient } from './computeRouteClient'

/** Minutos aproximados (haversine + velocidad media por modo) — sin red,
 *  para pintar algo de inmediato mientras se intenta el refino real. */
export function approxFirstLegMin(
  pos: { lat: number; lng: number },
  dest: { lat: number; lng: number },
  mode: TravelMode,
): number {
  return approxTravelMin(haversineKm(pos, dest), mode)
}

/**
 * Refino con ruta real client-side (mismo DirectionsService + caché de
 * dispositivo que "Cómo llegar" en DirectionsPanel). Solo funciona si el SDK
 * de Google Maps ya está cargado en ALGÚN sitio de la página — no hace falta
 * estar dentro del árbol de React de un <APIProvider>, basta con que su
 * <script> global ya haya cargado (p. ej. porque MapPanel está montado en la
 * pestaña de mapa, o en el split de escritorio). Si no está cargado, o la
 * ruta falla, devuelve null y el llamador se queda con el aproximado — nunca
 * bloquea ni lanza.
 */
export async function refineFirstLegMin(
  pos: { lat: number; lng: number },
  dest: PlaceLocation,
  mode: TravelMode,
): Promise<number | null> {
  const g = (window as unknown as { google?: typeof google }).google
  if (!g?.maps?.DirectionsService) return null
  try {
    const svc = new g.maps.DirectionsService()
    const origin: PlaceLocation = { lat: pos.lat, lng: pos.lng }
    const r = await withRouteCache(origin, dest, mode, () => computeRouteClient(svc, origin, dest, mode))
    return r?.durationMin ?? null
  } catch {
    return null
  }
}
