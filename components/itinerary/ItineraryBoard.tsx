'use client'
import { type AmountOriginal } from '@/lib/currency/convert'
import { useState, useCallback, useMemo, useRef } from 'react'
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  closestCorners,
  type DragStartEvent,
  type DragOverEvent,
  type DragEndEvent,
} from '@dnd-kit/core'
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { toast } from 'sonner'
import { type DayWithPlaces, type DayPatch, type Place } from '@/lib/trips/places'
import { type Accommodation } from '@/lib/trips/accommodations'
import { type Flight } from '@/lib/trips/flights'
import { type TravelMode } from '@/lib/trips/routes'
import { type BudgetMember, type SplitMode } from '@/lib/trips/budget'
import { type SegmentRoute } from '@/lib/offline/segmentRoutes'
import { type TripAttachment } from '@/app/actions/attachments'
import { reorderPlaces, type AdjustedDuration } from '@/app/actions/places'
import { repositionMoves } from '@/lib/trips/ordering'
import { type MoveData } from './MoveEditor'
import { DayColumn } from './DayColumn'
import { type RestoreResult } from '@/app/actions/compare'
import { DaySuggestions } from './DaySuggestions'
import { PlaceItem } from './PlaceItem'

export type { PlaceMap } from '@/lib/trips/placeTypes'
import { type PlaceMap } from '@/lib/trips/placeTypes'

export function buildMap(days: DayWithPlaces[]): PlaceMap {
  return Object.fromEntries(days.map(d => [d.id, [...d.places]]))
}

function findContainer(map: PlaceMap, id: string): string | undefined {
  if (id in map) return id
  return Object.keys(map).find(key => map[key].some(p => p.id === id))
}

interface Props {
  days: DayWithPlaces[]
  tripId: string
  tripTitle: string
  destination: string
  items: PlaceMap
  setItems: React.Dispatch<React.SetStateAction<PlaceMap>>
  segmentModes: Record<string, TravelMode>
  segmentDurations: Record<string, number | null>
  /** F5 — línea/sentido/paradas/tarifa por tramo transit (reemplaza al antiguo `segmentTransit`). */
  segmentRoutes?: Record<string, SegmentRoute>
  onSegmentModeChange: (fromId: string, toId: string, mode: TravelMode) => void
  onPlaceFocus?: (place: Place) => void
  /** Título / horario del día — parchea los días en TripDetailView (las actions ya no revalidan). */
  onDayPatched?: (dayId: string, patch: DayPatch) => void
  /** Ronda S7 — alta en la Lista de deseos (restaurar una versión del día manda paradas allí). */
  onWishlistAdd?: (place: Place) => void
  onExpenseChange?: (placeId: string, cost: number | null, isShared: boolean, splitCount: number, paidBy: string | null, splitMode: SplitMode, original: AmountOriginal | null) => void
  /** Ronda O — dueño del viaje (fallback de paid_by), miembros seleccionables
   *  en "Es un gasto de…" (ExpenseSheet) y quién mira. */
  ownerId?: string
  members?: BudgetMember[]
  viewerId?: string | null
  accommodations?: Accommodation[]
  wishlistPlaces?: Place[]
  flights?: Flight[]
  /** Lugares que suelen estar cerrados el día en que están planificados. */
  closedPlaceIds?: Set<string>
  /** Lugares marcados como cerrados permanentemente por Google. */
  permanentlyClosedIds?: Set<string>
  /** Hora de cierre (min desde medianoche) por parada, para avisar si se llega tarde. */
  closingByPlaceId?: Record<string, number>
  /** Sugerencias de asistente por día (falta de hotel, tramo largo). */
  suggestionsByDay?: Record<string, import('@/lib/trips/suggestions').DaySuggestion[]>
  onNavigateSection?: (section: 'stays' | 'flights') => void
  /** Parada resaltada al clicar su pin en el mapa. */
  highlightedPlaceId?: string | null
  /** Fin del día por defecto del viaje (min desde medianoche) — cada día puede anularlo. */
  tripDayEndMin: number
  /** Inicio del día por defecto del viaje (min desde medianoche) — cada día puede anularlo. */
  tripDayStartMin: number
  /** "Optimizar ruta" / "Deshacer" — fuente única en TripDetailView (useDayOptimizer), compartida con el sheet del mapa. */
  onOptimizeDay: (dayId: string) => void
  onUndoOptimize: (dayId: string) => void
  undoByDay: Record<string, Place[]>
  /** Invalida el snapshot de "Deshacer" de los días afectados tras un reorder MANUAL (drag&drop) — llamado desde handleDragEnd. */
  onManualReorder: (dayIds: string[]) => void
  /** Ronda I — false para un colaborador 'viewer': apaga drag (sensores vacíos)
   *  y toda mutación de la tarjeta/día (papelera, editores, altas, IA). */
  canEdit: boolean
  /** F5 — señal online/offline única de TripDetailView: el conector del día
   *  la pasa a TransitStepsCard ("Sin conexión · guardado en el móvil"). */
  online?: boolean
  /** Ronda S3 — lista compartida de adjuntos del viaje (TripDetailView), para
   *  derivar el chip de documentos por día (antes: useDocumentDayCount, su
   *  propia llamada de red con caché por promesa — redundante ahora que la
   *  página ya trae estos datos). */
  attachments?: TripAttachment[]
}

// AdjustedDuration siempre viene de un camino con IA (estimateDurationsAI /
// estimateDurationForPlace) — de ahí que aquí source SIEMPRE sea 'ai'. Antes
// solo se parcheaba duration_min y el chip se quedaba con un duration_source
// desfasado (invisible mientras null y 'ai' se pinten igual, pero incorrecto).
const applyDurationUpdates = (items: PlaceMap, updated: AdjustedDuration[]): PlaceMap => {
  const byId = new Map(updated.map(u => [u.id, u.duration_min]))
  const next: PlaceMap = {}
  for (const [dayId, arr] of Object.entries(items)) {
    next[dayId] = arr.map(p => byId.has(p.id) ? { ...p, duration_min: byId.get(p.id)!, duration_source: 'ai' } : p)
  }
  return next
}

/** Patchea una sola parada tras una edición MANUAL — mismo shape que
 *  applyDurationUpdates pero con el source explícito (incluye null, al
 *  "quitar" y volver al default de categoría). */
const applyDurationChange = (items: PlaceMap, placeId: string, minutes: number | null, source: string | null): PlaceMap => {
  const next: PlaceMap = {}
  for (const [dayId, arr] of Object.entries(items)) {
    next[dayId] = arr.map(p => p.id === placeId ? { ...p, duration_min: minutes, duration_source: source } : p)
  }
  return next
}

export function ItineraryBoard({ days, tripId, tripTitle, destination, items, setItems, segmentModes, segmentDurations, segmentRoutes, onSegmentModeChange, onPlaceFocus, onDayPatched, onWishlistAdd, onExpenseChange, ownerId, members, viewerId, accommodations, wishlistPlaces, flights, closedPlaceIds, permanentlyClosedIds, closingByPlaceId, suggestionsByDay, onNavigateSection, highlightedPlaceId, tripDayEndMin, tripDayStartMin, onOptimizeDay, onUndoOptimize, undoByDay, onManualReorder, canEdit, online, attachments }: Props) {
  // Ronda S3 — recuento de documentos vinculados por día, derivado de la
  // lista compartida (ver comentario de la prop) en vez de una llamada propia.
  const documentCountByDay = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const a of attachments ?? []) {
      if (!a.trip_day_id) continue
      counts[a.trip_day_id] = (counts[a.trip_day_id] ?? 0) + 1
    }
    return counts
  }, [attachments])

  // Ronda S7 — historial del día: se restauró una versión. Las filas vienen de
  // select('*') (sin split_member_ids), así que se conservan los de la UI actual.
  const handleDayRestored = useCallback((dayId: string, result: RestoreResult) => {
    setItems(prev => {
      const before = new Map((prev[dayId] ?? []).map(p => [p.id, p]))
      return { ...prev, [dayId]: result.places.map(p => ({ ...p, split_member_ids: before.get(p.id)?.split_member_ids })) }
    })
    for (const p of result.wishlist) onWishlistAdd?.(p)
  }, [setItems, onWishlistAdd])

  const handlePlaceDeleted = useCallback((dayId: string, placeId: string) => {
    setItems(prev => ({ ...prev, [dayId]: (prev[dayId] ?? []).filter(p => p.id !== placeId) }))
  }, [setItems])
  // "Ajustar duraciones con IA" escribe duration_min directamente en BD —
  // esto patchea el estado local para que se vea sin recargar la página.
  const handleDurationsAdjusted = useCallback((updated: AdjustedDuration[]) => {
    if (!updated.length) return
    setItems(prev => applyDurationUpdates(prev, updated))
  }, [setItems])
  // Edición MANUAL de estancia desde la tarjeta — mismo patrón que
  // handleExpenseChange: patchea items SÍNCRONO (optimista) antes de que la
  // escritura en BD termine, y de nuevo (con el valor previo) si falla. El
  // chip de PlaceItem deriva SIEMPRE de `place.duration_min`/`duration_source`
  // (props), nunca de un estado local propio — así la cadena de horas
  // (estimateArrivals, que lee `places` = items) recalcula al instante, sin
  // depender del round-trip de la sincronización en vivo.
  const handleDurationChange = useCallback((placeId: string, minutes: number | null, source: string | null) => {
    setItems(prev => applyDurationChange(prev, placeId, minutes, source))
  }, [setItems])
  const [activePlace, setActivePlace] = useState<Place | null>(null)
  // Items/días vigentes por ref: handleMovePlace y getMoveData son ESTABLES (las
  // tarjetas van en React.memo) y leen siempre el estado actual desde aquí.
  const itemsRef = useRef(items)
  itemsRef.current = items
  const daysRef = useRef(days)
  daysRef.current = days
  const getMoveData = useCallback((): MoveData => ({ days: daysRef.current, items: itemsRef.current }), [])
  // Edición puntual de una parada (hora fija) — patchea items síncronamente (D18).
  const handlePlacePatched = useCallback((placeId: string, patch: Partial<Place>) => {
    setItems(prev => {
      for (const dayId of Object.keys(prev)) {
        const idx = prev[dayId].findIndex(p => p.id === placeId)
        if (idx !== -1) {
          const arr = [...prev[dayId]]
          arr[idx] = { ...arr[idx], ...patch }
          return { ...prev, [dayId]: arr }
        }
      }
      return prev
    })
  }, [setItems])
  // Dónde estaba la parada al empezar el arrastre (día + vecino anterior) para
  // saber si realmente se movió y qué días invalidar.
  const dragOriginRef = useRef<{ dayId: string; prevId: string | null } | null>(null)

  // Ratón (desktop) y táctil (móvil) por separado. Antes había un PointerSensor
  // que en el móvil capturaba el toque y arrastraba al mover 6px → al scrollear
  // se reordenaba sin querer. Con MouseSensor (solo ratón) + TouchSensor con
  // delay, en el móvil hay que MANTENER PULSADO ~0,25s para arrastrar; el scroll
  // normal ya no mueve el orden.
  const mouseSensor    = useSensor(MouseSensor, { activationConstraint: { distance: 6 } })
  const touchSensor    = useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } })
  const keyboardSensor = useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  // Ronda I — un 'viewer' no puede arrastrar: sin sensores, dnd-kit nunca
  // arma un drag por ratón/táctil/teclado (belt-and-suspenders con ocultar
  // el asa en PlaceItem).
  const sensors = useSensors(...(canEdit ? [mouseSensor, touchSensor, keyboardSensor] : []))

  const handleDragStart = useCallback(({ active }: DragStartEvent) => {
    const containerId = findContainer(items, active.id as string)
    if (!containerId) return
    const place = items[containerId].find(p => p.id === active.id)
    const idx = items[containerId].findIndex(p => p.id === active.id)
    dragOriginRef.current = { dayId: containerId, prevId: items[containerId][idx - 1]?.id ?? null }
    setActivePlace(place ?? null)
  }, [items])

  const handleDragOver = useCallback(({ active, over }: DragOverEvent) => {
    if (!over) return
    const activeId = active.id as string
    const overId = over.id as string
    const activeContainer = findContainer(items, activeId)
    const overContainer = findContainer(items, overId)
    if (!activeContainer || !overContainer || activeContainer === overContainer) return

    setItems(prev => {
      const activeItems = [...prev[activeContainer]]
      const overItems   = [...prev[overContainer]]
      const activeIdx   = activeItems.findIndex(p => p.id === activeId)
      const overIdx     = overItems.findIndex(p => p.id === overId)
      const [moved]     = activeItems.splice(activeIdx, 1)
      const insertAt    = overIdx >= 0 ? overIdx : overItems.length
      overItems.splice(insertAt, 0, { ...moved, trip_day_id: overContainer })
      return { ...prev, [activeContainer]: activeItems, [overContainer]: overItems }
    })
  }, [items, setItems])

  const handleDragEnd = useCallback(async ({ active, over }: DragEndEvent) => {
    setActivePlace(null)
    if (!over) return

    const activeId = active.id as string
    const overId   = over.id as string
    const activeContainer = findContainer(items, activeId)
    const overContainer   = findContainer(items, overId)
    if (!activeContainer || !overContainer) return

    let nextItems = items

    if (activeContainer === overContainer) {
      const arr      = [...items[activeContainer]]
      const oldIdx   = arr.findIndex(p => p.id === activeId)
      const newIdx   = arr.findIndex(p => p.id === overId)
      if (oldIdx !== newIdx) {
        nextItems = { ...items, [activeContainer]: arrayMove(arr, oldIdx, newIdx) }
      }
    }

    // Persistimos SOLO la parada movida (sort_order es FLOAT8: valor entre sus
    // vecinos finales); si no hay hueco, solo las filas que cambian. Un cruce
    // de día ya movió la parada en handleDragOver: aquí está en su contenedor
    // final, así que basta con la posición que ocupa. Si no se movió nada
    // (soltada en su sitio original) no se envía nada.
    const origin = dragOriginRef.current
    dragOriginRef.current = null
    const moved = nextItems[activeContainer]?.find(p => p.id === activeId)
    const unchanged = origin
      && origin.dayId === activeContainer
      && origin.prevId === (nextItems[activeContainer][nextItems[activeContainer].findIndex(p => p.id === activeId) - 1]?.id ?? null)
    if (!moved || unchanged) return

    const { moves, patched } = repositionMoves(activeContainer, nextItems[activeContainer], activeId)
    if (moves.length === 0) return
    nextItems = {
      ...nextItems,
      [activeContainer]: nextItems[activeContainer].map(p => p.id in patched ? { ...p, sort_order: patched[p.id] } : p),
    }
    setItems(nextItems)

    // Un reorder MANUAL invalida el snapshot de "Deshacer optimización" de
    // los días afectados — vive en TripDetailView (useDayOptimizer) ahora,
    // compartido con el sheet del mapa.
    onManualReorder(origin && origin.dayId !== activeContainer ? [origin.dayId, activeContainer] : [activeContainer])

    try {
      await reorderPlaces({ tripId, moves })
    } catch {
      toast.error('No se pudo guardar el orden')
      // Revert to server state — next page load will fix
    }
  }, [items, tripId, setItems, onManualReorder])

  // "Mover a…": UNA fila con sort_order fraccional entre los vecinos del hueco
  // elegido (y trip_day_id si cambia de día), optimista con revert si falla.
  const handleMovePlace = useCallback(async (placeId: string, targetDayId: string, afterPlaceId: string | null) => {
    const cur = itemsRef.current
    const fromDay = findContainer(cur, placeId)
    const moved = fromDay ? cur[fromDay].find(p => p.id === placeId) : undefined
    if (!fromDay || !moved) return
    const target = (cur[targetDayId] ?? []).filter(p => p.id !== placeId)
    const idx = afterPlaceId == null ? -1 : target.findIndex(p => p.id === afterPlaceId)
    if (afterPlaceId != null && idx === -1) return
    const finalTarget = [...target.slice(0, idx + 1), { ...moved, trip_day_id: targetDayId }, ...target.slice(idx + 1)]
    const { moves, patched } = repositionMoves(targetDayId, finalTarget, placeId)
    if (moves.length === 0) return
    const next: PlaceMap = {
      ...cur,
      [targetDayId]: finalTarget.map(p => p.id in patched ? { ...p, sort_order: patched[p.id] } : p),
    }
    if (fromDay !== targetDayId) next[fromDay] = cur[fromDay].filter(p => p.id !== placeId)
    setItems(next)
    onManualReorder(fromDay === targetDayId ? [fromDay] : [fromDay, targetDayId])
    try {
      await reorderPlaces({ tripId, moves })
      toast('Movida')
    } catch {
      setItems(prev => ({ ...prev, [fromDay]: cur[fromDay], [targetDayId]: cur[targetDayId] ?? [] }))
      toast.error('No se pudo mover la parada')
    }
  }, [tripId, setItems, onManualReorder])

  const handlePlaceAdded = useCallback((dayId: string, place: Place) => {
    // Sort by sort_order so a place added via "+ agregar aquí" between two
    // existing places lands at its real position immediately instead of being
    // appended to the end until the next refresh. The fractional sort_order
    // (e.g. 1.5 between 1 and 2) is set by AddPlaceInline / createPlace.
    setItems(prev => ({
      ...prev,
      [dayId]: [...(prev[dayId] ?? []), place].sort(
        (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0),
      ),
    }))
  }, [setItems])

  const allTripPlaceNames = Object.values(items).flat().map(p => p.title)

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
    >
      <div className="space-y-5 max-w-2xl">
        {days.map((day, i) => (
          <div key={day.id} id={`day-${day.id}`}>
          {suggestionsByDay?.[day.id]?.length && onNavigateSection ? (
            <DaySuggestions suggestions={suggestionsByDay[day.id]} onNavigate={onNavigateSection} />
          ) : null}
          <DayColumn
            day={day}
            dayIndex={i}
            places={items[day.id] ?? []}
            onOptimizeDay={onOptimizeDay}
            onUndoOptimize={onUndoOptimize}
            canUndoOptimize={!!undoByDay[day.id]}
            tripId={tripId}
            tripTitle={tripTitle}
            destination={destination}
            segmentModes={segmentModes}
            segmentDurations={segmentDurations}
            segmentRoutes={segmentRoutes}
            online={online}
            onPlaceAdded={handlePlaceAdded}
            onPlaceDeleted={handlePlaceDeleted}
            onSegmentModeChange={onSegmentModeChange}
            onPlaceFocus={onPlaceFocus}
            onDayPatched={onDayPatched}
            onDayRestored={handleDayRestored}
            onExpenseChange={onExpenseChange}
            ownerId={ownerId}
            members={members}
            viewerId={viewerId}
            onDurationsAdjusted={handleDurationsAdjusted}
            onDurationChange={handleDurationChange}
            onPlacePatched={handlePlacePatched}
            getMoveData={getMoveData}
            onMovePlace={handleMovePlace}
            isDragging={activePlace != null}
            accommodations={accommodations}
            wishlistPlaces={wishlistPlaces}
            flights={flights}
            allTripPlaces={allTripPlaceNames}
            closedPlaceIds={closedPlaceIds}
            permanentlyClosedIds={permanentlyClosedIds}
            closingByPlaceId={closingByPlaceId}
            highlightedPlaceId={highlightedPlaceId}
            tripDayEndMin={tripDayEndMin}
            tripDayStartMin={tripDayStartMin}
            allDays={days}
            allItems={items}
            canEdit={canEdit}
            documentCount={documentCountByDay[day.id] ?? 0}
          />
          </div>
        ))}
      </div>

      <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.18, 0.67, 0.6, 1.22)' }}>
        {activePlace && <PlaceItem place={activePlace} tripId={tripId} overlay />}
      </DragOverlay>
    </DndContext>
  )
}
