'use client'
import { Fragment, useState, useMemo, useEffect } from 'react'
import { motion } from 'framer-motion'
import { Clock, MapPin, StickyNote, Wallet, Navigation, Check, Plane, TrainFront, TrainFrontTunnel, Bus, ArrowRight, Star, Footprints, Route, Undo2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { type DayWithPlaces, type Place } from '@/lib/trips/places'
import { type Flight, type TransportType, getTransportForDay } from '@/lib/trips/flights'
import { type TripWithStatus } from '@/lib/trips/queries'
import { type Accommodation } from '@/lib/trips/accommodations'
import { type PlaceMap } from '@/components/itinerary/ItineraryBoard'
import { type BudgetMember } from '@/lib/trips/budget'
import { DAY_COLORS, TRAVEL_MODE_CONFIG, type TravelMode } from '@/lib/trips/routes'
import { CATEGORY_CONFIG } from '@/components/itinerary/categoryConfig'
import { estimateArrivals, computeDaySummary, buildApproxDurations, mergeSegmentDurations, effectiveDwellMin, firstLiveAnchorPlace, fmtHM, haversineKm, DEFAULT_TRAVEL_MIN } from '@/lib/trips/schedule'
import { usePhotoRetry } from '@/hooks/usePhotoRetry'
import { useLiveGps } from '@/hooks/useLiveGps'
import { useLiveFirstLeg } from '@/hooks/useLiveFirstLeg'
import { useCurrency, currencySymbol } from '@/lib/context/CurrencyContext'
import { tapLight } from '@/lib/haptics'
import { toast } from 'sonner'
import { TodaySection } from '@/components/trips/TodaySection'
import { WishlistSection } from '@/components/trips/WishlistSection'
import { BudgetTab } from '@/components/trips/BudgetTab'
import { ReactionRow } from '@/components/map/ReactionRow'
import { type TripSocial, type VoteSummary } from '@/app/actions/social'
import { TransitStepsCard } from '@/components/itinerary/TransitStepsCard'
import { type SegmentRoute } from '@/lib/offline/segmentRoutes'
import { fmtFare } from '@/lib/trips/segments'
import { buildGoogleMapsUrl } from '@/lib/maps/gmapsDirections'

// Pestañas del sheet (Ronda N, V2c, "prototipo real v1") — Itinerario es la
// lista de siempre; Hoy/Deseos/Gastos reutilizan TAL CUAL los componentes de
// página completa (mismos props que ya usa TripDetailView), con el mapa
// siempre detrás. Constante de módulo: identidad estable para el .map() de abajo.
const SHEET_TABS = [
  { id: 'itinerary', label: 'Itinerario' },
  { id: 'today',     label: 'Hoy' },
  { id: 'wishlist',  label: 'Deseos' },
  { id: 'budget',    label: 'Gastos' },
] as const
type SheetTab = typeof SHEET_TABS[number]['id']

// Fallbacks estables (constantes de módulo, no lambdas nuevas por render) para
// cuando el llamador no pasa onAssignedToDay/onCurrencyChange — en producción
// TripDetailView siempre los pasa; esto es solo red de seguridad de tipos.
const NOOP_ASSIGN_TO_DAY = () => {}
const NOOP_CURRENCY_CHANGE = () => {}

/** Mismo estilo que fmtDur en DayColumn/SegmentConnector/DirectionsPanel (Xh Ymin). */
const fmtDur = (min: number) =>
  min >= 60
    ? `${Math.floor(min / 60)}h${min % 60 > 0 ? ` ${min % 60}min` : ''}`
    : `${min} min`

/** Mismo criterio que SegmentConnector/DirectionsPanel: metros bajo 1km, un decimal en km. */
const fmtKm = (km: number) => (km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`)

interface Props {
  tripId: string
  days: DayWithPlaces[]
  flights?: Flight[]
  onPlaceFocus: (place: Place) => void
  bottomOffset?: number
  /** Duraciones de trayecto por tramo (`${fromId}-${toId}` → min) para estimar
   *  mejor la hora de llegada. Si falta, se usa un salto por defecto. */
  segmentDurations?: Record<string, number | null>
  /** Modo de trayecto por tramo (`${fromId}-${toId}` → modo), hidratado de
   *  next_mode — de solo lectura aquí, el picker vive en la lista del itinerario. */
  segmentModes?: Record<string, TravelMode>
  /** F5 — línea/sentido/paradas/tarifa por tramo transit, única fuente en
   *  TripDetailView (antes el MapPanel móvil no alimentaba nada de esto). */
  segmentRoutes?: Record<string, SegmentRoute>
  /** F5 — señal online/offline única de TripDetailView; también hilo hasta el
   *  TodaySection embebido en la pestaña Hoy del sheet. */
  online?: boolean
  /** Fin del día por defecto del viaje (min desde medianoche) — cada día puede anularlo. */
  tripDayEndMin?: number
  /** Inicio del día por defecto del viaje (min desde medianoche) — cada día puede anularlo. */
  tripDayStartMin?: number
  /** Día a abrir al montar (p. ej. el último visto en la lista del itinerario).
   *  Solo se lee al montar — el sheet se remonta entero al cambiar de pestaña,
   *  así que no hace falta sincronizar en caliente. */
  initialActiveId?: string
  /** Se llama cuando el usuario cambia de día en el sheet, para que la lista
   *  del itinerario pueda abrir en el mismo día al volver a esa pestaña. */
  onActiveChange?: (id: string) => void
  /** "Optimizar ruta" / "Deshacer" — fuente única en TripDetailView (useDayOptimizer), compartida con el itinerario. */
  onOptimizeDay?: (dayId: string) => void
  onUndoOptimize?: (dayId: string) => void
  undoByDay?: Record<string, Place[]>
  /** Ronda I — false para un colaborador 'viewer': sin "Optimizar ruta"/"Deshacer". */
  canEdit?: boolean
  /** Ronda N — true mientras la previa (PlacePreviewCard) o la ficha rica del
   *  mapa están abiertas: fuerza el sheet a COLAPSADO para que no choquen
   *  visualmente. No impide que el usuario lo vuelva a abrir después. */
  forceCollapsed?: boolean
  /** Ronda N (V2a) — "Ver ruta" del conector entre dos paradas: pide a MapPanel
   *  (vía un `directionsRequest` con key incremental, mismo patrón que
   *  focusRequest) que abra el DirectionsPanel hacia esa parada. */
  onOpenDirections?: (placeId: string) => void
  /** Ronda N (V2c) — pestañas Hoy/Deseos/Gastos dentro del sheet: mismos props
   *  que ya usa TripDetailView para sus instancias de página completa. */
  trip?: TripWithStatus
  items?: PlaceMap
  stays?: Accommodation[]
  initialWishlist?: Place[]
  onAssignedToDay?: (place: Place, dayId: string) => void
  onCurrencyChange?: (currency: string) => void
  /** Ronda O — dueño del viaje, miembros y viewer, para el BudgetTab
   *  embebido en la pestaña Gastos. */
  ownerId?: string
  members?: BudgetMember[]
  viewerId?: string | null
  /** Ronda Q (Q5) — reacciones visibles (place_votes) para las tarjetas del
   *  sheet — única fuente en TripDetailView. */
  social?: TripSocial
  onVote?: (placeId: string, value: -1 | 0 | 1) => void
  /** Ronda R (R2) — hora de cierre por parada, para el TodaySection embebido
   *  en la pestaña Hoy ("{Lugar} cierra a las {hora}"). */
  closingByPlaceId?: Record<string, number>
}

// Exportado: MapPanel usa la misma cifra para dar margen extra al fitBounds
// inicial en móvil, así los pines no quedan detrás del sheet en modo medio.
export const MEDIO_RATIO = 0.55
const EASE_OUT = [0.23, 1, 0.32, 1] as const

const TRANSPORT: Record<TransportType, { label: string; icon: React.ElementType; tile: string; color: string }> = {
  flight:     { label: 'Vuelo',      icon: Plane,            tile: 'bg-sky-100 dark:bg-sky-500/15',     color: 'text-sky-600 dark:text-sky-300' },
  train:      { label: 'Tren',       icon: TrainFront,       tile: 'bg-emerald-100 dark:bg-emerald-500/15', color: 'text-emerald-600 dark:text-emerald-300' },
  shinkansen: { label: 'Shinkansen', icon: TrainFrontTunnel, tile: 'bg-rose-100 dark:bg-rose-500/15',   color: 'text-rose-600 dark:text-rose-300' },
  bus:        { label: 'Bus',        icon: Bus,              tile: 'bg-amber-100 dark:bg-amber-500/15', color: 'text-amber-600 dark:text-amber-300' },
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export function MobileMapDaySheet({ tripId, days, flights = [], onPlaceFocus, bottomOffset = 80, segmentDurations = {}, segmentModes = {}, segmentRoutes = {}, online = true, tripDayEndMin = 1320, tripDayStartMin = 540, initialActiveId, onActiveChange, onOptimizeDay, onUndoOptimize, undoByDay = {}, canEdit = true, forceCollapsed = false, onOpenDirections, trip, items = {}, stays = [], initialWishlist = [], onAssignedToDay, onCurrencyChange, ownerId, members = [], viewerId = null, social, onVote, closingByPlaceId }: Props) {
  const [sheetTab, setSheetTab] = useState<SheetTab>('itinerary')
  const tripCurrency = useCurrency()
  // F5 — qué conector tiene su "Detalles" (TransitStepsCard) desplegado; solo
  // uno a la vez, igual que el picker de modo de SegmentConnector.
  const [openDetailsKey, setOpenDetailsKey] = useState<string | null>(null)
  const firstId = useMemo(() => days.find(d => d.places.length > 0)?.id ?? days[0]?.id ?? '', [days])
  const [activeId, setActiveId] = useState(() =>
    initialActiveId && days.some(d => d.id === initialActiveId) ? initialActiveId : firstId,
  )
  // DOS alturas con snap por arrastre (Ronda N) — antes había un tercer estado
  // "expanded" (86%); "medio" (~55%) ya deja ver la lista entera con scroll,
  // así que ese tercer nivel sobraba y solo añadía un botón más que pulsar.
  const [mode, setMode] = useState<'collapsed' | 'medio'>('medio')
  // Ronda P (P7) — el colapso FORZADO (previa abierta) tiene que ser
  // INSTANTÁNEO. Con la animación normal de 360ms, un trace frame a frame
  // (getBoundingClientRect) confirmó que durante ~100-300ms el sheet seguía
  // visualmente expandido detrás de la previa recién abierta (que aparece
  // sin transición) — se leía como "la previa se abre superpuesta a la
  // lista", el bug reportado. El arrastre/tap del usuario NO tiene nada
  // compitiendo por esa transición, así que siguen animados como siempre.
  const [instantTransition, setInstantTransition] = useState(false)
  useEffect(() => {
    if (forceCollapsed) { setInstantTransition(true); setMode('collapsed') }
  }, [forceCollapsed])

  const active        = days.find(d => d.id === activeId) ?? days[0]
  // Memoizado: sin esto, cada render crea un array `[]` nuevo cuando el día
  // activo no tiene paradas, invalidando los useMemo/useEffect de abajo.
  const places        = useMemo(() => active?.places ?? [], [active])
  // Cronograma EN VIVO si el día activo es HOY: ancla en la hora actual desde la
  // primera parada sin visitar y recalcula al marcar visitado (mismo motor que
  // el itinerario). Otros días: estimación normal con los trayectos reales.
  const isToday = useMemo(() => {
    if (!active?.date) return false
    const n = new Date()
    return active.date === `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`
  }, [active?.date])
  const [nowMin, setNowMin] = useState(() => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() })
  useEffect(() => {
    if (!isToday) return
    const tick = () => { const d = new Date(); setNowMin(d.getHours() * 60 + d.getMinutes()) }
    tick()
    const id = setInterval(tick, 60_000)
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
  // Límite efectivo del día: el override del día manda; si no tiene, hereda el del viaje.
  const effectiveDayEndMin = active?.day_end_min ?? tripDayEndMin
  // Inicio efectivo del día: mismo hilo que el fin.
  const effectiveDayStartMin = active?.day_start_min ?? tripDayStartMin

  // GPS en vivo (Ronda E) — mismo cálculo que DayColumn: la parada ancla del
  // modo en vivo, modo = el del segmento entrante (prev→ancla) o a pie.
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
  // ruta real calculada todavía — lo real (segmentDurations) siempre pisa.
  const approxDurations = useMemo(() => buildApproxDurations(places, segmentModes), [places, segmentModes])
  const effectiveSegmentDurations = useMemo(
    () => mergeSegmentDurations(approxDurations, segmentDurations),
    [approxDurations, segmentDurations],
  )

  const { arrivals, overflowIds } = useMemo(
    () => estimateArrivals(
      places, effectiveSegmentDurations,
      isToday
        ? { nowMin, visitedIds, dayEndMin: effectiveDayEndMin, defaultStartMin: effectiveDayStartMin, firstLegTravelMin: firstLeg.min ?? undefined }
        : { dayEndMin: effectiveDayEndMin, defaultStartMin: effectiveDayStartMin },
    ),
    [places, effectiveSegmentDurations, isToday, nowMin, visitedIds, effectiveDayEndMin, effectiveDayStartMin, firstLeg.min],
  )
  const dayIndex      = Math.max(0, days.findIndex(d => d.id === active?.id))
  const dayColor      = DAY_COLORS[dayIndex % DAY_COLORS.length]
  const transportToday = getTransportForDay(flights, active?.date ?? null)

  // Resumen honesto del día (N2: vive en la barra colapsada — trayectos+visitas
  // ya no ocupan una fila propia en "medio", la fecha/nº de paradas/fin sí).
  const daySummary = useMemo(
    () => computeDaySummary(places, effectiveSegmentDurations, arrivals),
    [places, effectiveSegmentDurations, arrivals],
  )

  const activeDt = active?.date ? new Date(active.date + 'T00:00:00') : null
  const activeWd = activeDt ? cap(activeDt.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '')) : 'Día'
  const activeMd = activeDt ? `${activeDt.getDate()}/${activeDt.getMonth() + 1}` : String(active?.day_number ?? '')

  // "Optimizar ruta" — mismo criterio que el itinerario (DayColumn): al
  // menos 3 paradas con ubicación. onOptimizeDay/onUndoOptimize ya son
  // estables (useDayOptimizer en TripDetailView) — aquí solo se cierra sobre
  // `active.id`, que cambia poco (solo al cambiar de día en el sheet).
  const optimizable = places.filter(p => p.lat != null && p.lng != null).length >= 3
  const canUndoOptimize = !!(active && undoByDay[active.id])

  const medioHeight     = typeof window !== 'undefined' ? Math.round(window.innerHeight * MEDIO_RATIO) : 420
  const collapsedHeight = 76
  const sheetHeight     = mode === 'medio' ? medioHeight : collapsedHeight

  if (days.length === 0) return null

  return (
    <>
      <motion.div
        drag="y"
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={0.12}
        onDragEnd={(_, info) => {
          const up   = info.offset.y < -40 || info.velocity.y < -300
          const down = info.offset.y >  40 || info.velocity.y >  300
          if (up)        setMode('medio')
          else if (down) setMode('collapsed')
        }}
        initial={false}
        animate={{ height: sheetHeight }}
        transition={{ duration: instantTransition ? 0 : 0.36, ease: EASE_OUT }}
        onAnimationComplete={() => setInstantTransition(false)}
        style={{ bottom: `calc(${bottomOffset}px + var(--tabi-safe-bottom))` }}
        className="fixed inset-x-0 z-20 bg-surface border-t border-ink/[0.08] rounded-t-3xl overflow-hidden flex flex-col shadow-[0_-8px_32px_rgba(26,23,20,0.14)]"
      >
        {mode === 'collapsed' ? (
          // Barra fina — resumen honesto del día (N2), tap o arrastre arriba → medio.
          <button
            onClick={() => setMode('medio')}
            className="w-full h-full flex flex-col items-center justify-center gap-2 px-4 touch-none"
            aria-label="Mostrar la lista del día"
          >
            <div className="w-10 h-1 rounded-full bg-ink/[0.20]" />
            <p className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
              <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: dayColor }} />
              {activeWd} {activeMd}
              <span className="text-ink-faint/40">·</span>
              <span className="tabular-nums">{places.length} {places.length === 1 ? 'lugar' : 'lugares'}</span>
              {daySummary.endMin != null && (
                <>
                  <span className="text-ink-faint/40">·</span>
                  <span className="inline-flex items-center gap-1 text-ink-faint font-medium">
                    <Clock size={11} className="flex-shrink-0" />
                    <span className="tabular-nums">Fin {daySummary.endIsEstimate ? '~' : ''}{fmtHM(daySummary.endMin)}</span>
                  </span>
                </>
              )}
            </p>
          </button>
        ) : (
          <>
            {/* Drag handle — tap o arrastre abajo → colapsado */}
            <div className="relative flex-shrink-0 flex items-center justify-center pt-2 pb-1">
              <button
                onClick={() => setMode('collapsed')}
                className="flex items-center justify-center px-10 py-1 touch-none"
                aria-label="Contraer"
              >
                <div className="w-10 h-1 rounded-full bg-ink/[0.20]" />
              </button>
            </div>

            {/* Pestañas (Ronda N, V2c) — Itinerario | Hoy | Deseos | Gastos.
                Prototipo real v1: reutiliza los componentes de página completa
                tal cual, con el mapa siempre detrás. El nav inferior global
                sigue existiendo (se decide al aprobar si convive o no). */}
            <div className="flex-shrink-0 flex items-center gap-4 px-4 pb-2 border-b border-ink/[0.06]">
              {SHEET_TABS.map(t => (
                <button
                  key={t.id}
                  onClick={() => setSheetTab(t.id)}
                  className={cn(
                    'pb-2 -mb-px text-[13px] font-semibold border-b-2 transition-colors',
                    sheetTab === t.id ? 'border-brand-400 text-brand-500' : 'border-transparent text-ink-faint hover:text-ink-muted',
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {sheetTab === 'itinerary' && (
            <>
            {/* Date chips */}
            <div className="flex-shrink-0 overflow-x-auto scrollbar-hide px-3 pt-2.5 pb-2.5 touch-pan-x">
              <div className="flex items-center gap-1.5">
                {days.map((d, i) => {
                  const color    = DAY_COLORS[i % DAY_COLORS.length]
                  const isActive = d.id === activeId
                  const dt       = d.date ? new Date(d.date + 'T00:00:00') : null
                  const wd       = dt ? cap(dt.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '')) : 'Día'
                  const md       = dt ? `${dt.getDate()}/${dt.getMonth() + 1}` : String(d.day_number)
                  return (
                    <button
                      key={d.id}
                      onClick={() => { setActiveId(d.id); onActiveChange?.(d.id) }}
                      className={cn(
                        'flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[13px] font-semibold whitespace-nowrap transition-colors flex-shrink-0 border',
                        isActive
                          ? 'bg-brand-50 border-brand-400/40 text-brand-500'
                          : 'bg-surface border-ink/[0.06] text-ink-muted hover:text-ink',
                      )}
                    >
                      <span className="w-1.5 h-1.5 rounded-full" style={{ background: color }} />
                      {wd} {md}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Itinerary list for the selected day */}
            <div className="flex-1 overflow-y-auto px-4 pb-6">
              {transportToday.map(t => (
                <div key={t.id} className="border-b border-ink/[0.05]"><TransportRow flight={t} /></div>
              ))}

              {places.length === 0 && transportToday.length === 0 ? (
                <EmptyDay />
              ) : (
                places.map((p, i) => {
                  const next = places[i + 1]
                  const segKey = next ? `${p.id}-${next.id}` : null
                  const realSegMin = segKey ? segmentDurations[segKey] : null
                  const effectiveSegMin = segKey ? effectiveSegmentDurations[segKey] : null
                  const segMode = segKey ? segmentModes[segKey] : undefined
                  const ModeIcon = (segMode && TRAVEL_MODE_CONFIG.find(c => c.id === segMode)?.icon) || Footprints
                  return (
                    <Fragment key={p.id}>
                      <div className="border-b border-ink/[0.05] last:border-0">
                        <PlaceRow
                          place={p}
                          tripId={tripId}
                          index={i + 1}
                          dayColor={dayColor}
                          onFocus={() => onPlaceFocus(p)}
                          estimatedArrival={!overflowIds.has(p.id) && arrivals[p.id] != null ? fmtHM(arrivals[p.id]) : undefined}
                          overflow={overflowIds.has(p.id)}
                          liveGpsMin={gps.enabled && anchorPlace?.id === p.id ? firstLeg.min : undefined}
                          canEdit={canEdit}
                          voteSummary={social?.available ? social.votes[p.id] : undefined}
                          onVote={social?.available && onVote ? (v) => onVote(p.id, v) : undefined}
                        />
                        {p.segment_note && <NoteRow text={p.segment_note} />}
                      </div>
                      {/* Conector de trayecto — sutil, sin borde propio, alineado al
                          contenido de la fila (mismo indent que NoteRow). Icono según
                          el modo persistido (next_mode); a pie si no hay ninguno. Km en
                          línea recta (haversine, sin llamar a Google) + "Ver ruta"
                          (Ronda N, V2a) que pide a MapPanel abrir el DirectionsPanel real. */}
                      {next && (
                        <div className="flex items-center gap-1.5 pl-10 py-1.5 text-[13.5px] leading-[1.5] text-ink-muted">
                          <ModeIcon size={12} className="flex-shrink-0" />
                          <span className="tabular-nums">
                            {realSegMin == null && '~'}{fmtDur(effectiveSegMin ?? DEFAULT_TRAVEL_MIN)}
                          </span>
                          {p.lat != null && p.lng != null && next.lat != null && next.lng != null && (
                            <>
                              <span className="text-ink-faint/40">·</span>
                              <span className="tabular-nums">{fmtKm(haversineKm({ lat: p.lat, lng: p.lng }, { lat: next.lat, lng: next.lng }))}</span>
                            </>
                          )}
                          {onOpenDirections && (
                            <button
                              onClick={(e) => { e.stopPropagation(); onOpenDirections(next.id) }}
                              className="ml-auto inline-flex items-center gap-1 text-[13px] font-semibold text-brand-500 hover:text-brand-600 transition-colors"
                            >
                              <Navigation size={11} />
                              Ver ruta
                            </button>
                          )}
                        </div>
                      )}
                      {/* F5 — resumen de línea/sentido/paradas/tarifa + "Detalles"
                          (TransitStepsCard compact): antes esto solo existía en
                          escritorio porque el MapPanel móvil no alimentaba
                          segmentRoutes en absoluto. */}
                      {next && segKey && (() => {
                        const route = segmentRoutes[segKey]
                        const firstTransit = route?.steps.find(s => s.kind === 'transit')
                        if (!route || !firstTransit) return null
                        const detailsOpen = openDetailsKey === segKey
                        return (
                          <div className="pl-10 pb-1.5">
                            <div className="flex items-center gap-1.5 text-[13.5px] leading-[1.5] text-ink-muted">
                              <span className="truncate">
                                {firstTransit.line || firstTransit.lineName}
                                {firstTransit.headsign && ` · hacia ${firstTransit.headsign}`}
                                {firstTransit.numStops > 0 && ` · ${firstTransit.numStops} ${firstTransit.numStops === 1 ? 'parada' : 'paradas'}`}
                                {route.fare && ` · ${fmtFare(route.fare, tripCurrency, null)}`}
                              </span>
                              <button
                                onClick={(e) => { e.stopPropagation(); setOpenDetailsKey(k => (k === segKey ? null : segKey)) }}
                                className="ml-auto flex-shrink-0 inline-flex items-center gap-1 text-[13px] font-semibold text-ink-muted hover:text-ink transition-colors"
                              >
                                {detailsOpen ? 'Ocultar' : 'Detalles'}
                              </button>
                            </div>
                            {detailsOpen && (
                              <div className="mt-1.5">
                                <TransitStepsCard
                                  steps={route.steps}
                                  fare={route.fare}
                                  tripCurrency={tripCurrency}
                                  savedAt={route.savedAt}
                                  mode={segMode ?? 'TRANSIT'}
                                  online={online}
                                  gmapsUrl={
                                    p.lat != null && p.lng != null && next.lat != null && next.lng != null
                                      ? buildGoogleMapsUrl(next, segMode ?? 'TRANSIT', p)
                                      : undefined
                                  }
                                  compact
                                />
                              </div>
                            )}
                          </div>
                        )
                      })()}
                    </Fragment>
                  )
                })
              )}
            </div>
            </>
            )}

            {/* Hoy/Deseos/Gastos (Ronda N, V2c) — mismos componentes y props que
                TripDetailView usa en sus pestañas de página completa. Si alguno
                asume ancho/padding de página se le da el wrapper mínimo (px-4);
                ninguno se modifica por dentro. */}
            {sheetTab === 'today' && trip && (
              <div className="flex-1 overflow-y-auto px-4 pb-6 pt-3">
                <TodaySection
                  trip={trip}
                  itinerary={days}
                  items={items}
                  accommodations={stays}
                  flights={flights}
                  segmentModes={segmentModes}
                  segmentDurations={segmentDurations}
                  segmentRoutes={segmentRoutes}
                  online={online}
                  onPlaceFocus={onPlaceFocus}
                  closingByPlaceId={closingByPlaceId}
                />
              </div>
            )}
            {sheetTab === 'wishlist' && (
              <div className="flex-1 overflow-y-auto px-4 pb-6 pt-3">
                <WishlistSection
                  tripId={tripId}
                  initialWishlist={initialWishlist}
                  itinerary={days}
                  onAssignedToDay={onAssignedToDay ?? NOOP_ASSIGN_TO_DAY}
                  canEdit={canEdit}
                />
              </div>
            )}
            {sheetTab === 'budget' && trip && (
              <div className="flex-1 overflow-y-auto px-4 pb-6 pt-3">
                <BudgetTab
                  trip={trip}
                  itinerary={days}
                  items={items}
                  stays={stays}
                  flights={flights}
                  onCurrencyChange={onCurrencyChange ?? NOOP_CURRENCY_CHANGE}
                  canEdit={canEdit}
                  ownerId={ownerId ?? trip.owner_id}
                  members={members}
                  viewerId={viewerId}
                />
              </div>
            )}
          </>
        )}
      </motion.div>

      {/* Pills flotantes (Optimizar/Deshacer + GPS en vivo) — Ronda N: antes
          vivían dentro de la fila de resumen del sheet, así que desaparecían
          en colapsado. Ahora son HERMANOS del sheet (no hijos del motion.div
          que anima su altura) para no depender de su tamaño/overflow, fijos
          bajo la barra de búsqueda, visibles en los dos estados. Rol lector:
          Optimizar sigue gateado con canEdit; GPS en vivo es de solo lectura,
          nunca lo estuvo. */}
      {/* Ronda N (V2c) — solo tienen sentido con la lista de un día a la vista;
          en Hoy/Deseos/Gastos no hay "este día" que optimizar. */}
      {sheetTab === 'itinerary' && ((canEdit && active && (canUndoOptimize || optimizable)) || isToday) ? (
        <div
          className="md:hidden fixed right-3 z-30 flex flex-col items-end gap-2"
          style={{ top: 'calc(var(--tabi-safe-top, 0px) + 4.25rem)' }}
        >
          {canEdit && active && canUndoOptimize && onUndoOptimize ? (
            <button
              onClick={() => onUndoOptimize(active.id)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-[13px] font-semibold shadow-card border bg-white/80 dark:bg-ink/60 backdrop-blur-sm text-ink-muted border-white/40 dark:border-ink/40 hover:text-ink transition-colors"
              title="Restaurar el orden anterior"
            >
              <Undo2 size={13} />
              Deshacer
            </button>
          ) : canEdit && active && optimizable && onOptimizeDay ? (
            <button
              onClick={() => onOptimizeDay(active.id)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-[13px] font-semibold shadow-card border bg-white/80 dark:bg-ink/60 backdrop-blur-sm text-ink-muted border-white/40 dark:border-ink/40 hover:text-ink transition-colors"
              title="Reordenar las paradas por cercanía"
            >
              <Route size={13} />
              Optimizar ruta
            </button>
          ) : null}
          {isToday && (
            <button
              onClick={toggleLiveGps}
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-[13px] font-semibold shadow-card border transition-colors',
                gps.enabled ? 'bg-brand-400 text-white border-transparent' : 'bg-white/80 dark:bg-ink/60 backdrop-blur-sm text-ink-muted border-white/40 dark:border-ink/40 hover:text-ink',
              )}
              title={gps.enabled ? 'GPS en vivo activado — toca para apagar' : 'Activar GPS en vivo: ancla la hora en tu posición real'}
            >
              <MapPin size={13} />
              En vivo
            </button>
          )}
        </div>
      ) : null}
    </>
  )
}

function TransportRow({ flight }: { flight: Flight }) {
  const meta = TRANSPORT[(flight.transport_type as TransportType) ?? 'flight'] ?? TRANSPORT.flight
  const Icon = meta.icon
  const from = flight.departure_airport || flight.departure_city
  const to   = flight.arrival_airport || flight.arrival_city
  const time = flight.departure_time ? flight.departure_time.slice(0, 5) : null
  return (
    <div className="flex items-center gap-3 py-2.5">
      <div className={cn('flex-shrink-0 w-9 h-9 rounded-xl flex items-center justify-center', meta.tile)}>
        <Icon size={17} className={meta.color} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-[13.5px] font-semibold text-ink truncate">
          {[flight.airline, flight.flight_number].filter(Boolean).join(' ') || meta.label}
        </p>
        {(from || to) && (
          <p className="flex items-center gap-1 text-[13.5px] leading-[1.5] text-ink-muted truncate">
            <span className="truncate">{from}</span>
            {to && <><ArrowRight size={10} className="flex-shrink-0" /><span className="truncate">{to}</span></>}
          </p>
        )}
      </div>
      {time && <span className="text-[11.5px] tabular-nums text-ink-faint flex-shrink-0">{time}</span>}
    </div>
  )
}

function PlaceRow({ place, tripId, index, dayColor, onFocus, estimatedArrival, overflow, liveGpsMin, canEdit, voteSummary, onVote }: { place: Place; tripId: string; index: number; dayColor: string; onFocus: () => void; estimatedArrival?: string; overflow?: boolean; liveGpsMin?: number | null; canEdit?: boolean; voteSummary?: VoteSummary; onVote?: (value: -1 | 0 | 1) => void }) {
  const config = CATEGORY_CONFIG[place.category]
  const Icon   = config.icon
  const time   = place.start_time ? place.start_time.slice(0, 5) : null
  // Estancia efectiva — mismo cálculo que la tarjeta del itinerario, siempre
  // visible (manual = firme, ai/default = ~).
  const dwellMin      = effectiveDwellMin({ title: place.title, category: place.category, duration_min: place.duration_min })
  const isManualDwell = place.duration_source === 'manual'
  // Auto-reparar foto rota — un intento por sesión, cae al icono de categoría.
  const { url: photoUrl, onError: onPhotoError } = usePhotoRetry(place.id, tripId, place.photo_url)
  const currency = useCurrency()
  const symbol   = currencySymbol(currency)

  // "Visitado" REAL aquí (Ronda N, V2a) — misma clave localStorage y mismo
  // evento que PlaceItem/TodaySection, para que el resto de la app (incluido
  // el propio resumen del día de este sheet) se entere sin recargar. Lector:
  // ve el estado pero no puede togglearlo (ni siquiera el botón se renderiza).
  const visitedKey = `tabi:visited:${place.id}`
  const [visited, setVisited] = useState(false)
  useEffect(() => {
    if (typeof window !== 'undefined') setVisited(window.localStorage.getItem(visitedKey) === '1')
  }, [visitedKey])
  const toggleVisited = (e: React.MouseEvent) => {
    e.stopPropagation()
    tapLight()
    setVisited(prev => {
      const next = !prev
      try {
        window.localStorage.setItem(visitedKey, next ? '1' : '0')
        window.dispatchEvent(new Event('tabi:visited-change'))
      } catch { /* ignore */ }
      return next
    })
  }

  // Tarjeta ya NO es un <button> raíz (la fila de acciones de abajo tiene sus
  // propios botones — anidar <button> dentro de <button> es HTML inválido).
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onFocus}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') onFocus() }}
      className="w-full flex flex-col gap-2 py-3 text-left cursor-pointer transition-colors active:bg-ink/[0.03]"
    >
      <div className="flex items-start gap-3">
        <div className="flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center ring-2 ring-surface mt-0.5" style={{ background: dayColor }}>
          <span className="text-[11px] font-bold text-white leading-none tabular-nums">{index}</span>
        </div>
        <div className="flex-1 min-w-0">
          <p className="flex items-start gap-1 text-[17px] font-bold text-ink leading-snug line-clamp-2">
            {place.starred && <Star size={12} className="flex-shrink-0 mt-1 text-amber-500 fill-amber-500" />}
            <span>{place.title}</span>
          </p>
          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
            <span className={cn('inline-flex flex-shrink-0 items-center gap-1 text-[9.5px] font-semibold px-1.5 py-0.5 rounded-full', config.bg, config.text)}>
              <Icon size={8} strokeWidth={2.5} />{config.label}
            </span>
            {overflow ? (
              <span className="text-[13px] font-semibold text-ink-faint bg-ink/[0.06] px-1.5 py-0.5 rounded-full" title="No hay tiempo suficiente para llegar dentro del horario del día">
                No cabe hoy
              </span>
            ) : (
              <span className="text-[13.5px] leading-[1.5] text-ink-muted tabular-nums" title="Hora de llegada y duración de la visita">
                {time ? `Llegada ${time}` : estimatedArrival ? `Llegada ~${estimatedArrival}` : null}
                {(time || estimatedArrival) ? ' · ' : ''}
                {isManualDwell ? `Estancia ${fmtDur(dwellMin)}` : `Estancia ~${fmtDur(dwellMin)}`}
              </span>
            )}
          </div>
          {place.address && <p className="text-[13.5px] leading-[1.5] text-ink-muted truncate mt-0.5">{place.address.split(',')[0]}</p>}
          {liveGpsMin != null && (
            <p className="flex items-center gap-1 text-[10px] text-ink-faint/80 italic leading-tight mt-0.5">
              <MapPin size={9} className="flex-shrink-0" />
              ~{liveGpsMin} min desde tu posición
            </p>
          )}
        </div>
        {/* Foto 72px — sin placeholder cuando falta (Ronda N, V2a: antes 44px sin
            placeholder ya desde N1). Si no hay photo_url no ocupa hueco. */}
        {photoUrl && (
          <img src={photoUrl} alt={place.title} className="flex-shrink-0 w-[72px] h-[72px] rounded-2xl object-cover ring-1 ring-ink/[0.06]" loading="lazy" onError={onPhotoError} />
        )}
      </div>

      {/* Fila de acciones (Ronda N, V2a). Visitado togglea aquí mismo (mismo
          dato que TodaySection/PlaceItem). Nota/Coste abren la ficha rica —
          ahí ya viven sus editores; duplicar ese estado en la tarjeta habría
          arriesgado que la tarjeta y la ficha mostraran valores distintos
          para la misma parada, el mismo bug que motivó unificar segmentModes. */}
      <div className="flex items-center gap-1.5 pl-10 flex-wrap">
        {canEdit ? (
          <button
            onClick={toggleVisited}
            className={cn(
              'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[13px] font-semibold transition-colors',
              visited ? 'bg-brand-400 text-white' : 'bg-surface-subtle text-ink-muted hover:text-ink',
            )}
          >
            <Check size={12} strokeWidth={3} />
            {visited ? 'Visitado' : 'Marcar visitado'}
          </button>
        ) : visited ? (
          <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[13px] font-semibold bg-brand-400 text-white">
            <Check size={12} strokeWidth={3} />
            Visitado
          </span>
        ) : null}
        {canEdit && (
          <button
            onClick={e => { e.stopPropagation(); onFocus() }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[13px] font-semibold bg-surface-subtle text-ink-muted hover:text-ink transition-colors"
            title="Abrir la ficha para editar la nota"
          >
            <StickyNote size={12} />
            {place.notes ? 'Nota' : '+ Nota'}
          </button>
        )}
        {canEdit && (
          <button
            onClick={e => { e.stopPropagation(); onFocus() }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[13px] font-semibold bg-surface-subtle text-ink-muted hover:text-ink transition-colors"
            title="Abrir la ficha para editar el coste"
          >
            <Wallet size={12} />
            {place.cost != null ? `${symbol} ${place.cost}` : '$ Coste'}
          </button>
        )}
        {/* Ronda Q (Q5) — reacciones visibles, empujadas a la derecha. Opinar
            no muta el plan (D6): visible aunque canEdit sea false. */}
        {onVote && (
          <div className="ml-auto">
            <ReactionRow summary={voteSummary} onVote={onVote} size="sm" />
          </div>
        )}
      </div>
    </div>
  )
}

function NoteRow({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-2 py-1.5 pl-10 pr-1 -mt-1">
      <StickyNote size={12} className="text-ink-faint flex-shrink-0 mt-0.5" />
      <p className="text-[12px] text-ink-muted leading-snug line-clamp-2">{text}</p>
    </div>
  )
}

function EmptyDay() {
  return (
    <div className="h-full flex flex-col items-center justify-center text-center px-6 py-10">
      <MapPin size={20} className="text-ink-faint/60 mb-1.5" />
      <p className="text-[12.5px] text-ink-faint">Sin lugares en este día</p>
    </div>
  )
}
