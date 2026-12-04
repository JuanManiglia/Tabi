'use client'
import { useState, useEffect } from 'react'
import { type TravelMode } from '@/lib/trips/routes'
import { approxFirstLegMin, refineFirstLegMin } from '@/lib/maps/liveGpsFirstLeg'

export interface LiveFirstLeg {
  /** Minutos hasta la primera parada sin visitar desde la posición dada, o null si falta algún dato. */
  min: number | null
  /** true mientras `min` es el aproximado (haversine) — false una vez llega el refino con ruta real. */
  isApprox: boolean
}

const NULL_LEG: LiveFirstLeg = { min: null, isApprox: true }

/**
 * Trayecto GPS→primera-parada del modo en vivo (Ronda E): aproximado al
 * instante, refinado con ruta real client-side cuando el SDK de Maps está
 * disponible. Recomputa SOLO cuando cambia el bucket de posición o el
 * destino/modo (deps primitivas — el jitter del GPS ya viene bucketeado
 * desde useLiveGps, así que esto no se re-dispara en cascada).
 */
export function useLiveFirstLeg(
  position: { lat: number; lng: number } | null,
  dest: { lat: number; lng: number; google_place_id?: string | null } | null,
  mode: TravelMode,
): LiveFirstLeg {
  const [leg, setLeg] = useState<LiveFirstLeg>(NULL_LEG)
  const destLat = dest?.lat ?? null
  const destLng = dest?.lng ?? null
  const destPlaceId = dest?.google_place_id ?? null

  useEffect(() => {
    if (!position || destLat == null || destLng == null) { setLeg(NULL_LEG); return }
    const approx = approxFirstLegMin(position, { lat: destLat, lng: destLng }, mode)
    setLeg({ min: approx, isApprox: true })
    let cancelled = false
    refineFirstLegMin(position, { lat: destLat, lng: destLng, googlePlaceId: destPlaceId ?? undefined }, mode)
      .then(real => { if (!cancelled && real != null) setLeg({ min: real, isApprox: false }) })
    return () => { cancelled = true }
  }, [position?.lat, position?.lng, destLat, destLng, destPlaceId, mode])

  return leg
}
