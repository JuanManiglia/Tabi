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
  wishlistPlaces?: import('@/lib/trips/places').Place[]
}

export function DayColumn({
  day, dayIndex, places, tripId, tripTitle, destination,
  segmentModes, segmentDurations,
  onPlaceAdded, onPlaceDeleted, onSegmentModeChange, onPlaceFocus, onExpenseChange,
  accommodations, wishlistPlaces,
}: Props) {
  const dayColor   = DAY_COLORS[dayIndex % DAY_COLORS.length]
  const [collapsed, setCollapsed] = useState(false)
  const { setNodeRef, isOver }    = useDroppable({ id: day.id })
  const stayForDay  = getStayForDay(accommodations ?? [], day.date)
  const checkInDay  = getCheckInForDay(accommodations ?? [], day.date)
  const currency    = useCurrency()
  const symbol      = currencySymbol(currency)

  const maxSortOrder   = places.length > 0 ? Math.max(...places.map(p => p.sort_order)) : 0
  const lastPlace      = places.length > 0 ? places[places.length - 1] : null
  const totalCost      = places.reduce((s, p) => s + (p.cost ?? 0), 0)
  const hasCost        = places.some(p => p.cost != null)
  const totalDurationMin = places.reduce((s, p) => s + (p.duration_min ?? 0), 0)
  const hasDuration    = places.some(p => p.duration_min != null)

  const fmtDur = (min: number) =>
    min >= 60
      ? `${Math.floor(min / 60)}h${min % 60 > 0 ? ` ${min % 60}min` : ''}`
      : `${min} min`

  const dateLabel = day.date
    ? new Date(day.date + 'T00:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })
    : `Día ${day.day_number}`

  const weekday = day.date
    ? new Date(day.date + 'T00:00:00').toLocaleDateString('es-ES', { weekday: 'short' })
    : `D${day.day_number}`
  const dayNum = day.date ? new Date(day.date + 'T00:00:00').getDate() : null

  return (
    <div
      className={cn(
        'rounded-2xl bg-white transition-shadow duration-200 overflow-hidden',
        isOver ? 'shadow-card-hover' : 'shadow-card',
      )}
      style={isOver ? { outline: `2px solid ${dayColor}`, outlineOffset: 0 } : undefined}
    >
      {/* ── Accent top line ─── */}
      <div className="h-[3px]" style={{ background: dayColor }} />

      {/* ── Header ─────────────────────────────────────── */}
      <button
        onClick={() => setCollapsed(v => !v)}
        className="w-full text-left group"
      >
        <div className="flex items-center gap-3.5 px-4 py-3.5">

          {/* Day number block — typographic, no colored bg */}
          <div className="flex-shrink-0 w-10 text-center">
            <p
              className="text-[9px] font-bold uppercase tracking-widest capitalize leading-none mb-0.5"
              style={{ color: dayColor }}
            >
              {weekday}
            </p>
            <p className="text-[26px] font-bold text-ink leading-none tabular-nums">
              {dayNum ?? day.day_number}
            </p>
          </div>

          {/* Divider */}
          <div className="w-px self-stretch bg-ink/[0.08] flex-shrink-0" />

          {/* Date + stats */}
          <div className="flex-1 min-w-0">
            <p className="text-[13px] font-semibold text-ink capitalize leading-snug">{dateLabel}</p>
            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
              <span className="text-[11px] text-ink-faint">
                {places.length} {places.length === 1 ? 'parada' : 'paradas'}
              </span>
              {hasDuration && totalDurationMin > 0 && (
                <>
                  <span className="text-ink-faint/30">·</span>
                  <span className="text-[11px] text-ink-faint">~{fmtDur(totalDurationMin)}</span>
                </>
              )}
              {hasCost && (
                <>
                  <span className="text-ink-faint/30">·</span>
                  <span className="text-[11px] font-semibold" style={{ color: dayColor }}>
                    {symbol} {totalCost.toLocaleString('es-ES')}
                  </span>
                </>
              )}
            </div>
          </div>

          <ChevronDown
            size={14}
            className={cn(
              'text-ink-faint/50 flex-shrink-0 transition-all duration-200 group-hover:text-ink-faint',
              collapsed && 'rotate-180',
            )}
          />
        </div>
      </button>

      {/* ── Body ───────────────────────────────────────── */}
      {!collapsed && (
        <div className="px-4 pb-5 pt-2">

          {/* Check-in banner */}
          {checkInDay && (
            <div className="flex items-center gap-2.5 px-3 py-2 mb-3 rounded-xl bg-surface-muted border border-ink/[0.06]">
              <BedDouble size={13} className="text-ink-faint flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <span className="text-[11px] font-semibold text-ink-muted">Check-in · </span>
                <span className="text-[11px] text-ink-muted truncate">{checkInDay.name}</span>
              </div>
            </div>
          )}

          {/* No-accommodation nudge */}
          {!stayForDay && !checkInDay && places.length > 0 && (
            <div className="flex items-center gap-2 px-3 py-2 mb-3 rounded-xl bg-surface-muted border border-ink/[0.06]">
              <BedDouble size={13} className="text-ink-faint/60 flex-shrink-0" />
              <p className="text-[11px] text-ink-faint flex-1">Sin alojamiento esta noche</p>
              <button className="text-[11px] font-semibold text-brand-400 hover:text-brand-500 transition-colors flex-shrink-0">
                Añadir
              </button>
            </div>
          )}

          {/* Stay banner */}
          {stayForDay && (
            <div className="flex items-center gap-2.5 px-3 py-2 mb-3 rounded-xl bg-surface-muted border border-ink/[0.06]">
              <BedDouble size={13} className="text-ink-faint flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <span className="text-[11px] font-semibold text-ink-muted">Alojamiento · </span>
                <span className="text-[11px] text-ink-muted truncate">{stayForDay.name}</span>
              </div>
            </div>
          )}

          {/* ── Timeline ───────────────────────────────── */}
          <div
            ref={setNodeRef}
            className="relative"
          >
            {/* Vertical line — behind everything */}
            {places.length > 0 && (
              <div
                className="absolute left-4 top-4 bottom-4 w-0.5 rounded-full z-0"
                style={{ background: `${dayColor}30` }}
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
              <div className="flex flex-col items-center justify-center py-10 rounded-xl border border-dashed border-ink/[0.10] bg-surface-muted/40">
                <div className="w-8 h-8 rounded-full flex items-center justify-center mb-2" style={{ background: `${dayColor}18` }}>
                  <div className="w-2 h-2 rounded-full" style={{ background: dayColor }} />
                </div>
                <p className="text-[12px] font-medium text-ink-faint">Sin actividades</p>
                <p className="text-[11px] text-ink-faint/60 mt-0.5">Arrastra o añade lugares aquí</p>
              </div>
            )}
          </div>

          {/* ── Add buttons ────────────────────────────── */}
          <div className="mt-3 space-y-2 pl-11">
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
        </div>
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
