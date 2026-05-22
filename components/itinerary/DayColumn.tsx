'use client'
import { Fragment, useState } from 'react'
import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { BedDouble, ChevronDown, Plus } from 'lucide-react'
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
        'rounded-2xl overflow-hidden bg-white transition-all duration-200',
        isOver ? 'shadow-card-hover' : 'shadow-card',
      )}
      style={isOver ? { outline: `2px solid ${dayColor}`, outlineOffset: 0 } : undefined}
    >
      {/* ── Header ─────────────────────────────────────── */}
      <button
        onClick={() => setCollapsed(v => !v)}
        className="w-full text-left relative overflow-hidden"
      >
        <div className="absolute top-0 left-0 right-0 h-0.5" style={{ background: dayColor }} />
        <div className="absolute inset-0" style={{ background: `linear-gradient(135deg, ${dayColor}18 0%, transparent 60%)` }} />

        <div className="relative flex items-center gap-3 px-4 py-4">
          {/* Date badge */}
          <div
            className="flex-shrink-0 flex flex-col items-center justify-center w-12 h-12 rounded-2xl shadow-sm"
            style={{ background: dayColor }}
          >
            <span className="text-[9px] font-bold text-white/70 uppercase tracking-widest leading-none capitalize">{weekday}</span>
            {dayNum != null && <span className="text-[20px] font-bold text-white leading-none">{dayNum}</span>}
          </div>

          <div className="flex-1 min-w-0">
            <p className="text-[13px] font-bold text-ink capitalize leading-snug">{dateLabel}</p>
            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
              <span className="text-xs text-ink-faint">
                {places.length} {places.length === 1 ? 'parada' : 'paradas'}
              </span>
              {hasDuration && totalDurationMin > 0 && (
                <>
                  <span className="text-ink-faint/40 text-[10px]">·</span>
                  <span className="text-xs text-ink-faint">~{fmtDur(totalDurationMin)}</span>
                </>
              )}
              {hasCost && (
                <>
                  <span className="text-ink-faint/40 text-[10px]">·</span>
                  <span className="text-xs font-semibold" style={{ color: dayColor }}>
                    {symbol} {totalCost.toLocaleString('es-ES')}
                  </span>
                </>
              )}
            </div>
          </div>

          <ChevronDown
            size={16}
            className={cn('text-ink-faint flex-shrink-0 transition-transform duration-200', collapsed && 'rotate-180')}
          />
        </div>
      </button>

      {/* ── Body ───────────────────────────────────────── */}
      {!collapsed && (
        <div className="px-4 pb-4 pt-2">

          {/* Check-in banner */}
          {checkInDay && (
            <div className="flex items-center gap-2.5 px-3 py-2.5 mb-3 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="w-7 h-7 rounded-lg bg-emerald-100 flex items-center justify-center flex-shrink-0">
                <BedDouble size={14} className="text-emerald-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[11px] font-semibold text-emerald-800">Check-in</p>
                <p className="text-[11px] text-emerald-700 truncate">{checkInDay.name}</p>
              </div>
            </div>
          )}

          {/* No-accommodation nudge — like Wanderlog */}
          {!stayForDay && !checkInDay && places.length > 0 && (
            <div className="flex items-center gap-2.5 px-3 py-2.5 mb-3 rounded-xl bg-blue-50 border border-blue-200">
              <div className="w-7 h-7 rounded-lg bg-blue-100 flex items-center justify-center flex-shrink-0">
                <BedDouble size={14} className="text-blue-500" />
              </div>
              <p className="text-[11px] text-blue-700 flex-1">
                Sin alojamiento para esta noche
              </p>
              <button
                onClick={() => {/* nav to stays tab */}}
                className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 bg-white border border-blue-200 rounded-lg px-2.5 py-1 flex-shrink-0 transition-colors"
              >
                Añadir hotel
              </button>
            </div>
          )}

          {/* Stay banner */}
          {stayForDay && (
            <div className="flex items-center gap-2.5 px-3 py-2.5 mb-3 rounded-xl bg-blue-50 border border-blue-200">
              <div className="w-7 h-7 rounded-lg bg-blue-100 flex items-center justify-center flex-shrink-0">
                <BedDouble size={14} className="text-blue-500" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[11px] font-semibold text-blue-800">Pernoctaste en</p>
                <p className="text-[11px] text-blue-700 truncate font-medium">{stayForDay.name}</p>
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
              <div className="flex flex-col items-center justify-center py-8 rounded-2xl border-2 border-dashed border-ink/[0.07]">
                <p className="text-xs text-ink-faint">Arrastra actividades aquí</p>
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
