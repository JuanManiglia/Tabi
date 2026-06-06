'use client'
import { useEffect, useState, useCallback, useRef } from 'react'
import { useMap, useMapsLibrary } from '@vis.gl/react-google-maps'
import { listPhotoSpotsNearby, type PhotoSpot } from '@/app/actions/photoSpots'
import { createPhotoSpotPinElement, ensurePhotoSpotPinStyles } from '@/lib/maps/photoSpotPin'

interface Props {
  onSpotClick: (spot: PhotoSpot) => void
  selectedId?: string | null
}

/**
 * Listens to map bounds changes and renders photo spot markers within the
 * current viewport. Uses photo_spots_nearby RPC scoped to the visible area.
 */
export function PhotoSpotLayer({ onSpotClick, selectedId }: Props) {
  const map     = useMap()
  const mapsLib = useMapsLibrary('marker')
  const [spots, setSpots]   = useState<PhotoSpot[]>([])
  const markersRef = useRef<Map<string, google.maps.marker.AdvancedMarkerElement>>(new Map())
  const debounceRef = useRef<NodeJS.Timeout | null>(null)

  // Reload spots when the user moves / zooms the map
  useEffect(() => {
    if (!map) return
    const reload = () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
      debounceRef.current = setTimeout(async () => {
        const center = map.getCenter()
        if (!center) return
        const bounds = map.getBounds()
        if (!bounds) return
        const ne = bounds.getNorthEast()
        const sw = bounds.getSouthWest()
        const latSpanKm = (ne.lat() - sw.lat()) * 111
        const radiusKm = Math.min(50, Math.max(2, latSpanKm * 0.6))
        const data = await listPhotoSpotsNearby(center.lat(), center.lng(), radiusKm, 80)
        setSpots(data)
      }, 350)
    }
    reload()
    const listener = map.addListener('idle', reload)
    return () => { listener.remove(); if (debounceRef.current) clearTimeout(debounceRef.current) }
  }, [map])

  // Refs so we can call the latest callbacks/data inside long-lived listeners
  // without re-subscribing every render (= avoids marker flicker).
  const onSpotClickRef = useRef(onSpotClick)
  useEffect(() => { onSpotClickRef.current = onSpotClick }, [onSpotClick])

  // Render markers
  useEffect(() => {
    if (!map || !mapsLib) return
    ensurePhotoSpotPinStyles()
    const currentIds = new Set(spots.map(s => s.id))

    // Remove markers no longer in the visible set
    markersRef.current.forEach((marker, id) => {
      if (!currentIds.has(id)) { marker.map = null; markersRef.current.delete(id) }
    })

    // Add/update markers for visible spots
    for (const spot of spots) {
      const existing = markersRef.current.get(spot.id)
      if (existing) {
        // Recreate if selected state changed
        const wasSelected = (existing as unknown as { _selected?: boolean })._selected
        const isSelected  = selectedId === spot.id
        if (wasSelected === isSelected) continue
        existing.map = null
        markersRef.current.delete(spot.id)
      }
      const el = createPhotoSpotPinElement({ selected: selectedId === spot.id })
      const marker = new mapsLib.AdvancedMarkerElement({
        map,
        position: { lat: spot.lat, lng: spot.lng },
        content: el,
        title:   spot.caption ?? 'Photo spot',
        zIndex:  selectedId === spot.id ? 500 : 50,
        gmpClickable: true,
      })
      ;(marker as unknown as { _selected: boolean })._selected = selectedId === spot.id
      const spotSnapshot = spot
      marker.addListener('click', () => onSpotClickRef.current(spotSnapshot))
      markersRef.current.set(spot.id, marker)
    }
  }, [map, mapsLib, spots, selectedId])

  // Cleanup all markers on unmount
  const cleanupRef = useCallback(() => {
    markersRef.current.forEach(marker => { marker.map = null })
    markersRef.current.clear()
  }, [])
  useEffect(() => cleanupRef, [cleanupRef])

  return null
}
