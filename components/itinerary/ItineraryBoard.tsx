'use client'
import { useState, useCallback } from 'react'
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
import { type DayWithPlaces, type Place } from '@/lib/trips/places'
import { type Accommodation } from '@/lib/trips/accommodations'
import { type Flight } from '@/lib/trips/flights'
import { type TravelMode } from '@/lib/trips/routes'
import { reorderPlaces, type AdjustedDuration } from '@/app/actions/places'
import { DayColumn } from './DayColumn'
import { DaySuggestions } from './DaySuggestions'
import { PlaceItem } from './PlaceItem'

export type PlaceMap = Record<string, Place[]>

export function buildMap(days: DayWithPlaces[]): PlaceMap {
  return Object.fromEntries(days.map(d => [d.id, [...d.places]]))
}

// Rough great-circle distance (km) — good enough for ordering stops within a day.
function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371, toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat), dLng = toRad(b.lng - a.lng)
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(s))
}

const persistOrder = (tripId: string, dayId: string, order: Place[]) =>
  reorderPlaces({ tripId, moves: order.map((p, idx) => ({ placeId: p.id, dayId, sortOrder: idx })) })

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
  segmentTransit?: Record<string, import('@/app/actions/routes').DirectionStep[]>
  onSegmentModeChange: (fromId: string, toId: string, mode: TravelMode) => void
  onPlaceFocus?: (place: Place) => void
  onExpenseChange?: (placeId: string, cost: number | null, isShared: boolean, splitCount: number) => void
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

export function ItineraryBoard({ days, tripId, tripTitle, destination, items, setItems, segmentModes, segmentDurations, segmentTransit, onSegmentModeChange, onPlaceFocus, onExpenseChange, accommodations, wishlistPlaces, flights, closedPlaceIds, permanentlyClosedIds, closingByPlaceId, suggestionsByDay, onNavigateSection, highlightedPlaceId, tripDayEndMin, tripDayStartMin }: Props) {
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
  // Per-day snapshot of the order before "Optimizar ruta", so we can offer a
  // persistent in-header "Deshacer" instead of relying on an ephemeral toast.
  const [undoByDay, setUndoByDay] = useState<Record<string, Place[]>>({})

  // Ratón (desktop) y táctil (móvil) por separado. Antes había un PointerSensor
  // que en el móvil capturaba el toque y arrastraba al mover 6px → al scrollear
  // se reordenaba sin querer. Con MouseSensor (solo ratón) + TouchSensor con
  // delay, en el móvil hay que MANTENER PULSADO ~0,25s para arrastrar; el scroll
  // normal ya no mueve el orden.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const handleDragStart = useCallback(({ active }: DragStartEvent) => {
    const containerId = findContainer(items, active.id as string)
    if (!containerId) return
    const place = items[containerId].find(p => p.id === active.id)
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
        setItems(nextItems)
      }
    }

    // A manual reorder invalidates the stored "Deshacer optimización" snapshot
    setUndoByDay(prev => {
      if (!prev[activeContainer] && !prev[overContainer]) return prev
      const n = { ...prev }; delete n[activeContainer]; delete n[overContainer]; return n
    })

    // Persist only the affected days
    const affectedDays = new Set([activeContainer, overContainer])
    const moves = Array.from(affectedDays).flatMap(dayId =>
      (nextItems[dayId] ?? []).map((place, idx) => ({
        placeId: place.id,
        dayId,
        sortOrder: idx,
      }))
    )

    try {
      await reorderPlaces({ tripId, moves })
    } catch {
      toast.error('No se pudo guardar el orden')
      // Revert to server state — next page load will fix
    }
  }, [items, tripId, setItems])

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

  // "Optimizar ruta" — greedy nearest-neighbour from the first stop. Places
  // without coordinates keep their relative order at the end.
  const handleOptimizeDay = useCallback(async (dayId: string) => {
    const arr = items[dayId] ?? []
    const withCoords = arr.filter(p => p.lat != null && p.lng != null)
    if (withCoords.length < 3) {
      toast('Necesitas al menos 3 lugares con ubicación para optimizar')
      return
    }
    const remaining = [...withCoords]
    const ordered: Place[] = [remaining.shift()!]
    while (remaining.length) {
      const last = ordered[ordered.length - 1]
      let bestIdx = 0, bestD = Infinity
      remaining.forEach((p, i) => {
        const d = haversineKm({ lat: last.lat!, lng: last.lng! }, { lat: p.lat!, lng: p.lng! })
        if (d < bestD) { bestD = d; bestIdx = i }
      })
      ordered.push(remaining.splice(bestIdx, 1)[0])
    }
    const next = [...ordered, ...arr.filter(p => p.lat == null || p.lng == null)]

    if (next.every((p, i) => p.id === arr[i].id)) {
      toast('Este día ya está en el orden más corto ✓ · nada que reordenar')
      return
    }
    const prevOrder = arr // snapshot for the in-header "Deshacer"
    setItems(prev => ({ ...prev, [dayId]: next }))
    try {
      await persistOrder(tripId, dayId, next)
      setUndoByDay(prev => ({ ...prev, [dayId]: prevOrder }))
      toast.success('Ruta optimizada · pulsa "Deshacer" para revertir')
    } catch {
      setItems(prev => ({ ...prev, [dayId]: prevOrder })) // revert optimistic update
      toast.error('No se pudo optimizar la ruta')
    }
  }, [items, tripId, setItems])

  const handleUndoOptimize = useCallback(async (dayId: string) => {
    const prevOrder = undoByDay[dayId]
    if (!prevOrder) return
    setItems(prev => ({ ...prev, [dayId]: prevOrder }))
    setUndoByDay(prev => { const n = { ...prev }; delete n[dayId]; return n })
    try { await persistOrder(tripId, dayId, prevOrder); toast('Orden anterior restaurado') }
    catch { toast.error('No se pudo deshacer') }
  }, [undoByDay, tripId, setItems])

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
            onOptimizeDay={handleOptimizeDay}
            onUndoOptimize={handleUndoOptimize}
            canUndoOptimize={!!undoByDay[day.id]}
            tripId={tripId}
            tripTitle={tripTitle}
            destination={destination}
            segmentModes={segmentModes}
            segmentDurations={segmentDurations}
            segmentTransit={segmentTransit}
            onPlaceAdded={handlePlaceAdded}
            onPlaceDeleted={handlePlaceDeleted}
            onSegmentModeChange={onSegmentModeChange}
            onPlaceFocus={onPlaceFocus}
            onExpenseChange={onExpenseChange}
            onDurationsAdjusted={handleDurationsAdjusted}
            onDurationChange={handleDurationChange}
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
