'use client'
import { type AmountOriginal } from '@/lib/currency/convert'
import { Fragment, useState, useRef, useEffect, useMemo, useCallback } from 'react'
import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { AlertTriangle, BedDouble, ChevronDown, Clock, Footprints, Map as MapIcon, MapPin, Route, Undo2, ArrowRight, Utensils, Sparkles, FileText } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { type DayWithPlaces, type DayPatch, type Place, type PlaceCategory } from '@/lib/trips/places'
import { type Accommodation, getStayForDay, getCheckInForDay, getCheckOutForDay, getNightStayForDay } from '@/lib/trips/accommodations'
import { type Flight, type TransportType, TRANSPORT_CONFIG, getTransportForDay } from '@/lib/trips/flights'
import { type TravelMode, DAY_COLORS, gmapsDayUrl } from '@/lib/trips/routes'
import { type SegmentRoute } from '@/lib/offline/segmentRoutes'
import { buildGoogleMapsUrl } from '@/lib/maps/gmapsDirections'
import { createPlace, afterPlaceCreated, estimateDurationsAI, type AdjustedDuration } from '@/app/actions/places'
import { updateDayTitle, updateDayEndOverride, updateDayStartOverride } from '@/app/actions/trips'
import { estimateArrivals, computeDaySummary, buildApproxDurations, mergeSegmentDurations, firstLiveAnchorPlace, fmtHM, parseHM, lateArrival } from '@/lib/trips/schedule'
import { suggestSkips, countSkipSuggestions } from '@/lib/trips/daySuggestor'
import { useLiveGps } from '@/lib/hooks/useLiveGps'
import { useLiveFirstLeg } from '@/lib/hooks/useLiveFirstLeg'
import { PlaceItem } from './PlaceItem'
import { type MoveData } from './MoveEditor'
import { AddPlaceInline } from './AddPlaceInline'
import { SuggestPlacesButton } from './SuggestPlacesButton'
import { SegmentConnector } from './SegmentConnector'
import { HotelPinnedItem } from './HotelPinnedItem'
import { DayWeatherBadge } from './DayWeatherBadge'
import { DayHistoryButton } from '@/components/compare/DayHistoryButton'
import { type RestoreResult } from '@/app/actions/compare'
import { SkipSuggestionsBanner } from './SkipSuggestionsBanner'
import { NearbyFoodSheet } from '@/components/map/NearbyFoodSheet'
import { TabiLoader } from '@/components/brand/TabiLoader'
import { useCurrency, currencySymbol } from '@/lib/context/CurrencyContext'
import { track } from '@/lib/analytics'
import { type BudgetMember, type SplitMode } from '@/lib/trips/budget'

interface Props {
  day: DayWithPlaces
  dayIndex: number
  places: Place[]
  tripId: string
  tripTitle: string
  destination: string
  segmentModes: Record<string, TravelMode>
  segmentDurations: Record<string, number | null>
  /** F5 — línea/sentido/paradas/tarifa por tramo transit (reemplaza al antiguo `segmentTransit`). */
  segmentRoutes?: Record<string, SegmentRoute>
  /** F5 — señal online/offline única de TripDetailView (TransitStepsCard). */
  online?: boolean
  onPlaceAdded: (dayId: string, place: Place) => void
  onPlaceDeleted: (dayId: string, placeId: string) => void
  onSegmentModeChange: (fromId: string, toId: string, mode: TravelMode) => void
  onOptimizeDay?: (dayId: string) => void
  onUndoOptimize?: (dayId: string) => void
  canUndoOptimize?: boolean
  onPlaceFocus?: (place: Place) => void
  onDayPatched?: (dayId: string, patch: DayPatch) => void
  /** Ronda S7 — se restauró una versión del día desde su historial: parchea la UI. */
  onDayRestored?: (dayId: string, result: RestoreResult) => void
  onExpenseChange?: (placeId: string, cost: number | null, isShared: boolean, splitCount: number, paidBy: string | null, splitMode: SplitMode, original: AmountOriginal | null) => void
  /** Ronda O — dueño del viaje (fallback de paid_by), miembros seleccionables
   *  en "Es un gasto de…" (ExpenseSheet, vía PlaceItem) y quién mira. */
  ownerId?: string
  members?: BudgetMember[]
  viewerId?: string | null
  /** "Ajustar duraciones con IA" acaba de escribir duration_min en estas paradas — patchea el estado local. */
  onDurationsAdjusted?: (updated: AdjustedDuration[]) => void
  /** Edición MANUAL de estancia desde la tarjeta — patchea items en ItineraryBoard (mismo patrón que onExpenseChange). */
  onDurationChange?: (placeId: string, minutes: number | null, source: string | null) => void
  /** Hora fija / ediciones puntuales de una parada — patchean items en ItineraryBoard. */
  onPlacePatched?: (placeId: string, patch: Partial<Place>) => void
  /** "Mover a…" (estables, desde ItineraryBoard). */
  getMoveData?: () => MoveData
  onMovePlace?: (placeId: string, targetDayId: string, afterPlaceId: string | null) => void
  /** true mientras se arrastra una parada: el cronograma NO se recalcula hasta soltar. */
  isDragging?: boolean
  accommodations?: Accommodation[]
  wishlistPlaces?: import('@/lib/trips/places').Place[]
  flights?: Flight[]
  allTripPlaces?: string[]
  closedPlaceIds?: Set<string>
  permanentlyClosedIds?: Set<string>
  closingByPlaceId?: Record<string, number>
  highlightedPlaceId?: string | null
  /** Fin del día por defecto del viaje (min desde medianoche) — este día lo hereda salvo que tenga override. */
  tripDayEndMin: number
  /** Inicio del día por defecto del viaje (min desde medianoche) — este día lo hereda salvo que tenga override. */
  tripDayStartMin: number
  /** Todos los días del viaje (metadatos) y sus paradas EN VIVO — para el
   *  selector "Otro día" del sugeridor de saltos. */
  allDays: DayWithPlaces[]
  allItems: Record<string, Place[]>
  /** Ronda I — false para un colaborador 'viewer': apaga toda mutación del
   *  día (título, horario, optimizar, altas, IA) y de sus paradas. */
  canEdit: boolean
  /** Ronda S3 — chip de documentos vinculados a este día en la cabecera,
   *  derivado en ItineraryBoard de la lista de adjuntos compartida de
   *  TripDetailView (antes: useDocumentDayCount, su propia llamada a
   *  listAllTripAttachments con caché por promesa — ahora la página ya trae
   *  esos datos, así que recalcularlos aquí era una llamada de red sobrante). */
  documentCount?: number
}

export function DayColumn({
  day, dayIndex, places, tripId, tripTitle, destination,
  segmentModes, segmentDurations, segmentRoutes, online,
  onPlaceAdded, onPlaceDeleted, onSegmentModeChange, onOptimizeDay, onUndoOptimize, canUndoOptimize, onPlaceFocus, onDayPatched, onDayRestored, onExpenseChange, ownerId, members, viewerId, onDurationsAdjusted, onDurationChange, onPlacePatched, getMoveData, onMovePlace, isDragging = false,
  accommodations, wishlistPlaces, flights, allTripPlaces, closedPlaceIds, permanentlyClosedIds, closingByPlaceId, highlightedPlaceId, tripDayEndMin, tripDayStartMin,
  allDays, allItems, canEdit, documentCount = 0,
}: Props) {
  const dayColor   = DAY_COLORS[dayIndex % DAY_COLORS.length]
  // Estable (PlaceItem va en React.memo): sin closure inline por tarjeta.
  const handlePlaceDelete = useCallback((placeId: string) => onPlaceDeleted(day.id, placeId), [onPlaceDeleted, day.id])
  const [collapsed, setCollapsed] = useState(false)
  const [insertAfterId, setInsertAfterId] = useState<string | null>(null)
  const [foodOpen, setFoodOpen] = useState(false)
  // Anchor restaurant search at the day's last located stop
  const foodAnchor = [...places].reverse().find(p => p.lat != null && p.lng != null) ?? null
  const { setNodeRef, isOver }    = useDroppable({ id: day.id })
  const stayForDay    = getStayForDay(accommodations ?? [], day.date)
  const checkInDay    = getCheckInForDay(accommodations ?? [], day.date)
  const checkOutDay   = getCheckOutForDay(accommodations ?? [], day.date)
  // Día de cambio de hotel: checkout de uno y check-in de otro el mismo día.
  // El check-in (tarde) es temporalmente posterior al checkout (mañana) — el
  // banner de check-in se pinta después de la línea de tiempo, no antes.
  const transitionDay = !!(checkInDay && checkOutDay)
  // Hotel donde se duerme ESTA noche (Ronda J2) — fuente única para "Volver al
  // hotel" y para el atajo "Ir al hotel" de AddPlaceInline (Ronda K2). null
  // genuino cuando no hay nada reservado esa noche (ej. día de vuelta).
  const nightStay      = getNightStayForDay(accommodations ?? [], day.date)
  const transportToday = getTransportForDay(flights ?? [], day.date)
  const currency    = useCurrency()
  const symbol      = currencySymbol(currency)

  // Anchor the day's weather at its first located stop, falling back to the
  // night's accommodation — city-level accuracy is all a forecast needs.
  const weatherAnchor  = places.find(p => p.lat != null && p.lng != null)
    ?? (stayForDay?.lat != null ? stayForDay : null)
    ?? (checkInDay?.lat != null ? checkInDay : null)

  const maxSortOrder   = places.length > 0 ? Math.max(...places.map(p => p.sort_order)) : 0
  const lastPlace      = places.length > 0 ? places[places.length - 1] : null
  const totalCost      = places.reduce((s, p) => s + (p.cost ?? 0), 0)
  const hasCost        = places.some(p => p.cost != null)
  const hasMissingDuration = places.some(p => p.duration_min == null)
  const optimizable    = places.filter(p => p.lat != null && p.lng != null).length >= 3
  const gmapsUrl       = gmapsDayUrl(places)
  const closedCount    = closedPlaceIds ? places.filter(p => closedPlaceIds.has(p.id)).length : 0
  const permClosedCount = permanentlyClosedIds ? places.filter(p => permanentlyClosedIds.has(p.id)).length : 0
  // Portada del día (Ronda M, Feature G) — foto del lugar ⭐ si existe; si no,
  // la primera parada con foto; si ninguna, degradado del color DEL DÍA (mismo
  // DAY_COLORS que los marcadores del mapa — nunca de categoría).
  const bannerPhoto = places.find(p => p.starred && p.photo_url)?.photo_url
    ?? places.find(p => p.photo_url)?.photo_url
    ?? null
  // ── Cronograma EN VIVO: si el día es HOY, ancla las horas en la hora actual
  //    desde la primera parada sin visitar y recalcula al marcar visitado. ──
  const isToday = useMemo(() => {
    if (!day.date) return false
    const n = new Date()
    const local = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`
    return day.date === local
  }, [day.date])
  const [nowMin, setNowMin] = useState(() => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() })
  useEffect(() => {
    if (!isToday) return
    const tick = () => { const d = new Date(); setNowMin(d.getHours() * 60 + d.getMinutes()) }
    tick()
    const id = setInterval(tick, 60_000) // se refresca cada minuto
    return () => clearInterval(id)
  }, [isToday])
  const [visitedIds, setVisitedIds] = useState<Set<string>>(new Set())
  useEffect(() => {
    if (!isToday || typeof window === 'undefined') { setVisitedIds(new Set()); return }
    const read = () => {
      const s = new Set<string>()
      for (const p of places) if (window.localStorage.getItem(`tabi:visited:${p.id}`) === '1') s.add(p.id)
      setVisitedIds(s)
    }
    read()
    window.addEventListener('tabi:visited-change', read)
    window.addEventListener('storage', read)
    return () => { window.removeEventListener('tabi:visited-change', read); window.removeEventListener('storage', read) }
  }, [isToday, places])

  // Mientras se arrastra (isDragging) el cronograma y el resumen NO se
  // recalculan: se congela el último `places`/`allItems` y los useMemo de abajo
  // conservan su resultado (sin estimateArrivals/computeDaySummary por cada
  // movimiento del puntero); al soltar se recalcula. La lista visible sigue
  // usando `places` en vivo.
  const frozenPlacesRef = useRef(places)
  const frozenItemsRef = useRef(allItems)
  if (!isDragging) { frozenPlacesRef.current = places; frozenItemsRef.current = allItems }
  const placesForCalc = frozenPlacesRef.current
  const allItemsForCalc = frozenItemsRef.current

  // Límite efectivo del día: el override del día manda; si no tiene, hereda el del viaje.
  const effectiveDayEndMin = day.day_end_min ?? tripDayEndMin
  // Inicio efectivo del día: mismo hilo que el fin, para anclar el cronograma no-EN VIVO.
  const effectiveDayStartMin = day.day_start_min ?? tripDayStartMin

  // GPS en vivo (Ronda E) — opt-in, solo tiene sentido en modo en vivo (hoy).
  // La parada ancla es la misma que decide el bucle de estimateArrivals; el
  // modo del trayecto es el del segmento ENTRANTE (prev→ancla) si existe, si
  // no a pie. useLiveFirstLeg da un aproximado al instante y lo refina con
  // ruta real si el SDK de Maps ya está cargado en la página.
  const gps = useLiveGps()
  const anchorPlace = useMemo(
    () => (isToday ? firstLiveAnchorPlace(places, nowMin, visitedIds) : null),
    [isToday, places, nowMin, visitedIds],
  )
  const anchorMode = useMemo((): TravelMode => {
    if (!anchorPlace) return 'WALKING'
    const idx = places.findIndex(p => p.id === anchorPlace.id)
    const prev = idx > 0 ? places[idx - 1] : null
    return prev ? (segmentModes[`${prev.id}-${anchorPlace.id}`] ?? 'WALKING') : 'WALKING'
  }, [anchorPlace, places, segmentModes])
  const firstLeg = useLiveFirstLeg(
    gps.enabled ? gps.position : null,
    anchorPlace?.lat != null && anchorPlace?.lng != null
      ? { lat: anchorPlace.lat, lng: anchorPlace.lng, google_place_id: anchorPlace.google_place_id }
      : null,
    anchorMode,
  )
  const toggleLiveGps = async () => {
    if (gps.enabled) { gps.disable(); return }
    const ok = await gps.enable()
    if (!ok) toast.error('No se pudo acceder a tu ubicación — revisa el permiso de localización')
  }

  // Trayecto aproximado por modo (distancia + velocidad media) para tramos sin
  // ruta real calculada todavía — mejor que el salto plano de antes. Lo real
  // (segmentDurations, de Google Directions) SIEMPRE pisa lo aproximado.
  const approxDurations = useMemo(() => buildApproxDurations(placesForCalc, segmentModes), [placesForCalc, segmentModes])
  const effectiveSegmentDurations = useMemo(
    () => mergeSegmentDurations(approxDurations, segmentDurations),
    [approxDurations, segmentDurations],
  )

  const { arrivals, overflowIds, lateFixed } = useMemo(
    () => estimateArrivals(
      placesForCalc, effectiveSegmentDurations,
      isToday
        ? { nowMin, visitedIds, dayEndMin: effectiveDayEndMin, defaultStartMin: effectiveDayStartMin, firstLegTravelMin: firstLeg.min ?? undefined }
        : { dayEndMin: effectiveDayEndMin, defaultStartMin: effectiveDayStartMin },
    ),
    [placesForCalc, effectiveSegmentDurations, isToday, nowMin, visitedIds, effectiveDayEndMin, effectiveDayStartMin, firstLeg.min],
  )

  // Resumen honesto del día (trayectos + visitas + hora de fin) — mismo motor
  // que el sheet móvil (computeDaySummary), reutilizando `arrivals` de arriba.
  const daySummary = useMemo(
    () => computeDaySummary(placesForCalc, effectiveSegmentDurations, arrivals),
    [placesForCalc, effectiveSegmentDurations, arrivals],
  )

  // Sugeridor de saltos: mismas entradas que el cronograma de arriba, más
  // cierres (closingByPlaceId) y ⭐ — decide qué paradas no van a caber.
  const skipSuggestions = useMemo(
    () => suggestSkips({
      places: placesForCalc, segmentDurations: effectiveSegmentDurations,
      closingByPlaceId: closingByPlaceId ?? {},
      dayEndMin: effectiveDayEndMin,
      defaultStartMin: effectiveDayStartMin,
      ...(isToday ? { nowMin, visitedIds } : {}),
    }),
    [placesForCalc, effectiveSegmentDurations, closingByPlaceId, effectiveDayEndMin, effectiveDayStartMin, isToday, nowMin, visitedIds],
  )
  const otherDaysForMove = useMemo(
    () => allDays
      .filter(d => d.id !== day.id)
      .map(d => ({ id: d.id, day_number: d.day_number, date: d.date, places: allItemsForCalc[d.id] ?? [] })),
    [allDays, allItemsForCalc, day.id],
  )
  // Nº de paradas afectadas por el sugeridor — badge visible aunque el día
  // esté colapsado (el banner en sí solo se ve al expandir el cuerpo).
  const skipCount = useMemo(() => countSkipSuggestions(skipSuggestions), [skipSuggestions])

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
        'rounded-2xl bg-surface transition-shadow duration-200 overflow-hidden',
        isOver ? 'shadow-card-hover' : 'shadow-card',
      )}
      style={isOver ? { outline: `2px solid ${dayColor}`, outlineOffset: 0 } : undefined}
    >
      {/* ── Accent top line ─── */}
      <div className="h-[3px]" style={{ background: dayColor }} />

      {/* ── Header ─────────────────────────────────────── */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setCollapsed(v => !v)}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            setCollapsed(v => !v)
          }
        }}
        className="w-full text-left group cursor-pointer select-none"
      >
        {/* ── Portada (Feature G) ─────────────────────────
              Foto (⭐ del día > primera con foto > degradado del color del
              día). Aspect más generoso con el día expandido ("activo" en
              pantalla); más fino colapsado — sigue de preview sin ocupar
              tanto espacio en la lista. */}
        <div className="relative w-full overflow-hidden" style={{ aspectRatio: collapsed ? '16/5' : '16/7' }}>
          {bannerPhoto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={bannerPhoto} alt="" className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <div className="absolute inset-0" style={{ background: `linear-gradient(135deg, ${dayColor}, ${dayColor}99)` }} />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-ink/70 via-ink/25 to-transparent" />
          <div className="relative flex h-full flex-col justify-between p-3">
            {/* Solo la INICIAL en mayúscula (no CSS capitalize: "4 de
                noviembre" tiene preposición, y el título es texto libre del
                usuario — un capitalize por palabra escribía "4 De Noviembre"
                y "Shibuya Y Harajuku"). */}
            {day.date && (
              <p className="text-[11px] font-medium text-white/80">{dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1)}</p>
            )}
            <p className="truncate font-display text-[19px] font-bold leading-tight text-white">
              Día {day.day_number}{day.title ? ` · ${day.title}` : ''}
            </p>
          </div>
        </div>

        {/* ── Chips de resumen (Feature G) — mismo computeDaySummary que ya
              usaba esta cabecera; se quitaron del texto plano de abajo para
              no repetir el mismo dato dos veces en pantalla. */}
        {places.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 px-4 pt-2.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-surface-subtle px-2 py-1 text-[11px] font-medium text-ink-muted">
              {places.length} {places.length === 1 ? 'lugar' : 'lugares'}
            </span>
            {places.length >= 2 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-surface-subtle px-2 py-1 text-[11px] font-medium text-ink-muted">
                <Footprints size={11} />
                {daySummary.trekIsEstimate ? '~' : ''}{fmtDur(daySummary.totalTrekMin)} a pie
              </span>
            )}
            {daySummary.endMin != null && (
              <span className="inline-flex items-center gap-1 rounded-full bg-surface-subtle px-2 py-1 text-[11px] font-medium text-ink-muted">
                <Clock size={11} />
                Fin {daySummary.endIsEstimate ? '~' : ''}{fmtHM(daySummary.endMin)}
              </span>
            )}
            {/* Ronda R (R3) — chip discreto de documentos vinculados a este
                día (icono lucide, nunca emoji-como-icono, regla de la casa). */}
            {documentCount > 0 && (
              <span
                className="inline-flex items-center gap-1 rounded-full bg-surface-subtle px-2 py-1 text-[11px] font-medium text-ink-muted"
                title={`${documentCount} ${documentCount === 1 ? 'documento vinculado' : 'documentos vinculados'} a este día`}
              >
                <FileText size={11} />
                {documentCount}
              </span>
            )}
          </div>
        )}

        <div className="flex items-center gap-3 px-4 py-3">
          {/* Color dot (aligned to rail at 19px) */}
          <div className="flex-shrink-0 w-10 flex items-center justify-center">
            <div
              className="w-2.5 h-2.5 rounded-full ring-[3px] ring-surface"
              style={{ background: dayColor }}
            />
          </div>

          {/* Meta — el día/fecha/título ya se muestran en la portada de arriba */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              {places.length > 0 && (
                <span className="inline-flex items-center gap-1 text-[11px] text-ink-faint">
                  <Clock size={11} />
                  {daySummary.dwellIsEstimate ? '~' : ''}{fmtDur(daySummary.totalDwellMin)}
                </span>
              )}
              {hasCost && (
                <>
                  <span className="text-ink-faint/30">·</span>
                  <span className="text-[11px] font-semibold" style={{ color: dayColor }}>
                    {symbol} {totalCost.toLocaleString('es-ES')}
                  </span>
                </>
              )}
              <DayWeatherBadge
                date={day.date}
                lat={weatherAnchor?.lat ?? null}
                lng={weatherAnchor?.lng ?? null}
              />
              {permClosedCount > 0 && (
                <>
                  <span className="text-ink-faint/30">·</span>
                  <span
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 dark:text-red-400"
                    title={`${permClosedCount} ${permClosedCount === 1 ? 'lugar está cerrado permanentemente' : 'lugares están cerrados permanentemente'}`}
                  >
                    <AlertTriangle size={11} />
                    {permClosedCount === 1 ? '1 cerrado' : `${permClosedCount} cerrados`}
                  </span>
                </>
              )}
              {closedCount > 0 && (
                <>
                  <span className="text-ink-faint/30">·</span>
                  <span
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400"
                    title={`${closedCount} ${closedCount === 1 ? 'lugar suele estar cerrado' : 'lugares suelen estar cerrados'} este día`}
                  >
                    <AlertTriangle size={11} />
                    {closedCount === 1 ? '1 cierre' : `${closedCount} cierres`}
                  </span>
                </>
              )}
              {skipCount > 0 && (
                <>
                  <span className="text-ink-faint/30">·</span>
                  <span
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400"
                    title={`El sugeridor tiene ${skipCount} ${skipCount === 1 ? 'sugerencia' : 'sugerencias'} para este día — expándelo para verla${skipCount === 1 ? '' : 's'}`}
                  >
                    <AlertTriangle size={11} />
                    {skipCount} {skipCount === 1 ? 'sugerencia' : 'sugerencias'}
                  </span>
                </>
              )}
              {isToday && (
                <>
                  <span className="text-ink-faint/30">·</span>
                  <button
                    onClick={e => { e.stopPropagation(); toggleLiveGps() }}
                    className={cn(
                      'inline-flex items-center gap-1 text-[11px] font-semibold px-1.5 py-0.5 rounded-full transition-colors',
                      gps.enabled ? 'bg-brand-400 text-white' : 'text-ink-faint hover:text-ink-muted hover:bg-ink/[0.05]',
                    )}
                    title={gps.enabled ? 'GPS en vivo activado — toca para apagar' : 'Activar GPS en vivo: ancla la hora en tu posición real, no en que ya estás en el sitio'}
                  >
                    <MapPin size={10} />
                    En vivo
                  </button>
                </>
              )}
              {canEdit ? (
                <DayTitleEditor dayId={day.id} tripId={tripId} initialTitle={day.title} dayColor={dayColor} onPatched={onDayPatched} />
              ) : day.title ? (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink-muted italic">
                  <span className="text-ink-faint/30">·</span>{day.title}
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-1 flex-shrink-0">
            {gmapsUrl && (
              <button
                onClick={e => { e.stopPropagation(); track('gmaps_day_opened'); window.open(gmapsUrl, '_blank', 'noopener,noreferrer') }}
                title="Abrir la ruta del día en Google Maps"
                className="p-1.5 rounded-lg text-ink-faint hover:text-ink hover:bg-surface-subtle transition-colors"
              >
                <MapIcon size={13} />
              </button>
            )}
            {canEdit && canUndoOptimize && onUndoOptimize ? (
              <button
                onClick={e => { e.stopPropagation(); onUndoOptimize(day.id) }}
                title="Restaurar el orden anterior"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-ink-muted hover:text-ink px-2 py-1 rounded-lg hover:bg-surface-subtle transition-colors"
              >
                <Undo2 size={12} />
                <span className="hidden sm:inline">Deshacer</span>
              </button>
            ) : canEdit && optimizable && onOptimizeDay ? (
              <button
                onClick={e => { e.stopPropagation(); onOptimizeDay(day.id) }}
                title="Reordenar las paradas por cercanía"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-ink-muted hover:text-ink px-2 py-1 rounded-lg hover:bg-surface-subtle transition-colors"
              >
                <Route size={12} />
                <span className="hidden sm:inline">Optimizar ruta</span>
              </button>
            ) : null}
            {canEdit && hasMissingDuration && (
              <DurationsAIButton tripId={tripId} dayId={day.id} onAdjusted={onDurationsAdjusted} />
            )}
            {canEdit && onDayRestored && (
              <DayHistoryButton
                tripId={tripId}
                dayId={day.id}
                dayNumber={day.day_number}
                placesCount={places.length}
                onRestored={onDayRestored}
              />
            )}
            {canEdit && (
              <DayScheduleEditor
                dayId={day.id}
                tripId={tripId}
                startOverride={day.day_start_min}
                endOverride={day.day_end_min}
                tripStartMin={tripDayStartMin}
                tripEndMin={tripDayEndMin}
                onPatched={onDayPatched}
              />
            )}
            <ChevronDown
              size={14}
              className={cn(
                'text-ink-faint/50 flex-shrink-0 transition-[transform,color] duration-200 group-hover:text-ink-faint',
                collapsed && 'rotate-180',
              )}
            />
          </div>
        </div>
      </div>

      {/* ── Body ───────────────────────────────────────── */}
      {!collapsed && (
        <div className="px-4 pb-5 pt-2">

          {/* Sugeridor de saltos: paradas que no van a caber hoy */}
          <SkipSuggestionsBanner
            dayId={day.id}
            tripId={tripId}
            places={places}
            suggestions={skipSuggestions}
            otherDays={otherDaysForMove}
            onPlaceDeleted={onPlaceDeleted}
            onPlaceAdded={onPlaceAdded}
            canEdit={canEdit}
          />

          {/* Transport departing today (from the Transporte section, matched by date) */}
          {transportToday.map(t => <TransportBanner key={t.id} flight={t} />)}

          {/* Check-in banner — en día normal de llegada va arriba (te instalas y
              luego sales). En día de cambio de hotel, el check-in de la tarde
              se pinta DESPUÉS de la línea de tiempo, detrás del checkout de la
              mañana, para respetar el orden temporal de ambos eventos. */}
          {checkInDay && !transitionDay && <CheckInBanner accommodation={checkInDay} />}

          {/* ── Timeline ───────────────────────────────── */}
          <div
            ref={setNodeRef}
            className="relative"
          >
            {/* Vertical line — behind everything (aligns with badge center w-10) */}
            {(places.length > 0 || stayForDay || checkOutDay) && (
              <div
                className="absolute left-[19px] top-4 bottom-4 w-0.5 rounded-full z-0"
                style={{ background: `${dayColor}30` }}
              />
            )}

            {/* Hotel pinned as first item when user is already checked in */}
            {(stayForDay || checkOutDay) && (
              <div className="mb-1">
                <HotelPinnedItem
                  accommodation={(checkOutDay ?? stayForDay)!}
                  dayColor={dayColor}
                  isCheckOut={!!checkOutDay}
                  onFocus={loc => onPlaceFocus?.({
                    id: `hotel-${(checkOutDay ?? stayForDay)!.id}`,
                    trip_id: tripId,
                    trip_day_id: day.id,
                    title: loc.name,
                    category: 'hotel',
                    notes: null, address: (checkOutDay ?? stayForDay)!.address,
                    start_time: null, end_time: null, duration_min: null, duration_source: null,
                    cost: null, is_shared: false, split_count: 1, paid_by: null,
                    segment_note: null, starred: false, next_mode: null,
                    lat: loc.lat, lng: loc.lng, google_place_id: null, photo_url: null,
                    sort_order: 0,
                  })}
                />
              </div>
            )}

            <SortableContext items={places.map(p => p.id)} strategy={verticalListSortingStrategy}>
              {places.map((place, i) => {
                const prevPlace = places[i - 1]
                const segKey    = prevPlace ? `${prevPlace.id}-${place.id}` : null
                return (
                  <Fragment key={place.id}>
                    {segKey && insertAfterId !== prevPlace.id && (
                      <SegmentConnector
                        mode={segmentModes[segKey] ?? 'WALKING'}
                        durationMin={effectiveSegmentDurations[segKey] ?? null}
                        isEstimate={segmentDurations[segKey] == null && effectiveSegmentDurations[segKey] != null}
                        transitSteps={segmentRoutes?.[segKey]?.steps}
                        fare={segmentRoutes?.[segKey]?.fare}
                        savedAt={segmentRoutes?.[segKey]?.savedAt}
                        online={online}
                        gmapsUrl={buildGoogleMapsUrl(place, segmentModes[segKey] ?? 'WALKING', prevPlace)}
                        onModeChange={mode => onSegmentModeChange(prevPlace.id, place.id, mode)}
                        note={place.segment_note}
                        toPlaceId={place.id}
                        tripId={tripId}
                        accent={dayColor}
                        onRouteFocus={() => onPlaceFocus?.(place)}
                        onInsertHere={canEdit ? () => setInsertAfterId(prevPlace.id) : undefined}
                        canEdit={canEdit}
                      />
                    )}
                    {canEdit && segKey && insertAfterId === prevPlace.id && (
                      <div className="pl-[52px] py-2">
                        <AddPlaceInline
                          tripId={tripId}
                          dayId={day.id}
                          maxSortOrder={(prevPlace.sort_order + place.sort_order) / 2 - 1}
                          destination={destination}
                          biasLat={prevPlace.lat}
                          biasLng={prevPlace.lng}
                          nightStay={nightStay}
                          autoFocus
                          onAdded={p => {
                            setInsertAfterId(null)
                            onPlaceAdded(day.id, {
                              id: p.id, trip_id: tripId, trip_day_id: day.id,
                              title: p.title, category: p.category as PlaceCategory,
                              notes: null, address: p.address ?? null, start_time: null, end_time: null,
                              duration_min: null, duration_source: null, cost: null, is_shared: false, split_count: 1, paid_by: null,
                              segment_note: null, starred: false, next_mode: null,
                              lat: p.lat ?? null, lng: p.lng ?? null,
                              google_place_id: p.googlePlaceId ?? null,
                              photo_url: p.photoUrl ?? null,
                              sort_order: p.sort_order,
                            })
                            // Imputación de estancia en segundo plano ("agregar aquí")
                            // — la sincronización en vivo parchea al terminar.
                            import('@/app/actions/places').then(({ estimateDurationForPlace }) =>
                              estimateDurationForPlace(p.id, tripId)
                            ).catch(() => { /* best-effort */ })
                          }}
                          onCancel={() => setInsertAfterId(null)}
                        />
                      </div>
                    )}
                    <PlaceItem
                      place={place}
                      tripId={tripId}
                      orderNumber={i + 1}
                      dayColor={dayColor}
                      onFocus={onPlaceFocus}
                      onDelete={handlePlaceDelete}
                      onExpenseChange={onExpenseChange}
                      ownerId={ownerId}
                      members={members}
                      viewerId={viewerId}
                      onDurationChange={onDurationChange}
                      onPlacePatched={onPlacePatched}
                      getMoveData={getMoveData}
                      onMove={onMovePlace}
                      closedWarning={closedPlaceIds?.has(place.id)}
                      permanentlyClosed={permanentlyClosedIds?.has(place.id)}
                      estimatedArrival={!overflowIds.has(place.id) && arrivals[place.id] != null ? fmtHM(arrivals[place.id]) : undefined}
                      overflow={overflowIds.has(place.id)}
                      fixedLate={lateFixed[place.id] != null ? fmtHM(lateFixed[place.id]) : undefined}
                      closingStatus={lateArrival(arrivals[place.id], closingByPlaceId?.[place.id]) ?? undefined}
                      closingTime={closingByPlaceId?.[place.id] != null ? fmtHM(closingByPlaceId[place.id]) : undefined}
                      highlighted={highlightedPlaceId === place.id}
                      liveGpsMin={gps.enabled && anchorPlace?.id === place.id ? firstLeg.min : undefined}
                      canEdit={canEdit}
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

          {/* Check-in de la tarde en día de cambio de hotel — después del
              checkout de la mañana, antes de "Volver al hotel". */}
          {checkInDay && transitionDay && <CheckInBanner accommodation={checkInDay} />}

          {/* ── Volver al hotel ────────────────────────── */}
          {/* Duermes esta noche en el check-in de hoy si lo hay (día de cambio
              de hotel incluido) — solo si no hay ninguno se cae al hotel que
              sigues teniendo o del que sales, para no ocultar el botón el
              último día de una estancia sin nada reservado después. */}
          {canEdit && (stayForDay || checkInDay || checkOutDay) && (
            <ReturnToHotelButton
              accommodation={(nightStay ?? checkOutDay ?? stayForDay)!}
              tripId={tripId}
              dayId={day.id}
              maxSortOrder={maxSortOrder}
              onAdded={place => onPlaceAdded(day.id, place)}
            />
          )}

          {/* ── Add buttons ────────────────────────────── */}
          {canEdit && (
          <div className="mt-3 space-y-2 pl-[52px]">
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
              allTripPlaces={allTripPlaces}
            />
            <AddPlaceInline
              tripId={tripId}
              dayId={day.id}
              maxSortOrder={maxSortOrder}
              destination={destination}
              biasLat={lastPlace?.lat ?? nightStay?.lat}
              biasLng={lastPlace?.lng ?? nightStay?.lng}
              nightStay={nightStay}
              onAdded={place => {
                onPlaceAdded(day.id, {
                  id: place.id, trip_id: tripId, trip_day_id: day.id,
                  title: place.title, category: place.category as PlaceCategory,
                  notes: null, address: place.address ?? null, start_time: null, end_time: null,
                  duration_min: null, duration_source: null, cost: null, is_shared: false, split_count: 1, paid_by: null,
                  segment_note: null, starred: false, next_mode: null,
                  lat: place.lat ?? null, lng: place.lng ?? null,
                  google_place_id: place.googlePlaceId ?? null,
                  photo_url: place.photoUrl ?? null,
                  sort_order: place.sort_order,
                })
                // Imputación de estancia en segundo plano ("agregar aquí")
                // — la sincronización en vivo parchea al terminar.
                import('@/app/actions/places').then(({ estimateDurationForPlace }) =>
                  estimateDurationForPlace(place.id, tripId)
                ).catch(() => { /* best-effort */ })
              }}
            />
            {foodAnchor && (
              <button
                onClick={() => setFoodOpen(true)}
                className="flex items-center gap-2 w-full px-3 py-2 text-sm text-orange-600 dark:text-orange-300 hover:bg-orange-50 dark:hover:bg-orange-500/10 rounded-xl transition-colors"
              >
                <Utensils size={15} />
                Sugerir comida cerca
              </button>
            )}
          </div>
          )}

          <NearbyFoodSheet
            open={foodOpen}
            center={foodAnchor ? { lat: foodAnchor.lat!, lng: foodAnchor.lng! } : null}
            days={[{ ...day, places }]}
            tripId={tripId}
            fixedDayId={day.id}
            onClose={() => setFoodOpen(false)}
            onAdded={(dayId, place) => onPlaceAdded(dayId, place)}
          />
        </div>
      )}
    </div>
  )
}

// ─── Transport banner (derived from the Transporte section, shown on its date) ──

function TransportBanner({ flight }: { flight: Flight }) {
  const meta = TRANSPORT_CONFIG[(flight.transport_type as TransportType) ?? 'flight'] ?? TRANSPORT_CONFIG.flight
  const Icon = meta.icon
  const from = flight.departure_airport || flight.departure_city
  const to   = flight.arrival_airport || flight.arrival_city
  const time = flight.departure_time ? flight.departure_time.slice(0, 5) : null
  return (
    <div className="flex items-center gap-2.5 px-3 py-2 mb-3 rounded-xl bg-surface-muted border border-ink/[0.06]">
      <div className={cn('w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0', meta.tile)}>
        <Icon size={13} className={meta.color} />
      </div>
      <div className="flex-1 min-w-0 flex items-center gap-1.5 text-[11.5px] text-ink-muted">
        <span className="font-semibold">
          {[flight.airline, flight.flight_number].filter(Boolean).join(' ') || meta.label}
        </span>
        {(from || to) && (
          <span className="flex items-center gap-1 text-ink-faint truncate">
            <span>·</span>
            <span className="truncate">{from}</span>
            {to && <><ArrowRight size={10} className="flex-shrink-0" /><span className="truncate">{to}</span></>}
          </span>
        )}
      </div>
      {time && <span className="text-[11px] tabular-nums text-ink-faint flex-shrink-0">{time}</span>}
    </div>
  )
}

// ─── Check-in banner (compact notice — el hotel al que se llega hoy) ──────────

function CheckInBanner({ accommodation }: { accommodation: Accommodation }) {
  const time = accommodation.check_in_time?.slice(0, 5)
  return (
    <div className="flex items-center gap-2.5 px-3 py-2 mb-3 rounded-xl bg-surface-muted border border-ink/[0.06]">
      <BedDouble size={13} className="text-ink-faint flex-shrink-0" />
      <div className="flex-1 min-w-0">
        <span className="text-[11px] font-semibold text-ink-muted">Check-in · </span>
        <span className="text-[11px] text-ink-muted truncate">{accommodation.name}</span>
      </div>
      {/* Sin check_in_time real, "por la tarde" es solo una etiqueta visual —
          nunca se persiste una hora inventada. */}
      <span className="text-[11px] text-ink-faint flex-shrink-0 tabular-nums">{time ?? 'por la tarde'}</span>
    </div>
  )
}

// ─── Return to hotel button ───────────────────────────────────────────────────

function ReturnToHotelButton({
  accommodation, tripId, dayId, maxSortOrder, onAdded,
}: {
  accommodation: Accommodation
  tripId: string
  dayId: string
  maxSortOrder: number
  onAdded: (place: Place) => void
}) {
  const [loading, setLoading] = useState(false)

  const handleClick = async () => {
    setLoading(true)
    try {
      const { id } = await createPlace({
        tripId,
        dayId,
        title:      accommodation.name,
        category:   'hotel',
        maxSortOrder,
        address:    accommodation.address ?? undefined,
        lat:        accommodation.lat ?? undefined,
        lng:        accommodation.lng ?? undefined,
      })
      // XP/insignias/plantilla fuera del camino crítico (sin esperar).
      afterPlaceCreated(tripId).catch(() => {})
      onAdded({
        id,
        trip_id:        tripId,
        trip_day_id:    dayId,
        title:          accommodation.name,
        category:       'hotel',
        notes:          null,
        address:        accommodation.address,
        start_time:     null,
        end_time:       null,
        duration_min:   null,
        duration_source: null,
        cost:           null,
        is_shared:      false,
        split_count:    1,
        paid_by:        null,
        segment_note:   null,
        starred:        false,
        next_mode:      null,
        lat:            accommodation.lat,
        lng:            accommodation.lng,
        google_place_id: null,
        photo_url:      null,
        sort_order:     maxSortOrder + 1,
      })
      toast.success('Hotel añadido al itinerario')
    } catch {
      toast.error('No se pudo añadir el hotel')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="mt-2 pl-[52px]">
      <button
        onClick={handleClick}
        disabled={loading}
        className="flex items-center gap-2 w-full px-3 py-2 text-sm text-blue-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/20 rounded-xl transition-colors"
      >
        {loading ? (
          <span className="w-3.5 h-3.5 flex-shrink-0 block rounded-full border-2 border-blue-300 border-t-blue-500 animate-spin" />
        ) : (
          <BedDouble size={14} className="flex-shrink-0" />
        )}
        <span className="truncate">Volver al hotel · {accommodation.name}</span>
      </button>
    </div>
  )
}

// ─── Day title inline editor ──────────────────────────────────────────────────

function DayTitleEditor({
  dayId, tripId, initialTitle, dayColor, onPatched,
}: {
  dayId: string
  tripId: string
  initialTitle: string | null
  dayColor: string
  onPatched?: (dayId: string, patch: DayPatch) => void
}) {
  const [editing, setEditing] = useState(false)
  const [title,   setTitle]   = useState(initialTitle ?? '')
  const [saved,   setSaved]   = useState(initialTitle ?? '')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => { if (editing) inputRef.current?.focus() }, [editing])

  const commit = async () => {
    setEditing(false)
    const trimmed = title.trim()
    if (trimmed === saved) return
    const prev = saved
    setSaved(trimmed)
    onPatched?.(dayId, { title: trimmed || null })
    try { await updateDayTitle(dayId, tripId, trimmed || null) }
    catch { setSaved(prev); setTitle(prev); onPatched?.(dayId, { title: prev || null }) }
  }

  if (editing) {
    return (
      <div
        className="mt-0.5"
        onClick={e => e.stopPropagation()}
        onMouseDown={e => e.stopPropagation()}
      >
        <input
          ref={inputRef}
          value={title}
          onChange={e => setTitle(e.target.value)}
          onBlur={commit}
          onKeyDown={e => {
            if (e.key === 'Enter')  { e.preventDefault(); commit() }
            if (e.key === 'Escape') { setEditing(false); setTitle(saved) }
            e.stopPropagation()
          }}
          placeholder="Añadir título al día…"
          maxLength={80}
          className="w-full text-[11px] font-medium bg-transparent border-0 border-b focus:outline-none text-ink-muted placeholder:text-ink-faint/50 pb-0.5"
          style={{ borderBottomColor: dayColor + '60' }}
        />
      </div>
    )
  }

  return (
    <button
      onClick={e => { e.stopPropagation(); setEditing(true) }}
      onMouseDown={e => e.stopPropagation()}
      className="inline-flex items-center gap-1.5 text-[11px] font-medium transition-colors"
    >
      <span className="text-ink-faint/30">·</span>
      {saved ? (
        <span className="text-ink-muted hover:text-ink italic">{saved}</span>
      ) : (
        <span className="text-ink-faint/40 hover:text-ink-faint">+ Título</span>
      )}
    </button>
  )
}

// ─── Ajustar duraciones con IA (por día) ────────────────────────────────────────

function DurationsAIButton({ tripId, dayId, onAdjusted }: {
  tripId: string
  dayId: string
  onAdjusted?: (updated: AdjustedDuration[]) => void
}) {
  const [loading, setLoading] = useState(false)

  const run = async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (loading) return
    setLoading(true)
    try {
      const { adjusted, updated } = await estimateDurationsAI(tripId, dayId)
      if (adjusted > 0) {
        onAdjusted?.(updated)
        toast.success(`${adjusted} ${adjusted === 1 ? 'duración ajustada' : 'duraciones ajustadas'}`)
      } else {
        toast('No se pudo ajustar ninguna duración')
      }
    } catch {
      toast.error('No se pudo ajustar duraciones con IA')
    } finally {
      setLoading(false)
    }
  }

  return (
    <button
      onClick={run}
      disabled={loading}
      title="Ajustar duraciones con IA"
      className="p-1.5 rounded-lg text-ink-faint hover:text-brand-400 hover:bg-brand-50 transition-colors disabled:opacity-70"
    >
      {loading ? <TabiLoader size={14} variant="tumble" /> : <Sparkles size={13} />}
    </button>
  )
}

// ─── Horario del día (inicio + fin, override por día) ──────────────────────────

function DayScheduleEditor({
  dayId, tripId, startOverride, endOverride, tripStartMin, tripEndMin, onPatched,
}: {
  dayId: string
  tripId: string
  /** day.day_start_min — null significa que hereda el del viaje. */
  startOverride: number | null
  /** day.day_end_min — null significa que hereda el del viaje. */
  endOverride: number | null
  tripStartMin: number
  tripEndMin: number
  onPatched?: (dayId: string, patch: DayPatch) => void
}) {
  const [open, setOpen] = useState(false)
  const [savingStart, setSavingStart] = useState(false)
  const [savingEnd, setSavingEnd] = useState(false)
  const effectiveStartMin = startOverride ?? tripStartMin
  const effectiveEndMin = endOverride ?? tripEndMin
  const customized = startOverride != null || endOverride != null
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onOutside = (e: MouseEvent) => { if (!wrapRef.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', onOutside)
    return () => document.removeEventListener('mousedown', onOutside)
  }, [open])

  const saveStart = async (minutes: number | null) => {
    setSavingStart(true)
    onPatched?.(dayId, { day_start_min: minutes })
    try { await updateDayStartOverride(dayId, tripId, minutes) }
    catch { onPatched?.(dayId, { day_start_min: startOverride }); toast.error('No se pudo guardar el inicio del día') }
    finally { setSavingStart(false) }
  }
  const saveEnd = async (minutes: number | null) => {
    setSavingEnd(true)
    onPatched?.(dayId, { day_end_min: minutes })
    try { await updateDayEndOverride(dayId, tripId, minutes) }
    catch { onPatched?.(dayId, { day_end_min: endOverride }); toast.error('No se pudo guardar el fin del día') }
    finally { setSavingEnd(false) }
  }

  return (
    <div ref={wrapRef} className="relative" onClick={e => e.stopPropagation()} onMouseDown={e => e.stopPropagation()}>
      <button
        onClick={() => setOpen(v => !v)}
        title={`Horario del día: ${fmtHM(effectiveStartMin)}–${fmtHM(effectiveEndMin)}${customized ? ' (personalizado)' : ' (del viaje)'}`}
        className={cn(
          'p-1.5 rounded-lg transition-colors',
          customized ? 'text-brand-400' : 'text-ink-faint hover:text-ink hover:bg-surface-subtle',
        )}
      >
        <Clock size={13} />
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1 z-20 w-60 bg-surface rounded-xl border border-ink/[0.08] shadow-card p-3 space-y-3">
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold text-ink-muted">Este día empieza a las…</p>
            <input
              type="time"
              defaultValue={fmtHM(effectiveStartMin)}
              disabled={savingStart}
              onChange={e => {
                const m = parseHM(e.target.value)
                if (m != null) saveStart(m)
              }}
              className="w-full px-2 py-1.5 text-sm bg-surface-subtle border border-ink/[0.08] rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-400/30 text-ink"
            />
            {startOverride != null && (
              <button
                onClick={() => saveStart(null)}
                disabled={savingStart}
                className="text-[11px] font-semibold text-brand-500 hover:text-brand-600 transition-colors"
              >
                Heredar del viaje ({fmtHM(tripStartMin)})
              </button>
            )}
          </div>
          <div className="space-y-1.5 pt-2.5 border-t border-ink/[0.06]">
            <p className="text-[11px] font-semibold text-ink-muted">Este día termina a las…</p>
            <input
              type="time"
              defaultValue={fmtHM(effectiveEndMin)}
              disabled={savingEnd}
              onChange={e => {
                const m = parseHM(e.target.value)
                if (m != null) saveEnd(m)
              }}
              className="w-full px-2 py-1.5 text-sm bg-surface-subtle border border-ink/[0.08] rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-400/30 text-ink"
            />
            {endOverride != null && (
              <button
                onClick={() => saveEnd(null)}
                disabled={savingEnd}
                className="text-[11px] font-semibold text-brand-500 hover:text-brand-600 transition-colors"
              >
                Heredar del viaje ({fmtHM(tripEndMin)})
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

