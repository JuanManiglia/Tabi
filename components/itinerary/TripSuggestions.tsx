'use client'
import { useMemo, useState } from 'react'
import { BedDouble, Plane, X, ChevronRight } from 'lucide-react'
import { type TripWithStatus } from '@/lib/trips/queries'
import { type DayWithPlaces, type Place } from '@/lib/trips/places'
import { type Accommodation } from '@/lib/trips/accommodations'
import { type Flight } from '@/lib/trips/flights'
import { missingLodgingRanges, longLegs, formatNightRange } from '@/lib/trips/suggestions'
import { track } from '@/lib/analytics'

// Banners de asistente estilo Wanderlog, arriba del itinerario: falta de
// alojamiento y tramos largos sin transporte. Cada uno se puede descartar en
// la sesión. El botón lleva a la sección correspondiente.
export function TripSuggestions({ trip, itinerary, items, accommodations, flights, onNavigate }: {
  trip: TripWithStatus
  itinerary: DayWithPlaces[]
  items: Record<string, Place[]>
  accommodations: Accommodation[]
  flights: Flight[]
  onNavigate: (section: 'stays' | 'flights') => void
}) {
  const [dismissed, setDismissed] = useState<Set<string>>(new Set())

  const lodging = useMemo(
    () => missingLodgingRanges(trip.start_date, trip.end_date, accommodations),
    [trip.start_date, trip.end_date, accommodations],
  )
  const legs = useMemo(
    () => longLegs(itinerary, items, flights),
    [itinerary, items, flights],
  )

  const banners: Array<{ key: string; kind: 'stay' | 'transport'; text: string; cta: string; onClick: () => void }> = []

  for (const gap of lodging) {
    const key = `stay:${gap.start}`
    banners.push({
      key, kind: 'stay',
      text: `Parece que aún no tienes alojamiento para ${formatNightRange(gap)} (${gap.nights} ${gap.nights === 1 ? 'noche' : 'noches'}).`,
      cta: 'Añadir hotel',
      onClick: () => { track('suggestion_click', { kind: 'stay' }); onNavigate('stays') },
    })
  }
  for (const leg of legs) {
    const key = `leg:${leg.fromTitle}:${leg.toTitle}`
    banners.push({
      key, kind: 'transport',
      text: `Trayecto largo: ${leg.fromTitle} → ${leg.toTitle} · ${leg.km} km. ¿Añadir un vuelo o tren?`,
      cta: 'Añadir transporte',
      onClick: () => { track('suggestion_click', { kind: 'transport' }); onNavigate('flights') },
    })
  }

  const visible = banners.filter(b => !dismissed.has(b.key)).slice(0, 3)
  if (visible.length === 0) return null

  return (
    <div className="space-y-2 mb-4 max-w-2xl">
      {visible.map(b => {
        const stay = b.kind === 'stay'
        const Icon = stay ? BedDouble : Plane
        return (
          <div
            key={b.key}
            className="flex items-center gap-3 rounded-2xl border px-3.5 py-2.5"
            style={stay
              ? { background: 'color-mix(in srgb, #9B59D4 10%, transparent)', borderColor: 'color-mix(in srgb, #9B59D4 22%, transparent)' }
              : { background: 'color-mix(in srgb, #4B9EF5 10%, transparent)', borderColor: 'color-mix(in srgb, #4B9EF5 22%, transparent)' }}
          >
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 text-white"
              style={{ background: stay ? '#9B59D4' : '#4B9EF5' }}
            >
              <Icon size={16} />
            </div>
            <p className="flex-1 min-w-0 text-[12.5px] text-ink leading-snug">{b.text}</p>
            <button
              onClick={b.onClick}
              className="flex items-center gap-0.5 flex-shrink-0 text-[12px] font-semibold text-white rounded-full px-3 py-1.5 transition-opacity hover:opacity-90"
              style={{ background: stay ? '#9B59D4' : '#4B9EF5' }}
            >
              {b.cta}<ChevronRight size={13} />
            </button>
            <button
              onClick={() => setDismissed(prev => new Set(prev).add(b.key))}
              aria-label="Descartar"
              className="flex-shrink-0 p-1 rounded-lg text-ink-faint hover:text-ink transition-colors"
            >
              <X size={14} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
