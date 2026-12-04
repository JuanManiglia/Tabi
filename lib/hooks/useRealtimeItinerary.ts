'use client'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { type Place } from '@/lib/trips/places'
import { type PlaceMap } from '@/components/itinerary/ItineraryBoard'

export function useRealtimeItinerary(
  tripId: string,
  setItems: React.Dispatch<React.SetStateAction<PlaceMap>>,
) {
  const [isLive, setIsLive] = useState(false)

  useEffect(() => {
    const supabase = createClient()

    const channel = supabase
      .channel(`trip-places-${tripId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'places', filter: `trip_id=eq.${tripId}` },
        (payload) => {
          const { eventType } = payload

          if (eventType === 'INSERT') {
            const place = payload.new as Place
            if (!place.trip_day_id) return
            setItems(prev => {
              const day = prev[place.trip_day_id!] ?? []
              if (day.some(p => p.id === place.id)) return prev
              const sorted = [...day, place].sort((a, b) => a.sort_order - b.sort_order)
              return { ...prev, [place.trip_day_id!]: sorted }
            })
          }

          if (eventType === 'UPDATE') {
            const place = payload.new as Place
            setItems(prev => {
              const next = { ...prev }
              // Remove from whichever day currently holds it
              for (const dayId of Object.keys(next)) {
                const idx = next[dayId].findIndex(p => p.id === place.id)
                if (idx !== -1) {
                  next[dayId] = next[dayId].filter(p => p.id !== place.id)
                  break
                }
              }
              // Insert into new day (sorted by sort_order)
              if (place.trip_day_id && place.trip_day_id in next) {
                const day = next[place.trip_day_id]
                next[place.trip_day_id] = [...day, place].sort((a, b) => a.sort_order - b.sort_order)
              }
              return next
            })
          }

          if (eventType === 'DELETE') {
            const id = (payload.old as { id: string }).id
            setItems(prev => {
              const next = { ...prev }
              for (const dayId of Object.keys(next)) {
                if (next[dayId].some(p => p.id === id)) {
                  next[dayId] = next[dayId].filter(p => p.id !== id)
                  break
                }
              }
              return next
            })
          }
        },
      )
      .subscribe(status => setIsLive(status === 'SUBSCRIBED'))

    return () => { supabase.removeChannel(channel) }
  }, [tripId, setItems])

  return { isLive }
}
