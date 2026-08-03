'use client'
import { useState, useMemo } from 'react'
import { cn } from '@/lib/utils'
import { type DayWithPlaces, type Place } from '@/lib/trips/places'
import { type TravelMode } from '@/lib/trips/routes'

const KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY!

const EMBED_MODE: Record<TravelMode, string> = {
  TRANSIT: 'transit', TRANSIT_RAIL: 'transit', SHINKANSEN: 'transit', WALKING: 'walking', BICYCLING: 'bicycling', DRIVING: 'driving',
}

interface Props {
  days: DayWithPlaces[]
  segmentModes: Record<string, TravelMode>
  defaultCenter?: { lat: number; lng: number }
}

export function EmbedMapPanel({ days, segmentModes, defaultCenter }: Props) {
  const [activeDayIdx, setActiveDayIdx] = useState(0)

  const activeDay = days[activeDayIdx] ?? days[0]
  const places = useMemo(
    () => (activeDay?.places ?? []).filter(p => p.lat != null && p.lng != null),
    [activeDay],
  )

  const embedUrl = useMemo(
    () => buildEmbedUrl(places, segmentModes, defaultCenter),
    [places, segmentModes, defaultCenter],
  )

  return (
    <div className="flex flex-col h-full rounded-2xl overflow-hidden border border-ink/[0.06] shadow-card bg-surface">

      {/* Day tabs */}
      {days.length > 1 && (
        <div className="flex gap-1 px-2 py-1.5 border-b border-ink/[0.06] overflow-x-auto flex-shrink-0 bg-surface scrollbar-none">
          {days.map((day, i) => {
            const label = day.date
              ? new Date(day.date + 'T00:00:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric' })
              : `D${day.day_number}`
            return (
              <button
                key={day.id}
                onClick={() => setActiveDayIdx(i)}
                className={cn(
                  'px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors flex-shrink-0',
                  activeDayIdx === i
                    ? 'bg-brand-400 text-white shadow-sm'
                    : 'text-ink-muted hover:bg-surface-subtle',
                )}
              >
                {label}
              </button>
            )
          })}
        </div>
      )}

      {/* Map */}
      {embedUrl ? (
        <iframe
          key={embedUrl}
          src={embedUrl}
          className="flex-1 w-full border-0"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          allowFullScreen
          title="Mapa del itinerario"
        />
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center gap-2 text-center px-6">
          <p className="text-sm text-ink-muted">Añade lugares al día para ver la ruta aquí</p>
        </div>
      )}
    </div>
  )
}

// ─── URL builder ──────────────────────────────────────────────────────────────

function loc(p: Place): string {
  return p.google_place_id ? `place_id:${p.google_place_id}` : `${p.lat},${p.lng}`
}

function dominantMode(places: Place[], segmentModes: Record<string, TravelMode>): TravelMode {
  const counts: Partial<Record<TravelMode, number>> = {}
  places.slice(0, -1).forEach((p, i) => {
    const mode = segmentModes[`${p.id}-${places[i + 1].id}`] ?? 'WALKING'
    counts[mode] = (counts[mode] ?? 0) + 1
  })
  const entries = Object.entries(counts) as [TravelMode, number][]
  return entries.length ? entries.sort((a, b) => b[1] - a[1])[0][0] : 'WALKING'
}

function buildEmbedUrl(
  places: Place[],
  segmentModes: Record<string, TravelMode>,
  defaultCenter?: { lat: number; lng: number },
): string | null {
  if (places.length === 0) {
    if (!defaultCenter) return null
    return `https://www.google.com/maps/embed/v1/view?key=${KEY}&center=${defaultCenter.lat},${defaultCenter.lng}&zoom=13`
  }

  if (places.length === 1) {
    return `https://www.google.com/maps/embed/v1/place?key=${KEY}&q=${encodeURIComponent(loc(places[0]))}&language=es`
  }

  const mode   = EMBED_MODE[dominantMode(places, segmentModes)]
  const origin = encodeURIComponent(loc(places[0]))
  const dest   = encodeURIComponent(loc(places[places.length - 1]))
  // Embed API supports up to 9 waypoints
  const midPoints = places.slice(1, -1).slice(0, 9)
  const waypoints = midPoints.length
    ? `&waypoints=${encodeURIComponent(midPoints.map(loc).join('|'))}`
    : ''

  return `https://www.google.com/maps/embed/v1/directions?key=${KEY}&origin=${origin}&destination=${dest}${waypoints}&mode=${mode}&language=es`
}
