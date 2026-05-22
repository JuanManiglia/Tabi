'use client'
import { Fragment, useState } from 'react'
import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { BedDouble, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { type DayWithPlaces, type Place, type PlaceCategory } from '@/lib/trips/places'
import { type Accommodation, getStayForDay, getCheckInForDay } from '@/lib/trips/accommodations'
import { type TravelMode, DAY_COLORS } from '@/lib/trips/routes'
import { PlaceItem } from './PlaceItem'
import { AddPlaceInline } from './AddPlaceInline'
import { SuggestPlacesButton } from './SuggestPlacesButton'
import { SegmentConnector } from './SegmentConnector'
import { useCurrency, currencySymbol } from '@/lib/context/CurrencyContext'

interface Props {
  day: DayWithPlaces
  dayIndex: number
  places: Place[]
  tripId: string
  tripTitle: string
  destination: string
  segmentModes: Record<string, TravelMode>
  segmentDurations: Record<string, number | null>
  onPlaceAdded: (dayId: string, place: Place) => void
  onPlaceDeleted: (dayId: string, placeId: string) => void
  onSegmentModeChange: (fromId: string, toId: string, mode: TravelMode) => void
  onPlaceFocus?: (place: Place) => void
  onExpenseChange?: (placeId: string, cost: number | null, isShared: boolean, splitCount: number) => void
  accommodations?: Accommodation[]
  wishlistPlaces?: Place[]
}

export function DayColumn({
  day, dayIndex, places, tripId, tripTitle, destination,
  segmentModes, segmentDurations,
  onPlaceAdded, onPlaceDeleted, onSegmentModeChange, onPlaceFocus, onExpenseChange,
  accommodations, wishlistPlaces,
}: Props) {
  const dayColor  = DAY_COLORS[dayIndex % DAY_COLORS.length]
  const [collapsed, setCollapsed] = useState(false)
  const { setNodeRef, isOver }    = useDroppable({ id: day.id })
  const stayForDay  = getStayForDay(accommodations ?? [], day.date)
  const checkInDay  = getCheckInForDay(accommodations ?? [], day.date)
  const currency    = useCurrency()
  const symbol      = currencySymbol(currency)

  const maxSortOrder = places.length > 0 ? Math.max(...places.map(p => p.sort_order)) : 0
  const lastPlace    = places.length > 0 ? places[places.length - 1] : null
  const totalCost    = places.reduce((s, p) => s + (p.cost ?? 0), 0)
  const hasCost      = places.some(p => p.cost != null)

  const dateLabel = day.date
    ? new Date(day.date + 'T00:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })
    : `Día ${day.day_number}`

  const placeNames = places.map(p => p.title).slice(0, 4).join(' · ')

  return (
    <div className="mb-8">

      {/* ── Day header — solo texto, sin caja ── */}
      <div className="flex items-start justify-between mb-3 group/header cursor-pointer" onClick={() => setCollapsed(v => !v)}>
        <div className="flex-1 min-w-0">
          <h3 className="text-[18px] font-bold text-ink capitalize leading-tight">{dateLabel}</h3>
          {places.length > 0 && !collapsed && (
            <p className="text-[12px] text-ink-faint mt-0.5 truncate">{placeNames}</p>
          )}
          {hasCost && !collapsed && (
            <p className="text-[11px] text-ink-faint mt-0.5">
              Total: <span className="font-semibold" style={{ color: dayColor }}>{symbol} {totalCost.toLocaleString('es-ES')}</span>
            </p>
          )}
        </div>
        <ChevronDown
          size={16}
          className={cn(
            'text-ink-faint/50 flex-shrink-0 mt-1 ml-3 transition-all duration-200 opacity-0 group-hover/header:opacity-100',
            collapsed && 'rotate-180 opacity-100',
          )}
        />
      </div>

      {!collapsed && (
        <>
          {/* Hotel banners — pills sutiles */}
          {checkInDay && (
            <div className="flex items-center gap-2 bg-emerald-50 rounded-xl px-3 py-2 mb-3">
              <BedDouble size={12} className="text-emerald-600 flex-shrink-0" />
              <span className="text-[12px] text-emerald-700">Check-in · <span className="font-semibold">{checkInDay.name}</span></span>
            </div>
          )}
          {stayForDay && (
            <div className="flex items-center gap-2 bg-surface-subtle rounded-xl px-3 py-2 mb-3">
              <BedDouble size={12} className="text-ink-faint flex-shrink-0" />
              <span className="text-[12px] text-ink-muted">Pernoctaste en · <span className="font-semibold">{stayForDay.name}</span></span>
            </div>
          )}
          {!stayForDay && !checkInDay && places.length > 0 && (
            <div className="flex items-center gap-2 bg-surface-subtle rounded-xl px-3 py-2 mb-3">
              <BedDouble size={12} className="text-ink-faint/60 flex-shrink-0" />
              <span className="text-[12px] text-ink-faint flex-1">Sin alojamiento para esta noche</span>
              <button className="text-[11px] font-semibold text-brand-400 hover:text-brand-500 transition-colors">Reservar hotel</button>
            </div>
          )}

          {/* ── Timeline ── */}
          <div
            ref={setNodeRef}
            className={cn(
              'relative transition-all duration-200 rounded-xl',
              isOver && 'bg-white/60',
            )}
            style={isOver ? { outline: `2px solid ${dayColor}40`, outlineOffset: 4 } : undefined}
          >
            {/* Vertical line connecting bubbles */}
            {places.length > 1 && (
              <div
                className="absolute top-4 bottom-4 w-px z-0"
                style={{ left: 11, background: `${dayColor}30` }}
              />
            )}

            <SortableContext items={places.map(p => p.id)} strategy={verticalListSortingStrategy}>
              {places.map((place, i) => {
                const prevPlace = places[i - 1]
                const segKey    = prevPlace ? `${prevPlace.id}-${place.id}` : null
                return (
                  <Fragment key={place.id}>
                    {segKey && (
                      <SegmentConnector
                        mode={segmentModes[segKey] ?? 'WALKING'}
                        durationMin={segmentDurations[segKey] ?? null}
                        onModeChange={mode => onSegmentModeChange(prevPlace.id, place.id, mode)}
                        mapsUrl={buildMapsUrl(prevPlace, place, segmentModes[segKey] ?? 'WALKING')}
                        note={place.segment_note}
                        toPlaceId={place.id}
                        tripId={tripId}
                        accent={dayColor}
                      />
                    )}
                    <PlaceItem
                      place={place}
                      tripId={tripId}
                      orderNumber={i + 1}
                      dayColor={dayColor}
                      onFocus={onPlaceFocus}
                      onDelete={placeId => onPlaceDeleted(day.id, placeId)}
                      onExpenseChange={onExpenseChange}
                    />
                  </Fragment>
                )
              })}
            </SortableContext>

            {places.length === 0 && (
              <div className="flex flex-col items-center justify-center py-10 rounded-xl border border-dashed border-ink/[0.10]">
                <div className="w-5 h-5 rounded-full mb-2" style={{ background: `${dayColor}30` }} />
                <p className="text-[12px] font-medium text-ink-faint">Sin actividades</p>
                <p className="text-[11px] text-ink-faint/60 mt-0.5">Añade o arrastra lugares aquí</p>
              </div>
            )}
          </div>

          {/* Add buttons */}
          <div className="mt-3 space-y-2 pl-9">
            <SuggestPlacesButton
              tripId={tripId}
              dayId={day.id}
              dayNumber={day.day_number}
              tripTitle={tripTitle}
              destination={destination}
              places={places}
              lastPlace={lastPlace}
              onAdded={place => onPlaceAdded(day.id, place)}
              wishlistPlaces={wishlistPlaces}
            />
            <AddPlaceInline
              tripId={tripId}
              dayId={day.id}
              maxSortOrder={maxSortOrder}
              onAdded={place => onPlaceAdded(day.id, {
                id: place.id, trip_id: tripId, trip_day_id: day.id,
                title: place.title, category: place.category as PlaceCategory,
                notes: null, address: null, start_time: null, end_time: null,
                duration_min: null, cost: null, is_shared: false, split_count: 1,
                segment_note: null, lat: null, lng: null, google_place_id: null,
                photo_url: null, sort_order: place.sort_order,
              })}
            />
          </div>

          {/* Day separator line */}
          <div className="mt-8 h-px bg-ink/[0.06]" />
        </>
      )}
    </div>
  )
}

const MAPS_TRAVEL_MODE: Record<TravelMode, string> = {
  TRANSIT: 'transit', WALKING: 'walking', BICYCLING: 'bicycling', DRIVING: 'driving',
}

function buildMapsUrl(from: Place, to: Place, mode: TravelMode): string {
  const origin = from.google_place_id ? `place_id:${from.google_place_id}` : from.address ?? `${from.lat},${from.lng}`
  const dest   = to.google_place_id   ? `place_id:${to.google_place_id}`   : to.address   ?? `${to.lat},${to.lng}`
  const params = new URLSearchParams({
    api: '1', origin, destination: dest, travelmode: MAPS_TRAVEL_MODE[mode],
    ...(from.google_place_id && { origin_place_id: from.google_place_id }),
    ...(to.google_place_id   && { destination_place_id: to.google_place_id }),
  })
  return `https://www.google.com/maps/dir/?${params}`
}
