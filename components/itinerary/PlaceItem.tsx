'use client'
import { memo, useState, useRef, useEffect } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { AlertTriangle, ArrowUpDown, GripVertical, Trash2, Clock, Check, Star, Timer, MapPin } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { type Place } from '@/lib/trips/places'
import { effectiveDwellMin } from '@/lib/trips/schedule'
import { deletePlace, updatePlaceNotes, updatePlaceExpense, togglePlaceStarred, updatePlaceDuration, updatePlaceTime } from '@/app/actions/places'
import { type AmountOriginal, savedOriginalOf, originalForWrite, formatCostWithOriginal } from '@/lib/currency/convert'
import { CATEGORY_CONFIG } from './categoryConfig'
import { useCurrency, currencySymbol } from '@/lib/context/CurrencyContext'
import { ExpenseSheet } from './ExpenseSheet'
import { DurationEditor } from './DurationEditor'
import { TimeEditor } from './TimeEditor'
import { MoveEditor, type MoveData } from './MoveEditor'
import { tapLight } from '@/lib/haptics'
import { usePhotoRetry } from '@/lib/hooks/usePhotoRetry'
import { effectiveSplitCount, splitModeOf, type BudgetMember, type SplitMode } from '@/lib/trips/budget'

interface PlaceItemProps {
  place: Place
  tripId: string
  overlay?: boolean
  orderNumber?: number
  dayColor?: string
  onFocus?: (place: Place) => void
  onDelete?: (placeId: string) => void
  onExpenseChange?: (placeId: string, cost: number | null, isShared: boolean, splitCount: number, paidBy: string | null, splitMode: SplitMode, original: AmountOriginal | null) => void
  /** Edición manual de estancia — patchea `items` en el padre (ItineraryBoard). */
  onDurationChange?: (placeId: string, minutes: number | null, source: string | null) => void
  /** true cuando el sitio suele estar cerrado el día en que está planificado */
  closedWarning?: boolean
  /** true cuando Google lo marca como cerrado permanentemente */
  permanentlyClosed?: boolean
  /** Hora aproximada de llegada "HH:MM" (estimada) si la parada no tiene hora fija. */
  estimatedArrival?: string
  /** S6-hotfix — la cadena anterior llega a esta parada de HORA FIJA más tarde
   *  que su hora: llegada proyectada ya formateada ("16:40"). Aviso ámbar. */
  fixedLate?: string
  /** Aviso de cierre: llegas cuando ya cerró ('late') o con poco margen ('tight').
   *  Primitivos (no un objeto) para que React.memo compare por valor. */
  closingStatus?: 'late' | 'tight'
  closingTime?: string
  /** Edición manual de la hora fija — patchea `items` en el padre (ItineraryBoard, D18). */
  onPlacePatched?: (placeId: string, patch: Partial<Place>) => void
  /** "Mover a…": lectura bajo demanda de días/paradas vigentes y el movimiento en sí (ambos estables en ItineraryBoard). */
  getMoveData?: () => MoveData
  onMove?: (placeId: string, targetDayId: string, afterPlaceId: string | null) => void
  /** true cuando la llegada estimada cae después del fin del día (no cabe). */
  overflow?: boolean
  /** true cuando su pin está seleccionado en el mapa (sincronización) */
  highlighted?: boolean
  /** GPS en vivo (Ronda E): minutos de trayecto desde la posición del usuario
   *  hasta ESTA parada — solo se pasa a la parada ancla del modo en vivo, para
   *  explicar por qué su hora se movió. undefined en cualquier otro caso. */
  liveGpsMin?: number | null
  /** Ronda I — false para un colaborador 'viewer': sin drag, sin papelera, sin
   *  estrella, editores desactivados. "Marcar visitado" queda SIEMPRE activo
   *  (localStorage por dispositivo, no muta datos compartidos). */
  canEdit?: boolean
  /** Ronda O — dueño del viaje (fallback de paid_by), miembros seleccionables
   *  en "Es un gasto de…" (ExpenseSheet) y quién mira (default al crear). */
  ownerId?: string
  members?: BudgetMember[]
  viewerId?: string | null
}

const fmtCost = (n: number) =>
  new Intl.NumberFormat('es-ES', { minimumFractionDigits: n % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 }).format(n)

const fmtDuration = (min: number) =>
  min >= 60
    ? `${Math.floor(min / 60)}h${min % 60 > 0 ? ` ${min % 60}min` : ''}`
    : `${min} min`

const NO_MEMBERS: BudgetMember[] = []

/** Parada del itinerario. Envuelta en React.memo (abajo): mientras se arrastra,
 *  DayColumn se re-renderiza muchas veces y sin memo cada tarjeta repintaba. */
function PlaceItemImpl({
  place, tripId, overlay, orderNumber, dayColor,
  onFocus, onDelete, onExpenseChange, onDurationChange, closedWarning, permanentlyClosed, estimatedArrival, fixedLate, closingStatus, closingTime, overflow, highlighted, liveGpsMin,
  canEdit = true, ownerId, members = NO_MEMBERS, viewerId, onPlacePatched, getMoveData, onMove,
}: PlaceItemProps) {
  const closingInfo = closingStatus && closingTime ? { status: closingStatus, closeTime: closingTime } : undefined
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: place.id })

  const [notesValue,    setNotesValue]   = useState(place.notes ?? '')
  const [editingNotes,  setEditingNotes]  = useState(false)
  const [savingNotes,   setSavingNotes]   = useState(false)
  const [costValue,     setCostValue]     = useState<number | null>(place.cost)
  const [isShared,      setIsShared]      = useState(place.is_shared ?? false)
  const [splitCount,    setSplitCount]    = useState(place.split_count ?? 1)
  const [splitMemberIds, setSplitMemberIds] = useState<string[] | null>(place.split_member_ids ?? null)
  const [splitMode,     setSplitMode]     = useState<SplitMode>(splitModeOf(place))
  const [sheetOpen,     setSheetOpen]     = useState(false)
  const [savingExpense, setSavingExpense] = useState(false)

  // "Visitado" toggle (Wanderlog-style). Persisted per-device in localStorage so
  // it survives reloads without a schema change; can graduate to a DB column later.
  const visitedKey = `tabi:visited:${place.id}`
  const [visited, setVisited] = useState(false)
  useEffect(() => {
    if (typeof window !== 'undefined') setVisited(window.localStorage.getItem(visitedKey) === '1')
  }, [visitedKey])
  const toggleVisited = () => {
    tapLight()
    setVisited(prev => {
      const next = !prev
      try {
        window.localStorage.setItem(visitedKey, next ? '1' : '0')
        // Avisa al cronograma en vivo (DayColumn) para recalcular las horas.
        window.dispatchEvent(new Event('tabi:visited-change'))
      } catch { /* ignore */ }
      return next
    })
  }

  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const currency    = useCurrency()
  const symbol      = currencySymbol(currency)
  const style       = { transform: CSS.Transform.toString(transform), transition }
  const config      = CATEGORY_CONFIG[place.category]
  const Icon        = config.icon
  const dotColor    = config.dot
  // Numbered badge is colour-coded by day (same within a day, distinct between
  // days). Category is still legible via the coloured label + photo.
  const badgeColor  = dayColor ?? dotColor

  const handleDelete = async () => {
    try { await deletePlace(place.id, tripId); onDelete?.(place.id) }
    catch { toast.error('No se pudo eliminar') }
  }

  // ⭐ imprescindible — update optimista, compartido con colaboradores.
  const [starred, setStarred] = useState(place.starred)
  useEffect(() => { setStarred(place.starred) }, [place.starred])

  // Estancia (duration_min/duration_source) — SIN estado local propio: el
  // chip deriva SIEMPRE de las props (place.duration_min/duration_source).
  // El optimismo vive en onDurationChange, que patchea `items` en
  // ItineraryBoard síncronamente (mismo patrón que onExpenseChange/costValue
  // más abajo) — así la cadena de horas (estimateArrivals, que lee `places` =
  // items) recalcula al instante, sin depender de que la sincronización en
  // vivo complete su ida y vuelta. Revert con el valor previo si la escritura
  // falla, con el mensaje real de Supabase en el toast.
  const handleDurationChange = async (minutes: number | null) => {
    const prevMin = place.duration_min, prevSource = place.duration_source
    const nextSource = minutes == null ? null : 'manual'
    onDurationChange?.(place.id, minutes, nextSource)
    try { await updatePlaceDuration(place.id, tripId, minutes) }
    catch (e) {
      onDurationChange?.(place.id, prevMin, prevSource)
      const msg = e instanceof Error ? e.message : 'error desconocido'
      toast.error(`No se pudo actualizar la duración: ${msg}`)
    }
  }

  // Hora fija (start_time) — misma mecánica que la estancia: patchea `items`
  // síncronamente (el cronograma la usa como ancla y recalcula al instante) y
  // revierte con el mensaje real si la action devuelve error (D18/D19).
  const handleTimeChange = async (time: string | null) => {
    const prev = place.start_time
    onPlacePatched?.(place.id, { start_time: time })
    const res = await updatePlaceTime(place.id, tripId, time)
    if (!res.ok) {
      onPlacePatched?.(place.id, { start_time: prev })
      toast.error(`No se pudo guardar la hora: ${res.error}`)
    }
  }
  const handleMove = (targetDayId: string, afterPlaceId: string | null) => onMove?.(place.id, targetDayId, afterPlaceId)

  // Auto-reparar foto rota (photo name de Google caducado) — un intento por
  // sesión, cae al fallback de icono sin dejar el <img> roto en pantalla.
  const { url: photoUrl, onError: onPhotoError } = usePhotoRetry(place.id, tripId, place.photo_url)
  const toggleStarred = async () => {
    tapLight()
    const next = !starred
    setStarred(next)
    try { await togglePlaceStarred(place.id, next) }
    catch (e) {
      setStarred(!next)
      const msg = e instanceof Error ? e.message : 'error desconocido'
      toast.error(`No se pudo actualizar: ${msg}`)
    }
  }

  const startEditNotes = () => {
    if (overlay || !canEdit) return
    setEditingNotes(true)
    setTimeout(() => textareaRef.current?.focus(), 0)
  }

  const saveNotes = async () => {
    setEditingNotes(false)
    const trimmed = notesValue.trim()
    if (trimmed === (place.notes ?? '').trim()) return
    setSavingNotes(true)
    try { await updatePlaceNotes(place.id, trimmed, tripId) }
    catch { toast.error('Error al guardar'); setNotesValue(place.notes ?? '') }
    finally { setSavingNotes(false) }
  }

  // Ronda S4 — importe original (¥ tecleado en un viaje en €): derivado SIEMPRE
  // de las props (place.amount_original/currency_original); el optimismo vive
  // en onExpenseChange, que patchea `items` en el padre (D18).
  const placeOriginal = savedOriginalOf(place, currency)

  const handleSheetSave = async (cost: number | null, shared: boolean, count: number, paidBy: string | null, splitIds: string[] | null, mode: SplitMode, original: AmountOriginal | null) => {
    setSavingExpense(true)
    const prev = { cost: costValue, shared: isShared, count: splitCount, paidBy: place.paid_by, splitIds: splitMemberIds, mode: splitMode, original: placeOriginal }
    setCostValue(cost); setIsShared(shared); setSplitCount(count); setSplitMemberIds(splitIds); setSplitMode(mode)
    onExpenseChange?.(place.id, cost, shared, count, paidBy, mode, original)
    try {
      const res = await updatePlaceExpense(place.id, cost, shared, count, tripId, paidBy, splitIds, mode, originalForWrite(original, prev.original != null))
      // Ronda S4 — la acción DEVUELVE el error (en producción lanzar lo sanitiza).
      if (!res.ok) throw new Error(res.error)
      setSheetOpen(false)
    }
    catch (e) {
      toast.error(e instanceof Error && e.message ? `No se pudo guardar el gasto: ${e.message}` : 'Error al guardar gasto')
      setCostValue(prev.cost); setIsShared(prev.shared); setSplitCount(prev.count); setSplitMemberIds(prev.splitIds); setSplitMode(prev.mode)
      onExpenseChange?.(place.id, prev.cost, prev.shared, prev.count, prev.paidBy, prev.mode, prev.original)
    } finally { setSavingExpense(false) }
  }

  // Chip de coste: con original → "¥ 3.450 · € 21,50"; si no, como siempre.
  const costText = costValue != null && placeOriginal
    ? formatCostWithOriginal(costValue, placeOriginal, currency)
    : costValue != null ? `${symbol}${fmtCost(costValue)}` : ''

  const timeLabel = place.start_time
    ? place.start_time.slice(0, 5) + (place.end_time ? ` – ${place.end_time.slice(0, 5)}` : '')
    : null
  // Chip de hora: editable (abre TimeEditor) para quien puede editar; si no, solo texto.
  const timeChip = (cls: string) => !timeLabel ? null : (canEdit && !overlay) ? (
    <TimeEditor
      value={place.start_time}
      onChange={handleTimeChange}
      trigger={({ onClick }) => (
        <button onClick={onClick} className={cn(cls, 'cursor-pointer hover:bg-brand-500 transition-colors')} title="Cambiar la hora fija">
          {timeLabel}
        </button>
      )}
    />
  ) : <span className={cls}>{timeLabel}</span>
  // Estancia efectiva — SIEMPRE resuelve a algo (manual, o si no, el default
  // de categoría) para que la cadena de horas nunca parezca "mágica". Deriva
  // SIEMPRE de las props (place.duration_min/duration_source), sin estado
  // local propio — ver handleDurationChange más arriba.
  const dwellMin      = effectiveDwellMin({ title: place.title, category: place.category, duration_min: place.duration_min })
  const isManualDwell = place.duration_source === 'manual'

  return (
    <div
      ref={setNodeRef}
      id={overlay ? undefined : `place-${place.id}`}
      style={style}
      className={cn(
        'flex items-stretch gap-3 group scroll-mt-24',
        isDragging && !overlay && 'opacity-40',
      )}
    >
      {/* Numbered category badge (sits on timeline rail) */}
      <div className="flex-shrink-0 pt-3">
        <div
          className="relative z-10 w-10 h-10 rounded-full flex items-center justify-center ring-[3px] ring-surface shadow-sm"
          style={{ background: badgeColor }}
        >
          {orderNumber != null ? (
            <span className="text-[14px] font-bold text-white leading-none tabular-nums">{orderNumber}</span>
          ) : (
            <Icon size={16} className="text-white" strokeWidth={2.4} />
          )}
        </div>
      </div>

      {/* Card — photo-forward (map-led cards) */}
      <div
        className={cn(
          'flex-1 min-w-0 my-1.5 rounded-2xl overflow-hidden',
          'bg-surface border transition-[box-shadow,opacity,border-color] duration-200',
          !overlay && 'tabi-enter',
          highlighted && !overlay
            ? 'border-brand-400 ring-2 ring-brand-400/40 shadow-card-hover'
            : 'border-ink/[0.06]',
          overlay
            ? 'shadow-modal rotate-1 cursor-grabbing'
            : !highlighted && 'shadow-card-rest group-hover:shadow-card-hover',
          visited && !overlay && 'opacity-55',
        )}
        // Cascada: cada parada entra ~50 ms después de la anterior (tope 8).
        style={orderNumber != null ? { animationDelay: `${Math.min(orderNumber - 1, 8) * 50}ms` } : undefined}
      >

        {/* Hero photo on top, or a slim category header when there's no photo */}
        {photoUrl ? (
          <div className="relative">
          <button
            type="button"
            onClick={() => !overlay && onFocus?.(place)}
            className="tap relative block w-full h-28 overflow-hidden bg-surface-subtle group/photo"
            aria-label="Ver detalles"
          >
            <img
              src={photoUrl}
              alt={place.title}
              className="w-full h-full object-cover transition-transform duration-[450ms] ease-[cubic-bezier(0.4,0,0.2,1)] group-hover/photo:scale-105"
              loading="lazy"
              onError={onPhotoError}
            />
            <span className="absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-black/35 to-transparent pointer-events-none" />
            <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 py-1 text-[10px] font-semibold text-white bg-ink/45 backdrop-blur-sm opacity-0 group-hover/photo:opacity-100 transition-opacity">
              Ver fotos
            </span>
          </button>
          {/* El chip va FUERA del botón de la foto (un botón dentro de otro es inválido). */}
          {timeLabel && (
            <div className="absolute top-2 left-2 z-10">
              {timeChip('inline-flex items-center text-[11px] font-bold text-white bg-brand-400 px-2 py-0.5 rounded-full shadow-sm tabular-nums')}
            </div>
          )}
          </div>
        ) : (
          <div className="flex items-center gap-2 px-3.5 h-11" style={{ background: `${dotColor}14` }}>
            <Icon size={15} style={{ color: dotColor }} strokeWidth={2} />
            {timeLabel && (
              <div className="ml-auto">
                {timeChip('inline-flex items-center text-[11px] font-bold text-white bg-brand-400 px-2 py-0.5 rounded-full tabular-nums')}
              </div>
            )}
          </div>
        )}

        {/* Content */}
        <div className="flex flex-col gap-1.5 p-3">

          {/* Title + actions */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0">
              {!overlay && (
                <button
                  onClick={toggleVisited}
                  aria-label={visited ? 'Marcar como no visitado' : 'Marcar como visitado'}
                  title={visited ? 'Visitado' : 'Marcar como visitado'}
                  className="flex-shrink-0 -ml-1 -mt-0.5 p-1.5 flex items-center justify-center"
                >
                  <span className={cn(
                    'w-[20px] h-[20px] rounded-full border-2 flex items-center justify-center transition-colors',
                    visited
                      ? 'bg-brand-400 border-brand-400 text-white'
                      : 'border-ink/25 text-transparent hover:border-brand-400',
                  )}>
                    <Check size={12} strokeWidth={3.5} />
                  </span>
                </button>
              )}
              <p
                className={cn(
                  'text-[15px] font-semibold leading-tight line-clamp-2',
                  visited ? 'line-through text-ink-faint' : 'text-ink',
                  !overlay && onFocus && 'cursor-pointer hover:text-brand-400 transition-colors',
                )}
                onClick={() => !overlay && onFocus?.(place)}
              >
                {place.title}
              </p>
            </div>

            {!overlay && (
              <div className="flex items-center gap-0.5 flex-shrink-0 -mr-1">
                {/* ⭐ imprescindible: siempre visible cuando está activa (no se
                    oculta con el resto de acciones al quitar el ratón). Para un
                    'viewer' se muestra fija (sin toggle) si ya está marcada; si
                    no lo está, no hay nada que ofrecerle. */}
                {canEdit ? (
                  <button
                    onClick={toggleStarred}
                    aria-label={starred ? 'Quitar de imprescindibles' : 'Marcar como imprescindible'}
                    title={starred ? 'Imprescindible ⭐' : 'Marcar como imprescindible'}
                    className={cn(
                      'p-2 rounded-lg transition-colors',
                      starred
                        ? 'text-amber-500'
                        : 'text-ink-faint opacity-100 md:opacity-0 md:group-hover:opacity-100 hover:text-amber-500 hover:bg-amber-500/10',
                    )}
                  >
                    <Star size={15} className={cn(starred && 'fill-amber-500')} />
                  </button>
                ) : starred ? (
                  <span className="p-2 text-amber-500" title="Imprescindible ⭐">
                    <Star size={15} className="fill-amber-500" />
                  </span>
                ) : null}
                {/* En móvil siempre visibles (no hay hover) y con área táctil ≥40px;
                    en escritorio se revelan al pasar el ratón. */}
                {canEdit && (
                  <div className="flex items-center gap-0.5 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                    {getMoveData && onMove && place.trip_day_id && (
                      <MoveEditor
                        placeId={place.id}
                        placeTitle={place.title}
                        currentDayId={place.trip_day_id}
                        getData={getMoveData}
                        onMove={handleMove}
                        trigger={({ onClick }) => (
                          <button
                            onClick={onClick}
                            className="p-2 rounded-lg text-ink-faint hover:text-ink hover:bg-surface-subtle transition-colors"
                            aria-label="Mover"
                            title="Mover"
                          >
                            <ArrowUpDown size={15} />
                          </button>
                        )}
                      />
                    )}
                    <button
                      {...attributes} {...listeners}
                      className="p-2 rounded-lg text-ink-faint hover:text-ink hover:bg-surface-subtle cursor-grab active:cursor-grabbing touch-none"
                      aria-label="Reordenar"
                    >
                      <GripVertical size={15} />
                    </button>
                    <button
                      onClick={handleDelete}
                      className="p-2 rounded-lg text-ink-faint hover:text-red-500 hover:bg-red-500/10 transition-[color,background-color]"
                      aria-label="Eliminar"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Category chip + address */}
          <div className="flex items-center gap-1.5 min-w-0">
            <span className={cn('inline-flex flex-shrink-0 items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full', config.bg, config.text)}>
              <Icon size={9} strokeWidth={2.5} />{config.label}
            </span>
            {place.address && (
              <button
                type="button"
                onClick={() => !overlay && onFocus?.(place)}
                className="min-w-0 truncate text-left text-[12px] text-ink-faint hover:text-brand-400 transition-colors"
              >
                {place.address.split(',')[0]}
              </button>
            )}
          </div>

          {/* Aviso de horario (prioridad): cerrado permanente > cierra ese día >
              llegas cuando ya cerró > llegas justo. */}
          {!overlay && permanentlyClosed ? (
            <span
              className="inline-flex w-fit items-center gap-1 text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400"
              title="Google marca este sitio como cerrado permanentemente. Puede que ya no exista."
            >
              <AlertTriangle size={10} strokeWidth={2.5} />
              Cerrado permanentemente
            </span>
          ) : !overlay && closedWarning ? (
            <span
              className="inline-flex w-fit items-center gap-1 text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400"
              title="Según los horarios de Google, este sitio no abre el día en que lo tienes planificado. Verifica antes de ir."
            >
              <AlertTriangle size={10} strokeWidth={2.5} />
              Suele cerrar este día
            </span>
          ) : !overlay && closingInfo?.status === 'late' ? (
            <span
              className="inline-flex w-fit items-center gap-1 text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400"
              title={`Cierra a las ${closingInfo.closeTime} y tu llegada estimada es más tarde. Reordena el día para no encontrarlo cerrado.`}
            >
              <AlertTriangle size={10} strokeWidth={2.5} />
              Cierra {closingInfo.closeTime} · llegas tarde
            </span>
          ) : !overlay && closingInfo?.status === 'tight' ? (
            <span
              className="inline-flex w-fit items-center gap-1 text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400"
              title={`Cierra a las ${closingInfo.closeTime} y llegas con poco margen. Ve con tiempo.`}
            >
              <AlertTriangle size={10} strokeWidth={2.5} />
              Cierra {closingInfo.closeTime} · vas justo
            </span>
          ) : !overlay && overflow ? (
            <span
              className="inline-flex w-fit items-center gap-1 text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-ink/[0.06] text-ink-faint"
              title="No hay tiempo suficiente para llegar dentro del horario del día. Reordena o mueve esta parada a otro día."
            >
              No cabe hoy
            </span>
          ) : null}

          {/* Llegada estimada + estancia editable — siempre visibles (la
              estancia efectiva siempre resuelve a algo) para que la cadena
              de horas nunca parezca "mágica". Manual = firme, ai/default = ~.
              <div>, no <p> — DurationEditor renderiza un <div> raíz (y en
              móvil, un portal con contenido de bloque), inválido dentro de
              un párrafo. */}
          <div className="flex items-center gap-1.5 text-[11.5px] text-ink-muted leading-tight flex-wrap">
            {estimatedArrival && (
              <span className="inline-flex items-center gap-1 text-ink-faint" title="Hora aproximada de llegada (estimada con los tiempos de trayecto)">
                <Clock size={11} className="flex-shrink-0" />
                ~{estimatedArrival}
              </span>
            )}
            {estimatedArrival && <span className="text-ink-faint/40">·</span>}
            {fixedLate && timeLabel && (
              <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium" title="Con los tiempos anteriores no llegas a la hora fija de esta parada">
                <AlertTriangle size={11} className="flex-shrink-0" />
                Llegarías ~{fixedLate} · sale {timeLabel}
              </span>
            )}
            {fixedLate && timeLabel && <span className="text-ink-faint/40">·</span>}
            <DurationEditor
              value={place.duration_min}
              onChange={handleDurationChange}
              trigger={({ onClick }) => (
                <button
                  onClick={onClick}
                  disabled={overlay || !canEdit}
                  className={cn(
                    'inline-flex items-center gap-1 transition-colors',
                    (overlay || !canEdit) ? 'pointer-events-none' : 'hover:text-brand-400',
                    isManualDwell ? 'text-ink-muted font-medium' : 'text-ink-faint',
                  )}
                  title={canEdit ? 'Duración de la visita — toca para cambiarla' : 'Duración de la visita'}
                >
                  <Timer size={11} className="flex-shrink-0" />
                  {isManualDwell ? fmtDuration(dwellMin) : `~${fmtDuration(dwellMin)}`}
                </button>
              )}
            />
            {/* Sin hora fija: "+ hora" discreto (con hora, el chip de la cabecera la edita). */}
            {canEdit && !overlay && !timeLabel && (
              <TimeEditor
                value={null}
                onChange={handleTimeChange}
                trigger={({ onClick }) => (
                  <button
                    onClick={onClick}
                    className="inline-flex items-center gap-1 text-ink-faint/60 hover:text-brand-400 md:opacity-0 md:group-hover:opacity-100 transition-[color,opacity]"
                    title="Fijar una hora para esta parada"
                  >
                    <Clock size={11} className="flex-shrink-0" />
                    + hora
                  </button>
                )}
              />
            )}
          </div>

          {/* GPS en vivo (Ronda E) — por qué se movió la hora de ESTA parada. */}
          {liveGpsMin != null && (
            <p className="flex items-center gap-1 text-[10.5px] text-ink-faint/80 italic leading-tight mt-0.5">
              <MapPin size={10} className="flex-shrink-0" />
              ~{liveGpsMin} min desde tu posición
            </p>
          )}

          {/* Cost — visible when set; solo tappable para quien puede editar.
              Ronda S — ÷N con effectiveSplitCount (dinámico: participantes
              reales > miembros actuales del viaje > split_count legacy),
              nunca el split_count congelado al guardar. Ronda S2 — group
              muestra ÷N (de siempre); per_person muestra "c/u" (cada uno
              suma el entero, no se divide). */}
          {!overlay && costValue != null && (
            <div className="mt-0.5">
              {canEdit ? (
                <button onClick={() => setSheetOpen(true)}>
                  <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 dark:bg-emerald-500/15 px-2 py-0.5 rounded-md hover:bg-emerald-500/15 dark:hover:bg-emerald-500/20 transition-colors">
                    {costText}
                    {splitMode === 'group' && <span className="font-normal opacity-70 ml-0.5">÷{effectiveSplitCount({ cost: costValue, is_shared: isShared, split_count: splitCount, split_member_ids: splitMemberIds }, members)}</span>}
                    {splitMode === 'per_person' && <span className="font-normal opacity-70 ml-0.5">c/u</span>}
                  </span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 dark:bg-emerald-500/15 px-2 py-0.5 rounded-md">
                  {costText}
                  {splitMode === 'group' && <span className="font-normal opacity-70 ml-0.5">÷{effectiveSplitCount({ cost: costValue, is_shared: isShared, split_count: splitCount, split_member_ids: splitMemberIds }, members)}</span>}
                  {splitMode === 'per_person' && <span className="font-normal opacity-70 ml-0.5">c/u</span>}
                </span>
              )}
            </div>
          )}

          {/* Notes — Wanderlog-style: always shows text or a faint placeholder.
              Para 'viewer': solo lectura, sin placeholder de "añadir" (nada que ofrecer). */}
          {!overlay && (
            editingNotes ? (
              <div className={cn('mt-0.5', savingNotes && 'opacity-50')}>
                <textarea
                  ref={textareaRef}
                  value={notesValue}
                  onChange={e => setNotesValue(e.target.value)}
                  onBlur={saveNotes}
                  onKeyDown={e => {
                    if (e.key === 'Escape') { setEditingNotes(false); setNotesValue(place.notes ?? '') }
                  }}
                  rows={2}
                  placeholder="Notas, enlaces, horarios…"
                  className="w-full text-[12px] text-ink bg-surface-subtle border border-brand-400/30 rounded-lg px-2.5 py-1.5 resize-none focus:outline-none focus:ring-2 focus:ring-brand-400/30 placeholder:text-ink-faint"
                />
              </div>
            ) : notesValue && canEdit ? (
              <button onClick={startEditNotes} className="mt-0.5 w-full text-left">
                <p className="text-[12px] text-ink-muted italic leading-snug line-clamp-2 hover:text-ink transition-colors">
                  {notesValue}
                </p>
              </button>
            ) : notesValue ? (
              <p className="mt-0.5 text-[12px] text-ink-muted italic leading-snug line-clamp-2">
                {notesValue}
              </p>
            ) : canEdit ? (
              <button onClick={startEditNotes} className="mt-0.5 w-full text-left">
                <p className="text-[12px] text-ink-faint/55 leading-snug hover:text-ink-faint transition-colors">
                  Añadir notas, enlaces, etc. aquí
                </p>
              </button>
            ) : null
          )}

          {/* + gasto — discreet hover affordance when no cost yet */}
          {!overlay && canEdit && costValue == null && (
            <button
              onClick={() => setSheetOpen(true)}
              className="mt-0.5 self-start text-[11px] text-ink-faint/55 hover:text-ink opacity-0 group-hover:opacity-100 transition-[color,opacity]"
            >
              + gasto
            </button>
          )}
        </div>

      </div>

      {!overlay && (
        <ExpenseSheet
          open={sheetOpen}
          placeTitle={place.title}
          initialCost={costValue}
          initialSplitCount={splitCount}
          saving={savingExpense}
          onClose={() => setSheetOpen(false)}
          onSave={handleSheetSave}
          tripId={tripId}
          initialOriginal={placeOriginal}
          paidBy={place.paid_by}
          ownerId={ownerId}
          members={members}
          viewerId={viewerId}
          initialSplitMemberIds={splitMemberIds}
          initialSplitMode={splitMode}
        />
      )}
    </div>
  )
}

export const PlaceItem = memo(PlaceItemImpl)
