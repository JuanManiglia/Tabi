'use client'
import { type AmountOriginal } from '@/lib/currency/convert'
import Link from 'next/link'
import { useState, useCallback, useMemo, useRef, useEffect } from 'react'
import { useRealtimeItinerary } from '@/lib/hooks/useRealtimeItinerary'
import { AnimatePresence, motion } from 'framer-motion'
import { toast } from 'sonner'
import { Calendar, Users, FileText, BedDouble, Plane, Heart, Columns2 } from 'lucide-react'
import { TripDetailHeader } from './TripDetailHeader'
import { TripSidebar, TripBottomNav, TRIP_SECTIONS, type TripSection } from './TripSidebar'
import { BudgetTab } from './BudgetTab'
import { StaysSection } from './StaysSection'
import { WishlistSection } from './WishlistSection'
import { FlightsSection } from './FlightsSection'
import { BookingsSection } from './BookingsSection'
import { DocumentsSection } from './DocumentsSection'
import { DiarySection } from './DiarySection'
import { NotesSection } from './NotesSection'
import { BeforeYouGoSection } from './BeforeYouGoSection'
import { TodaySection } from './TodaySection'
import { type TripWithStatus } from '@/lib/trips/queries'
import { type DayWithPlaces, type DayPatch, type Place } from '@/lib/trips/places'
import { type Accommodation } from '@/lib/trips/accommodations'
import { type Flight } from '@/lib/trips/flights'
import { type TripBooking } from '@/app/actions/bookings'
import { type TripAttachment } from '@/app/actions/attachments'
import { type DiaryEntry } from '@/lib/trips/diary'
import { type Collaborator, type CollaboratorRole } from '@/lib/trips/collaborators'
import { ItineraryBoard, buildMap, type PlaceMap } from '@/components/itinerary/ItineraryBoard'
import { suggestionsByDay } from '@/lib/trips/suggestions'
import { MapPanel } from '@/components/map/MapPanel'
import { TripMapsProvider } from '@/components/map/TripMapsProvider'
import { MobileMapDaySheet } from '@/components/map/MobileMapDaySheet'
import { type TravelMode, DAY_COLORS, deriveSegmentModes } from '@/lib/trips/routes'
import { type DirectionStep, type RouteResult, type SegmentStepsMap } from '@/app/actions/routes'
import { updateSegmentMode, reorderPlaces } from '@/app/actions/places'
import { getTripSocial, setPlaceVote, type TripSocial } from '@/app/actions/social'
import { haversineKm } from '@/lib/trips/schedule'
import { useIsDesktop } from '@/lib/hooks/useIsDesktop'
import { CurrencyContext } from '@/lib/context/CurrencyContext'
import { CollaboratorsSection } from './CollaboratorsSection'
import { type BudgetMember, type SplitMode } from '@/lib/trips/budget'
import { cn } from '@/lib/utils'
import { useOnlineStatus } from '@/lib/offline/useOnlineStatus'
import { saveTripSnapshot, getTripSnapshot } from '@/lib/offline/tripSnapshot'
import { loadTripSegmentRoutes, type SegmentRoute } from '@/lib/offline/segmentRoutes'
import { OfflineBanner } from './OfflineBanner'
import { OfflineDisabledPanel } from './OfflineDisabledPanel'

interface Props {
  trip: TripWithStatus
  itinerary: DayWithPlaces[]
  initialStays: Accommodation[]
  initialWishlist: Place[]
  initialFlights: Flight[]
  initialDiary: DiaryEntry[]
  initialCollaborators: Collaborator[]
  /** Ronda S3 — Reservas precargadas en la página (antes la única sección que
   *  disparaba su server action al abrirse, 1-3s en frío); fuente única aquí
   *  (D17), mismo patrón que stays/flights. `bookingsAvailable` = false si la
   *  migración 026 no está aplicada. */
  initialBookings: TripBooking[]
  bookingsAvailable: boolean
  /** Ronda S3 — TODOS los adjuntos del viaje (Documentos + adjuntos por
   *  tarjeta), en una sola consulta precargada en la página. `attachmentsAvailable`
   *  = false si la migración 025/038 no está aplicada. */
  initialAttachments: TripAttachment[]
  attachmentsAvailable: boolean
  /** Perfil del dueño (nombre/email/avatar) para la pestaña de personas. */
  ownerProfile: { name: string | null; email: string | null; avatar_url: string | null } | null
  /** Effective places-per-trip cap; -1 = unlimited (Pro/Agency). */
  placesLimit: number
  /** Mi rol en el viaje (Ronda I), computado en la page server-side desde
   *  trip.owner_id + colaboradores. 'viewer' apaga todas las mutaciones. */
  myRole: 'owner' | CollaboratorRole
  /** Ronda O — quién mira, desde auth.getUser() en la page (server). null sin
   *  sesión. Fuente de "mi presupuesto"/"mi gasto" y default de "Es un gasto
   *  de…" al crear un gasto nuevo. */
  viewerId: string | null
}

const sectionFade = {
  initial:    { opacity: 0, y: 6 },
  animate:    { opacity: 1, y: 0 },
  exit:       { opacity: 0, y: 6 },
  transition: { duration: 0.18 },
}

const persistOrder = (tripId: string, dayId: string, order: Place[]) =>
  reorderPlaces({ tripId, moves: order.map((p, idx) => ({ placeId: p.id, dayId, sortOrder: idx })) })

/**
 * "Optimizar ruta" + su "Deshacer" — única fuente compartida entre la lista
 * del itinerario (ItineraryBoard, con drag&drop) y el sheet del mapa
 * (MobileMapDaySheet), mismo patrón que segmentModes/segmentDurations de
 * arriba. Antes vivía SOLO en ItineraryBoard: el sheet del mapa no tenía
 * botón propio y optimizar desde el itinerario no se reflejaba en el mapa
 * sin cambiar de pestaña.
 *
 * Identidades ESTABLES a propósito — el sheet del mapa comparte árbol con
 * MapPanel/DayRouteLayer, que ya tuvo un bucle infinito por callbacks
 * inestables en dependencias de efectos. optimizeDay/undoOptimize solo
 * dependen de tripId/setItems (ambos estables toda la vida del componente)
 * y leen items/undoByDay vigentes vía refs, nunca por closure — así ninguno
 * cambia de referencia cuando cambian los datos, solo si cambiara el propio
 * trip o la función setState (nunca).
 */
function useDayOptimizer(tripId: string, items: PlaceMap, setItems: React.Dispatch<React.SetStateAction<PlaceMap>>) {
  const [undoByDay, setUndoByDay] = useState<Record<string, Place[]>>({})
  const itemsRef = useRef(items)
  useEffect(() => { itemsRef.current = items }, [items])
  const undoByDayRef = useRef(undoByDay)
  useEffect(() => { undoByDayRef.current = undoByDay }, [undoByDay])

  // Greedy nearest-neighbour desde la primera parada. Los lugares sin
  // coordenadas mantienen su orden relativo al final.
  const optimizeDay = useCallback(async (dayId: string) => {
    const arr = itemsRef.current[dayId] ?? []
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
    // sort_order = índice (lo que persistOrder escribe): el estado local queda
    // coherente con la base, requisito del reorden fraccional de una sola fila.
    setItems(prev => ({ ...prev, [dayId]: next.map((p, i) => ({ ...p, sort_order: i })) }))
    try {
      await persistOrder(tripId, dayId, next)
      setUndoByDay(prev => ({ ...prev, [dayId]: prevOrder }))
      toast.success('Ruta optimizada · pulsa "Deshacer" para revertir')
    } catch {
      setItems(prev => ({ ...prev, [dayId]: prevOrder })) // revert optimistic update
      toast.error('No se pudo optimizar la ruta')
    }
  }, [tripId, setItems])

  const undoOptimize = useCallback(async (dayId: string) => {
    const prevOrder = undoByDayRef.current[dayId]
    if (!prevOrder) return
    setItems(prev => ({ ...prev, [dayId]: prevOrder.map((p, i) => ({ ...p, sort_order: i })) }))
    setUndoByDay(prev => { const n = { ...prev }; delete n[dayId]; return n })
    try { await persistOrder(tripId, dayId, prevOrder); toast('Orden anterior restaurado') }
    catch { toast.error('No se pudo deshacer') }
  }, [tripId, setItems])

  // Un reorder MANUAL (drag&drop en el itinerario) invalida el snapshot de
  // deshacer de los días afectados — expuesto para que ItineraryBoard lo
  // llame desde su propio handleDragEnd sin duplicar el estado de undo aquí.
  const invalidateUndo = useCallback((dayIds: string[]) => {
    setUndoByDay(prev => {
      if (!dayIds.some(id => prev[id])) return prev
      const n = { ...prev }
      for (const id of dayIds) delete n[id]
      return n
    })
  }, [])

  return { optimizeDay, undoOptimize, undoByDay, invalidateUndo }
}

export function TripDetailView({ trip, itinerary: itineraryProp, initialStays, initialWishlist, initialFlights, initialDiary, initialCollaborators, initialBookings, bookingsAvailable: bookingsAvailableInitial, initialAttachments, attachmentsAvailable: attachmentsAvailableInitial, ownerProfile, placesLimit, myRole, viewerId }: Props) {
  // Ronda R (R1b) — señal doble online/offline (ver useOnlineStatus), única
  // fuente para el banner ámbar y la degradación del mapa/rutas/IA/búsqueda.
  const online = useOnlineStatus()
  // Título / inicio / fin del día: la action ya no revalida la página, así que
  // el cambio se refleja aquí (parches sobre los días del servidor). Sin
  // parches, `itinerary` conserva la identidad de la prop.
  const [dayPatches, setDayPatches] = useState<Record<string, DayPatch>>({})
  const itinerary = useMemo(
    () => Object.keys(dayPatches).length === 0
      ? itineraryProp
      : itineraryProp.map(d => dayPatches[d.id] ? { ...d, ...dayPatches[d.id] } : d),
    [itineraryProp, dayPatches],
  )
  const handleDayPatched = useCallback((dayId: string, patch: DayPatch) => {
    setDayPatches(prev => ({ ...prev, [dayId]: { ...prev[dayId], ...patch } }))
  }, [])
  // Ronda I — un colaborador 'viewer' ve todo pero no muta el plan: nada de
  // drag, papeleras, editores, altas ni IA de escritura. SÍ conserva: añadir a
  // la lista de deseos (petición explícita) y votar/comentar (opinión, ya
  // abierto a cualquier colaborador desde 028_place_social.sql). La gestión de
  // colaboradores (invitar/expulsar) exige más: coincide con la política real
  // de trip_collaborators (owner o admin, NO editor) — un editor tampoco la ve.
  const canEdit = myRole !== 'viewer'
  const canManageCollaborators = myRole === 'owner' || myRole === 'admin'
  // Con el viaje EN CURSO la app abre en Modo Hoy (compañero de ruta); el
  // deep-link por hash (efecto de abajo) sigue teniendo prioridad.
  const [activeSection, setActiveSection] = useState<TripSection>(() =>
    trip.status === 'active' ? 'today' : 'itinerary',
  )
  // Itinerario y Mapa quedan MONTADOS de por vida en cuanto se visitan una vez
  // (ver el render de abajo, que los alterna con visibilidad en vez de
  // key={activeSection}) — hace falta saber si YA se visitaron para no
  // montarlos antes de tiempo (Ronda N: antes ambos se desmontaban al salir,
  // perdiendo scroll del itinerario y cámara/día activo del mapa).
  const [visitedItinerary, setVisitedItinerary] = useState(activeSection === 'itinerary')
  const [visitedMap, setVisitedMap]             = useState(activeSection === 'map')
  // Scroll de la VENTANA al salir de Itinerario hacia Mapa — el itinerario
  // scrollea con la página (no tiene su propio contenedor), así que ocultarlo
  // colapsa el documento y el navegador ya recalculó window.scrollY antes de
  // que un efecto normal pudiera leerlo. Se captura SÍNCRONO dentro del
  // updater de setActiveSection (antes de que el render que oculta el
  // itinerario llegue al DOM) y se restaura tras volver a mostrarlo. REF, no
  // estado — no debe disparar un re-render propio.
  const scrollYRef = useRef<number | null>(null)
  // Ronda P (P4) — "de qué parada" está abierta la ficha/previa en el mapa
  // ahora mismo (con su día), para aterrizar el itinerario en su tarjeta al
  // volver — MapPanel lo sube vía onActivePlaceChange (mismo patrón que
  // onPreviewOpenChange). Ref espejo para leerlo desde el updater de
  // setActiveSection sin que handleSectionChange pierda su identidad estable
  // (mismo motivo que scrollYRef arriba).
  const [mapActivePlace, setMapActivePlace] = useState<{ placeId: string; dayId: string } | null>(null)
  const mapActivePlaceRef = useRef(mapActivePlace)
  useEffect(() => { mapActivePlaceRef.current = mapActivePlace }, [mapActivePlace])
  // "Aterrizaje" en la tarjeta — key incremental para que la MISMA parada
  // pedida dos veces seguidas también dispare (mismo patrón que focusRequest).
  const landingKeyRef = useRef(0)
  const [landingRequest, setLandingRequest] = useState<{ placeId: string; key: number } | null>(null)
  const handleSectionChange = useCallback((section: TripSection) => {
    if (section === 'itinerary') setVisitedItinerary(true)
    else if (section === 'map') setVisitedMap(true)
    setActiveSection(prev => {
      if (prev === 'itinerary' && section === 'map') scrollYRef.current = window.scrollY
      if (prev === 'map' && section === 'itinerary' && mapActivePlaceRef.current) {
        const info = mapActivePlaceRef.current
        // El aterrizaje manda sobre la posición de scroll guardada — sin
        // esto, el efecto de abajo restauraría una posición vieja Y el
        // aterrizaje scrollearía a la tarjeta a la vez (carrera visual).
        scrollYRef.current = null
        setActiveDayId(info.dayId)
        setLandingRequest({ placeId: info.placeId, key: ++landingKeyRef.current })
      }
      return section
    })
  }, [])
  useEffect(() => {
    if (activeSection !== 'itinerary' || scrollYRef.current == null) return
    const y = scrollYRef.current
    scrollYRef.current = null // consumido — no restaurar de nuevo en visitas futuras sin pasar por el mapa
    const raf = requestAnimationFrame(() => window.scrollTo(0, y))
    return () => cancelAnimationFrame(raf)
  }, [activeSection])
  const [notesTab, setNotesTab]           = useState<'notes' | 'diary'>('diary')
  // Ronda Q (Q5) — reacciones visibles (👍/👎 de place_votes, migración 028):
  // única fuente en TripDetailView, compartida entre la ficha de escritorio
  // (ItineraryTab → MapPanel) y el mapa/sheet móviles (MobileMapSection),
  // mismo patrón que segmentModes/undoByDay de arriba. Se carga una vez al
  // montar (getTripSocial trae TODOS los votos del viaje en una sola llamada);
  // `available: false` cuando la 028 no está aplicada o no hay sesión — los
  // consumidores simplemente no pintan la fila en ese caso.
  const [social, setSocial] = useState<TripSocial>({ available: false, votes: {}, commentCounts: {} })
  useEffect(() => {
    let alive = true
    getTripSocial(trip.id).then(s => { if (alive) setSocial(s) })
    return () => { alive = false }
  }, [trip.id])
  // Optimista con reversión: el tap cambia la UI al instante; si el server
  // action falla (sin sesión, RLS, migración no aplicada) se deshace. Estable
  // (sin deps de `social`, lee/escribe vía updater) para no invalidar a los
  // consumidores que la reciben como prop.
  const handleVote = useCallback((placeId: string, nextValue: -1 | 0 | 1) => {
    let prevMine: -1 | 0 | 1 = 0
    setSocial(s => {
      const cur = s.votes[placeId] ?? { up: 0, down: 0, mine: 0 as const }
      prevMine = cur.mine
      if (nextValue === cur.mine) return s // sin cambio real
      const next = { up: cur.up, down: cur.down, mine: nextValue }
      if (cur.mine === 1) next.up--
      else if (cur.mine === -1) next.down--
      if (nextValue === 1) next.up++
      else if (nextValue === -1) next.down++
      return { ...s, votes: { ...s.votes, [placeId]: next } }
    })
    setPlaceVote(placeId, trip.id, nextValue).then(ok => {
      if (ok) return
      setSocial(s => {
        const cur = s.votes[placeId] ?? { up: 0, down: 0, mine: 0 as const }
        const next = { up: cur.up, down: cur.down, mine: prevMine }
        if (cur.mine === 1) next.up--
        else if (cur.mine === -1) next.down--
        if (prevMine === 1) next.up++
        else if (prevMine === -1) next.down++
        return { ...s, votes: { ...s.votes, [placeId]: next } }
      })
    })
  }, [trip.id])
  // Día activo compartido entre la lista del itinerario (móvil) y el sheet del
  // mapa (móvil) — al cambiar de pestaña, cada uno abre en el día que se
  // estaba mirando en el otro. Null = sin preferencia, cada uno usa su propio
  // default (primer día). No afecta a desktop (TripSidebar no lo usa).
  const [activeDayId, setActiveDayId]     = useState<string | null>(null)
  // Modo de trayecto por tramo — única fuente compartida entre la lista
  // (ItineraryTab, con el picker) y el mapa móvil (MobileMapSection, de solo
  // lectura). Antes MobileMapSection tenía su propia copia congelada al
  // montar (deriveSegmentModes de itinerary) y nunca veía los cambios hechos
  // en la lista sin recargar. Hidratado UNA vez desde next_mode (persistido);
  // useState (no useMemo) para identidad ESTABLE entre renders sin cambios
  // reales — MobileMapSection la pasa a DayRouteLayer, que ya tuvo un bucle
  // infinito por identidades inestables en sus deps.
  const [segmentModes, setSegmentModes]   = useState<Record<string, TravelMode>>(() => deriveSegmentModes(itinerary))
  // Duración REAL por tramo (Google Directions) — única fuente compartida
  // entre ItineraryTab (mapa de escritorio, isDesktop-gated) y MobileMapSection
  // (mapa móvil, siempre montado en la pestaña Mapa). Antes cada uno tenía su
  // propia copia: en móvil, ItineraryTab nunca recibía rutas reales (su
  // MapPanel no se monta ahí), así que la lista mostraba SIEMPRE el
  // aproximado mientras el sheet del mapa (con su propio MapPanel) sí tenía
  // el real — mismo tramo, dos números distintos en la misma sesión. Ahora
  // cualquiera de los dos MapPanel que esté montado alimenta este único
  // Record, y ambos consumidores (DayColumn, MobileMapDaySheet) lo leen.
  const [segmentDurations, setSegmentDurations] = useState<Record<string, number | null>>({})
  // CRÍTICO: identidad estable + bail-out si nada cambió (igual que antes en
  // MobileMapSection) — una versión inline recreaba el objeto en cada
  // render y volvía a entrar en las deps del efecto de rutas del mapa,
  // causando el bucle infinito ya arreglado en el mapa móvil.
  const handleDurationsComputed = useCallback((d: Record<string, number>) => {
    setSegmentDurations(prev => {
      for (const k in d) {
        if (prev[k] !== d[k]) return { ...prev, ...d }
      }
      return prev // sin cambios → React no re-renderiza
    })
  }, [])
  // F5 — línea/sentido/paradas/tarifa por tramo transit: única fuente aquí
  // (antes `segmentTransit` vivía SOLO en ItineraryTab, así que en móvil —
  // cuyo MapPanel nunca monta ItineraryTab — el conector del itinerario no
  // tenía nada que mostrar; violaba D17). Alimentado por el MISMO callback
  // desde CUALQUIER MapPanel que esté montado (escritorio o móvil), igual
  // que segmentDurations arriba. savedAt = ahora mismo: es un cálculo EN
  // VIVO, no uno leído del store (ver hidratación más abajo).
  const [segmentRoutes, setSegmentRoutes] = useState<Record<string, SegmentRoute>>({})
  const handleRoutesComputed = useCallback((payload: SegmentStepsMap) => {
    const keys = Object.keys(payload)
    if (keys.length === 0) return
    setSegmentRoutes(prev => {
      const now = Date.now()
      const next = { ...prev }
      for (const key of keys) {
        next[key] = { steps: payload[key].steps ?? [], fare: payload[key].fare ?? null, savedAt: now }
      }
      return next
    })
  }, [])
  // "Guardar los que faltan" (TripSegmentsOfflineCard) ya escribió en el store
  // él mismo — esto solo refleja el resultado en la UI en vivo, mismo patrón
  // que handleRoutesComputed/handleDurationsComputed.
  const handleSegmentSaved = useCallback((key: string, result: RouteResult) => {
    if (result.durationMin != null) {
      setSegmentDurations(prev => (prev[key] === result.durationMin ? prev : { ...prev, [key]: result.durationMin }))
    }
    setSegmentRoutes(prev => ({ ...prev, [key]: { steps: result.steps ?? [], fare: result.fare ?? null, savedAt: Date.now() } }))
  }, [])
  // Hidratación desde IndexedDB al montar (Ronda R1b / F5): siembra duraciones
  // reales + pasos/tarifa guardados para que el viaje abra sin red con lo que
  // ya se calculó alguna vez. Lo que YA haya calculado el mapa en vivo en el
  // ínterin manda (`...fromStore, ...prev`) — nunca pisa un dato más fresco.
  useEffect(() => {
    let cancelled = false
    loadTripSegmentRoutes(trip.id).then(records => {
      if (cancelled || records.length === 0) return
      const fromStoreDurations: Record<string, number> = {}
      const fromStoreRoutes: Record<string, SegmentRoute> = {}
      for (const rec of records) {
        const key = `${rec.fromId}-${rec.toId}`
        if (rec.result?.durationMin != null) fromStoreDurations[key] = rec.result.durationMin
        if (rec.result?.steps?.length) fromStoreRoutes[key] = { steps: rec.result.steps, fare: rec.result.fare ?? null, savedAt: rec.savedAt }
      }
      setSegmentDurations(prev => ({ ...fromStoreDurations, ...prev }))
      setSegmentRoutes(prev => ({ ...fromStoreRoutes, ...prev }))
    }).catch(() => { /* best-effort */ })
    return () => { cancelled = true }
  }, [trip.id])
  const handleSegmentModeChange = useCallback((fromId: string, toId: string, mode: TravelMode) => {
    const key = `${fromId}-${toId}`
    setSegmentModes(prev => {
      const prevMode = prev[key]
      if (prevMode === mode) return prev
      updateSegmentMode(fromId, trip.id, mode).catch(() => {
        setSegmentModes(cur => {
          if (prevMode == null) { const { [key]: _omit, ...rest } = cur; return rest }
          return { ...cur, [key]: prevMode }
        })
        toast.error('No se pudo guardar el modo de trayecto')
      })
      return { ...prev, [key]: mode }
    })
    // La duración real cacheada para ese tramo era del modo anterior — se
    // invalida (no se borra) para que el tramo muestre el aproximado del
    // modo nuevo hasta que llegue la ruta real fresca, en vez de arrastrar
    // el real viejo (o caer al salto plano por defecto).
    setSegmentDurations(prev => (key in prev && prev[key] === null) ? prev : { ...prev, [key]: null })
  }, [trip.id])
  const [items, setItems]                 = useState<PlaceMap>(() => buildMap(itinerary))
  // "Optimizar ruta" + "Deshacer" — compartido entre la lista del itinerario
  // y el sheet del mapa (ver useDayOptimizer arriba).
  const { optimizeDay, undoOptimize, undoByDay, invalidateUndo } = useDayOptimizer(trip.id, items, setItems)
  // Fuente única para hospedaje y transporte (Ronda H) — antes StaysSection/
  // FlightsSection tenían su PROPIO useState(initialStays/initialFlights), así
  // que editar el coste desde la tarjeta no se veía en Presupuesto sin
  // recargar (BudgetTab leía la prop initialStays original, congelada desde
  // el primer render). Mismo patrón que `items`: el padre es dueño del
  // estado, las secciones lo reciben junto con su setter.
  const [stays, setStays]                 = useState<Accommodation[]>(initialStays)
  const [flights, setFlights]             = useState<Flight[]>(initialFlights)
  // Ronda S3 — Reservas: mismo patrón que stays/flights (fuente única aquí,
  // el setter baja tal cual a BookingsSection/BudgetTab — D17/D18, nada de
  // estado espejo en las tarjetas).
  const [bookings, setBookings]           = useState<TripBooking[]>(initialBookings)
  const [bookingsAvailable, setBookingsAvailable] = useState(bookingsAvailableInitial)
  // Ronda S3 — TODOS los adjuntos del viaje (Documentos + por-tarjeta), una
  // sola fuente aquí. AttachmentList ya no fetchea por su cuenta (N+1 antes):
  // recibe su porción ya filtrada + los dos callbacks de abajo para mutar
  // esta lista compartida (alta/borrado optimista con revert, y el parche de
  // url/url_expires_at al refirmar bajo demanda).
  const [attachments, setAttachments]     = useState<TripAttachment[]>(initialAttachments)
  const [attachmentsAvailable, setAttachmentsAvailable] = useState(attachmentsAvailableInitial)
  const handleAttachmentUpserted = useCallback((att: TripAttachment) => {
    setAttachments(prev => {
      const idx = prev.findIndex(a => a.id === att.id)
      if (idx === -1) return [...prev, att]
      const next = [...prev]; next[idx] = att; return next
    })
  }, [])
  const handleAttachmentDeleted = useCallback((id: string) => {
    setAttachments(prev => prev.filter(a => a.id !== id))
  }, [])
  // Refresco silencioso (stale-while-revalidate) al abrir Documentos: pinta
  // lo precargado al instante y, si hay red, relanza listAllTripAttachments
  // SIN estado de carga — al llegar, sustituye TODA la lista compartida.
  const handleAttachmentsRefreshed = useCallback((res: { available: boolean; attachments: TripAttachment[] }) => {
    if (!res.available) return // fallo de red puntual — se queda con lo que había
    setAttachmentsAvailable(true)
    setAttachments(res.attachments)
  }, [])
  // Ronda R (R1b) — "refresco silencioso en cada apertura online": guarda una
  // foto del viaje TAL COMO SE VE AHORA (items live, no la prop congelada del
  // primer render — mismo motivo que daysForMap más abajo) cada vez que algo
  // relevante cambia mientras hay red. Best-effort (saveTripSnapshot nunca
  // lanza) — un fallo de IndexedDB no debe afectar al camino online normal.
  useEffect(() => {
    if (!online) return
    const liveDays: DayWithPlaces[] = itinerary.map(d => ({ ...d, places: items[d.id] ?? [] }))
    saveTripSnapshot({
      tripId: trip.id,
      trip, itinerary: liveDays, stays, flights,
      // Ronda S3 — bookings/documents entran en la MISMA snapshot unificada
      // (antes `documents` lo escribía DocumentsSection aparte, con su propio
      // fetch; bookings no se guardaba en absoluto). Una sola vía de escritura.
      bookings, documents: attachments,
      collaborators: initialCollaborators,
      ownerProfile, viewerId, myRole, placesLimit,
    })
  }, [online, trip, itinerary, items, stays, flights, bookings, attachments, initialCollaborators, ownerProfile, viewerId, myRole, placesLimit])
  // Ronda R (R1b) — al detectar offline, sustituye lo que se esté mostrando
  // (props frescas SI hubo suerte, o HTML congelado servido por el service
  // worker desde una visita anterior a ESTA URL exacta) por la snapshot más
  // reciente de IndexedDB — puede ser más nueva que el HTML cacheado, porque
  // la snapshot se actualiza en CUALQUIER visita online al viaje, no solo al
  // navegar de cero a esta página. Solo toca items/stays/flights (ya son
  // estado local mutable, ver arriba) — trip/itinerary en sí no se
  // sustituyen: reescribir su flujo de props habría significado tocar medio
  // archivo para un dato (título, fechas) que casi nunca cambia. Sin
  // snapshot para este viaje, no hace nada — lo que ya esté en pantalla
  // (SW-cache o el vacío) se queda tal cual.
  useEffect(() => {
    if (online) return
    let cancelled = false
    getTripSnapshot(trip.id).then(snap => {
      if (cancelled || !snap) return
      setItems(buildMap(snap.itinerary))
      setStays(snap.stays)
      setFlights(snap.flights)
      // Ronda S3 — undefined = snapshot de antes de esta ronda (o Documentos/
      // la ficha nunca se abrieron con red en este dispositivo): se deja lo
      // que ya hubiera en pantalla en vez de vaciarlo.
      if (snap.bookings !== undefined) setBookings(snap.bookings)
      if (snap.documents !== undefined) { setAttachments(snap.documents); setAttachmentsAvailable(true) }
    })
    return () => { cancelled = true }
  }, [online, trip.id])
  // Tú + colaboradores aceptados — mismo criterio que getTripLedger (023) para
  // "quién cuenta como persona del viaje". Prefill del reparto de gasto en
  // hospedaje/transporte/reservas (Ronda G): "Sois N en este viaje".
  const tripPeopleCount = 1 + initialCollaborators.filter(c => c.status === 'accepted').length
  // Ronda O — dueño + colaboradores aceptados como BudgetMember (id/nombre/
  // avatar) para el picker "Es un gasto de…" y el desglose "Por persona" de
  // BudgetTab. Mismo criterio de "quién cuenta" que tripPeopleCount arriba.
  // useMemo: identidad estable mientras ownerProfile/initialCollaborators no
  // cambien — porPersona/PaidBySelector lo reciben como prop en cascada.
  const members = useMemo<BudgetMember[]>(() => [
    { id: trip.owner_id, name: ownerProfile?.name || ownerProfile?.email || 'Propietario', avatarUrl: ownerProfile?.avatar_url ?? null },
    ...initialCollaborators
      .filter((c): c is typeof c & { user_id: string } => c.status === 'accepted' && !!c.user_id)
      .map(c => ({ id: c.user_id, name: c.display_name || c.email || 'Colaborador', avatarUrl: c.avatar_url })),
  ], [trip.owner_id, ownerProfile, initialCollaborators])
  const [tripCurrency, setTripCurrency]   = useState(trip.currency ?? 'EUR')
  const [sessionWishlist, setSessionWishlist] = useState<Place[]>([])
  const focusKeyRef                       = useRef(0)
  const [focusRequest, setFocusRequest]   = useState<{ place: Place; key: number } | null>(null)
  // "Ver ruta" del conector del sheet móvil (Ronda N, V2a) — misma forma que
  // focusRequest (key incremental para que la MISMA parada pedida dos veces
  // seguidas también dispare el efecto en MapPanel).
  const directionsKeyRef                  = useRef(0)
  const [directionsRequest, setDirectionsRequest] = useState<{ placeId: string; key: number } | null>(null)
  const handleOpenDirections = useCallback((placeId: string) => {
    setDirectionsRequest({ placeId, key: ++directionsKeyRef.current })
  }, [])

  // Deep-link to a section via hash, e.g. /trips/{id}#people (used by the
  // onboarding "Invita a alguien" shortcut).
  useEffect(() => {
    if (typeof window === 'undefined') return
    const h = window.location.hash.replace('#', '')
    if (h && TRIP_SECTIONS.some(s => s.id === h)) handleSectionChange(h as TripSection)
  }, [handleSectionChange])

  // Self-heal: places saved while geocoding was down have no coords (no pins,
  // no routes, no weather). Retry once per trip every 2h — short enough that
  // re-enabling the API repairs old trips on the next open, long enough not to
  // burn quota hammering a still-broken config.
  useEffect(() => {
    const missing = itinerary.some(d => d.places.some(p => p.lat == null))
    if (!missing) return
    const guardKey = `tabi:coordfix:${trip.id}`
    try {
      const last = Number(window.localStorage.getItem(guardKey) ?? 0)
      if (Date.now() - last < 2 * 60 * 60 * 1000) return
      window.localStorage.setItem(guardKey, String(Date.now()))
    } catch { /* storage unavailable — still attempt the fix */ }

    import('@/app/actions/places').then(({ backfillPlaceCoords }) =>
      backfillPlaceCoords(trip.id)
    ).then(({ fixed }) => {
      if (!fixed.length) return
      setItems(prev => {
        const next: PlaceMap = {}
        for (const [dayId, arr] of Object.entries(prev)) {
          next[dayId] = arr.map(p => {
            const f = fixed.find(x => x.id === p.id)
            return f ? { ...p, lat: f.lat, lng: f.lng, address: f.address ?? p.address, google_place_id: f.google_place_id ?? p.google_place_id } : p
          })
        }
        return next
      })
    }).catch(() => { /* best-effort */ })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip.id])

  // Self-heal: lugares con google_place_id pero sin foto (sugerencia guardada
  // antes de que existiera este backfill, o el place_id vino sin foto en su
  // momento). Mismo guard de 2h que el backfill de coords, clave separada.
  useEffect(() => {
    const missing = itinerary.some(d => d.places.some(p => p.google_place_id && !p.photo_url))
    if (!missing) return
    const guardKey = `tabi:photofix:${trip.id}`
    try {
      const last = Number(window.localStorage.getItem(guardKey) ?? 0)
      if (Date.now() - last < 2 * 60 * 60 * 1000) return
      window.localStorage.setItem(guardKey, String(Date.now()))
    } catch { /* storage unavailable — still attempt the fix */ }

    import('@/app/actions/places').then(({ backfillPlacePhotos }) =>
      backfillPlacePhotos(trip.id)
    ).then(({ fixed }) => {
      if (!fixed.length) return
      setItems(prev => {
        const next: PlaceMap = {}
        for (const [dayId, arr] of Object.entries(prev)) {
          next[dayId] = arr.map(p => {
            const f = fixed.find(x => x.id === p.id)
            return f ? { ...p, photo_url: f.photo_url } : p
          })
        }
        return next
      })
    }).catch(() => { /* best-effort */ })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip.id])

  // Self-heal: paradas sin duration_min todavía (default de categoría hasta
  // ahora invisible en la cadena de horas). Mismo guard de 2h — primero mira
  // la caché compartida place_dwell (gratis), solo gasta IA en lo que falte.
  // El botón manual de "Ajustar duraciones con IA" (W4) sigue existiendo,
  // ahora casi siempre no-op porque esto ya corrió al abrir el viaje.
  useEffect(() => {
    const missing = itinerary.some(d => d.places.some(p => p.duration_min == null))
    if (!missing) return
    const guardKey = `tabi:dwellfix:${trip.id}`
    try {
      const last = Number(window.localStorage.getItem(guardKey) ?? 0)
      if (Date.now() - last < 2 * 60 * 60 * 1000) return
      window.localStorage.setItem(guardKey, String(Date.now()))
    } catch { /* storage unavailable — still attempt the fix */ }

    import('@/app/actions/places').then(({ estimateDurationsAI }) =>
      estimateDurationsAI(trip.id)
    ).then(({ updated }) => {
      if (!updated.length) return
      setItems(prev => {
        const next: PlaceMap = {}
        for (const [dayId, arr] of Object.entries(prev)) {
          next[dayId] = arr.map(p => {
            const u = updated.find(x => x.id === p.id)
            return u ? { ...p, duration_min: u.duration_min, duration_source: 'ai' } : p
          })
        }
        return next
      })
    }).catch(() => { /* best-effort */ })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip.id])

  const handlePlaceFocus = useCallback((place: Place) => {
    if (!place.lat || !place.lng) return
    setFocusRequest({ place, key: ++focusKeyRef.current })
    // On mobile, switch to Map tab so the user actually sees the pan
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches) {
      handleSectionChange('map')
    }
  }, [handleSectionChange])

  const { isLive } = useRealtimeItinerary(trip.id, setItems)

  const effectiveWishlist = useMemo(
    () => [...initialWishlist, ...sessionWishlist],
    [initialWishlist, sessionWishlist],
  )

  const handleWishlistAdd = useCallback((place: Place) => {
    setSessionWishlist(prev => [...prev, place])
  }, [])

  const handleExpenseChange = useCallback((placeId: string, cost: number | null, isShared: boolean, splitCount: number, paidBy: string | null, splitMode: SplitMode, original: AmountOriginal | null) => {
    setItems(prev => {
      for (const dayId of Object.keys(prev)) {
        const idx = prev[dayId].findIndex(p => p.id === placeId)
        if (idx !== -1) {
          const dayPlaces = [...prev[dayId]]
          dayPlaces[idx]  = { ...dayPlaces[idx], cost, is_shared: isShared, split_count: splitCount, paid_by: paidBy, split_mode: splitMode, amount_original: original?.amount ?? null, currency_original: original?.currency ?? null }
          return { ...prev, [dayId]: dayPlaces }
        }
      }
      return prev
    })
  }, [])

  // Ediciones hechas DESDE LA FICHA del mapa (estancia, ⭐) — mismo patrón que
  // handleExpenseChange: patchea items SÍNCRONO para que el cronograma
  // recalcule al instante y ningún re-render lo pise (mismo bug de fondo que
  // el DurationEditor de la tarjeta, cerrado aquí para la ficha). Genérico
  // (Partial<Place>) porque MapPanel ya hace su propio optimista+revert con
  // el valor previo — solo hace falta reflejarlo en items.
  const handlePlacePatched = useCallback((placeId: string, patch: Partial<Place>) => {
    setItems(prev => {
      for (const dayId of Object.keys(prev)) {
        const idx = prev[dayId].findIndex(p => p.id === placeId)
        if (idx !== -1) {
          const dayPlaces = [...prev[dayId]]
          dayPlaces[idx]  = { ...dayPlaces[idx], ...patch }
          return { ...prev, [dayId]: dayPlaces }
        }
      }
      return prev
    })
  }, [])

  const handleAssignedToDay = useCallback((place: Place, dayId: string) => {
    setItems(prev => {
      const dayPlaces = prev[dayId] ?? []
      const maxOrder  = dayPlaces.length > 0 ? Math.max(...dayPlaces.map(p => p.sort_order)) : 0
      return { ...prev, [dayId]: [...dayPlaces, { ...place, trip_day_id: dayId, sort_order: maxOrder + 1 }] }
    })
  }, [])

  const handleMobilePlaceAdded = useCallback((dayId: string, place: Place) => {
    setItems(prev => ({
      ...prev,
      [dayId]: [...(prev[dayId] ?? []), place].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)),
    }))
  }, [])

  // Cerrado (ese día / permanente) para el mapa móvil (el itinerario lo calcula aparte).
  // closingByPlaceId (Ronda R, R2) — misma caché compartida (place_hours),
  // hilo hasta TodaySection (mobile y desktop) para "{Lugar} cierra a las {hora}".
  const { closedPlaceIds: mobileClosedIds, permanentlyClosedIds: mobilePermClosedIds, closingByPlaceId: mobileClosingByPlaceId } = useClosedPlaces(trip.id, itinerary, items)

  return (
    <CurrencyContext.Provider value={tripCurrency}>
    <TripMapsProvider>
      {/* Desktop sidebar */}
      <TripSidebar trip={trip} activeSection={activeSection} onSectionChange={handleSectionChange} itinerary={itinerary} />

      {/* Content — offset by sidebar on desktop */}
      <div className="md:pl-[240px] min-h-screen bg-surface-muted">
        <TripDetailHeader trip={trip} canEdit={canEdit} />
        {!online && <OfflineBanner />}

        {/* Mobile full-screen map — bypasses the padded content wrapper. Se
            monta UNA VEZ (al visitar la pestaña por primera vez) y queda viva
            en el árbol de ahí en adelante — se alterna solo su visibilidad
            (hidden), nunca se desmonta al salir a otra pestaña. Antes vivía
            tras `activeSection === 'map' &&`: volver de Itinerario desmontaba
            y remontaba el mapa entero, perdiendo cámara/zoom y el día activo
            del sheet en cada ida y vuelta (Ronda N). */}
        {visitedMap && (
          <div className={cn(activeSection !== 'map' && 'hidden')}>
            <MobileMapSection
              trip={trip}
              itinerary={itinerary}
              items={items}
              wishlistPlaces={effectiveWishlist}
              onWishlistAdd={handleWishlistAdd}
              onPlaceAdded={handleMobilePlaceAdded}
              onPlacePatched={handlePlacePatched}
              focusRequest={focusRequest}
              onPlaceFocus={handlePlaceFocus}
              flights={flights}
              closedPlaceIds={mobileClosedIds}
              permanentlyClosedIds={mobilePermClosedIds}
              activeDayId={activeDayId}
              onActiveDayChange={setActiveDayId}
              segmentModes={segmentModes}
              segmentDurations={segmentDurations}
              onDurationsComputed={handleDurationsComputed}
              segmentRoutes={segmentRoutes}
              onRoutesComputed={handleRoutesComputed}
              onOptimizeDay={optimizeDay}
              onUndoOptimize={undoOptimize}
              undoByDay={undoByDay}
              canEdit={canEdit}
              directionsRequest={directionsRequest}
              onOpenDirections={handleOpenDirections}
              stays={stays}
              initialWishlist={initialWishlist}
              onAssignedToDay={handleAssignedToDay}
              onCurrencyChange={setTripCurrency}
              ownerId={trip.owner_id}
              members={members}
              viewerId={viewerId}
              bookings={bookings}
              onActivePlaceChange={setMapActivePlace}
              social={social}
              onVote={handleVote}
              online={online}
              closingByPlaceId={mobileClosingByPlaceId}
            />
          </div>
        )}

        {/* Itinerario — mismo motivo que el mapa: montado UNA VEZ y mantenido
            vivo (visibility toggle, sin key={activeSection}) para que el
            scroll de la lista y el estado local de tarjetas/editores
            sobrevivan un viaje de ida y vuelta a la pestaña Mapa. */}
        {visitedItinerary && (
          <div className={cn('px-4 py-6 md:px-6 md:py-8 pb-24 md:pb-8', activeSection !== 'itinerary' && 'hidden')}>
            <ItineraryTab
              trip={trip}
              itinerary={itinerary}
              items={items}
              setItems={setItems}
              onExpenseChange={handleExpenseChange}
              ownerId={trip.owner_id}
              members={members}
              viewerId={viewerId}
              onPlacePatched={handlePlacePatched}
              onDayPatched={handleDayPatched}
              accommodations={stays}
              wishlistPlaces={effectiveWishlist}
              onWishlistAdd={handleWishlistAdd}
              isLive={isLive}
              focusRequest={focusRequest}
              onPlaceFocus={handlePlaceFocus}
              flights={flights}
              attachments={attachments}
              placesLimit={placesLimit}
              onNavigate={handleSectionChange}
              activeDayId={activeDayId}
              onActiveDayChange={setActiveDayId}
              segmentModes={segmentModes}
              onSegmentModeChange={handleSegmentModeChange}
              segmentDurations={segmentDurations}
              onDurationsComputed={handleDurationsComputed}
              segmentRoutes={segmentRoutes}
              onRoutesComputed={handleRoutesComputed}
              onOptimizeDay={optimizeDay}
              onUndoOptimize={undoOptimize}
              undoByDay={undoByDay}
              onManualReorder={invalidateUndo}
              canEdit={canEdit}
              landingRequest={landingRequest}
              social={social}
              onVote={handleVote}
              online={online}
            />
          </div>
        )}

        <AnimatePresence mode="wait">
          {activeSection !== 'itinerary' && activeSection !== 'map' && (
          <motion.div
            key={activeSection}
            {...sectionFade}
            className="px-4 py-6 md:px-6 md:py-8 pb-24 md:pb-8"
          >
            {activeSection === 'before' && (
              <BeforeYouGoSection trip={trip} canEdit={canEdit} />
            )}
            {activeSection === 'notes' && (
              <div>
                {/* Sub-tab picker */}
                <div className="flex gap-1 mb-5 bg-surface-subtle rounded-xl p-1">
                  {([['diary', 'Diario'], ['notes', 'Notas del viaje']] as const).map(([tab, label]) => (
                    <button
                      key={tab}
                      onClick={() => setNotesTab(tab)}
                      className={cn(
                        'flex-1 py-1.5 rounded-lg text-xs font-semibold transition-colors',
                        notesTab === tab ? 'bg-surface shadow-sm text-ink' : 'text-ink-faint hover:text-ink-muted',
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {notesTab === 'diary' && (
                  <DiarySection
                    tripId={trip.id}
                    tripTitle={trip.title}
                    destination={trip.destinations.map(d => d.city).filter(Boolean).join(', ') || trip.title}
                    initialEntries={initialDiary}
                    itinerary={itinerary}
                    canEdit={canEdit}
                  />
                )}
                {notesTab === 'notes' && (
                  <NotesSection tripId={trip.id} initialNotes={trip.notes} canEdit={canEdit} />
                )}
              </div>
            )}
            {activeSection === 'today' && (
              <TodaySection
                trip={trip}
                itinerary={itinerary}
                items={items}
                accommodations={stays}
                flights={flights}
                segmentModes={segmentModes}
                segmentDurations={segmentDurations}
                segmentRoutes={segmentRoutes}
                online={online}
                onPlaceFocus={handlePlaceFocus}
                closingByPlaceId={mobileClosingByPlaceId}
              />
            )}
            {activeSection === 'stays' && (
              <StaysSection
                tripId={trip.id} stays={stays} setStays={setStays} tripPeopleCount={tripPeopleCount} canEdit={canEdit}
                ownerId={trip.owner_id} members={members} viewerId={viewerId}
                attachments={attachments} attachmentsAvailable={attachmentsAvailable}
                onAttachmentUploaded={handleAttachmentUpserted} onAttachmentDeleted={handleAttachmentDeleted}
              />
            )}
            {activeSection === 'flights' && (
              <div>
                <FlightsSection
                  tripId={trip.id}
                  flights={flights}
                  setFlights={setFlights}
                  tripPeopleCount={tripPeopleCount}
                  canEdit={canEdit}
                  ownerId={trip.owner_id}
                  members={members}
                  viewerId={viewerId}
                  itinerary={itinerary}
                  items={items}
                  segmentModes={segmentModes}
                  segmentDurations={segmentDurations}
                  segmentRoutes={segmentRoutes}
                  online={online}
                  onSegmentSaved={handleSegmentSaved}
                  attachments={attachments}
                  attachmentsAvailable={attachmentsAvailable}
                  onAttachmentUploaded={handleAttachmentUpserted}
                  onAttachmentDeleted={handleAttachmentDeleted}
                />
                <BookingsSection
                  tripId={trip.id} mode="car" tripPeopleCount={tripPeopleCount} canEdit={canEdit}
                  ownerId={trip.owner_id} members={members} viewerId={viewerId}
                  bookings={bookings} setBookings={setBookings} bookingsAvailable={bookingsAvailable}
                  online={online}
                  attachments={attachments} attachmentsAvailable={attachmentsAvailable}
                  onAttachmentUploaded={handleAttachmentUpserted} onAttachmentDeleted={handleAttachmentDeleted}
                />
              </div>
            )}
            {activeSection === 'bookings' && (
              <BookingsSection
                tripId={trip.id} mode="general" tripPeopleCount={tripPeopleCount} canEdit={canEdit}
                ownerId={trip.owner_id} members={members} viewerId={viewerId}
                bookings={bookings} setBookings={setBookings} bookingsAvailable={bookingsAvailable}
                online={online}
                attachments={attachments} attachmentsAvailable={attachmentsAvailable}
                onAttachmentUploaded={handleAttachmentUpserted} onAttachmentDeleted={handleAttachmentDeleted}
              />
            )}
            {activeSection === 'documents' && (
              <DocumentsSection
                tripId={trip.id} itinerary={itinerary} canEdit={canEdit}
                attachments={attachments} attachmentsAvailable={attachmentsAvailable} online={online}
                onAttachmentUploaded={handleAttachmentUpserted} onAttachmentDeleted={handleAttachmentDeleted}
                onAttachmentsRefreshed={handleAttachmentsRefreshed}
              />
            )}
            {activeSection === 'wishlist' && (
              <WishlistSection
                tripId={trip.id}
                initialWishlist={initialWishlist}
                itinerary={itinerary}
                onAssignedToDay={handleAssignedToDay}
                canEdit={canEdit}
                ownerId={trip.owner_id}
                members={members}
                viewerId={viewerId}
              />
            )}
            {activeSection === 'budget' && (
              <BudgetTab
                trip={trip}
                itinerary={itinerary}
                items={items}
                stays={stays}
                flights={flights}
                bookings={bookings}
                onCurrencyChange={setTripCurrency}
                canEdit={canEdit}
                ownerId={trip.owner_id}
                members={members}
                viewerId={viewerId}
              />
            )}
            {activeSection === 'people' && (
              <CollaboratorsSection
                trip={trip}
                initialCollaborators={initialCollaborators}
                owner={ownerProfile}
                canManage={canManageCollaborators}
              />
            )}
          </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Mobile bottom nav */}
      <TripBottomNav activeSection={activeSection} onSectionChange={handleSectionChange} showToday={trip.status === 'active'} />
    </TripMapsProvider>
    </CurrencyContext.Provider>
  )
}

// ─── Mobile day selector (Wanderlog-style horizontal day chips) ────────────────

interface DaySelectorProps {
  days: DayWithPlaces[]
  items: PlaceMap
  /** Día a abrir al montar (p. ej. el último visto en el sheet del mapa). Solo
   *  se lee al montar — este componente se remonta entero al cambiar de
   *  pestaña, así que no hace falta sincronizar en caliente. */
  initialActiveId?: string | null
  /** Se llama cuando el usuario cambia de día aquí (scroll o clic en un chip),
   *  para que el sheet del mapa pueda abrir en el mismo día al volver al mapa. */
  onActiveChange?: (id: string) => void
}

function DaySelector({ days, items, initialActiveId, onActiveChange }: DaySelectorProps) {
  const [activeId, setActiveId] = useState<string | null>(() => initialActiveId ?? days[0]?.id ?? null)
  const chipsRef = useRef<Record<string, HTMLButtonElement | null>>({})
  // Justo tras un salto programático (ver abajo), el observer puede tardar
  // más de un ciclo en asentarse — el día anterior sigue rozando su margen
  // con el borde inferior en un segundo reporte tardío. Se ignoran los
  // reportes de una ventana corta tras el salto en vez de solo el primero.
  const jumpedAtRef = useRef(0)

  // Al montar (p. ej. al volver de la pestaña de mapa), si el día activo no es
  // el primero de forma natural, salta ahí — con behavior:'instant' explícito,
  // porque `html { scroll-behavior: smooth }` (globals.css) hace que
  // scrollIntoView() sin behavior explícito anime igualmente, y el observer de
  // abajo pillaría el scroll a medias, sobrescribiendo el día activo con lo
  // que va pasando por arriba antes de llegar al destino.
  useEffect(() => {
    if (initialActiveId && initialActiveId !== days[0]?.id) {
      jumpedAtRef.current = Date.now()
      document.getElementById(`day-${initialActiveId}`)?.scrollIntoView({ block: 'start', behavior: 'instant' })
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Scroll-spy: highlight the day whose card sits near the top of the viewport.
  useEffect(() => {
    const observer = new IntersectionObserver(
      entries => {
        if (Date.now() - jumpedAtRef.current < 300) return
        const top = entries
          .filter(e => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
        if (top) {
          const id = top.target.id.replace('day-', '')
          setActiveId(id)
          onActiveChange?.(id)
        }
      },
      { rootMargin: '-80px 0px -70% 0px' },
    )
    days.forEach(d => {
      const el = document.getElementById(`day-${d.id}`)
      if (el) observer.observe(el)
    })
    return () => observer.disconnect()
  }, [days, onActiveChange])

  // Keep the active chip centred in the horizontal strip.
  useEffect(() => {
    if (activeId) chipsRef.current[activeId]?.scrollIntoView({ inline: 'center', block: 'nearest' })
  }, [activeId])

  const go = (id: string) => {
    // Mismo motivo que el salto al montar: durante el scroll (aquí animado a
    // propósito, es un clic explícito) el observer puede reportar el chip
    // anterior de forma ambigua a medio camino y pisar esta elección.
    jumpedAtRef.current = Date.now()
    setActiveId(id)
    onActiveChange?.(id)
    document.getElementById(`day-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div
      className="md:hidden sticky z-[19] -mx-4 px-4 py-2 mb-3 bg-surface-muted/95 backdrop-blur-sm border-b border-ink/[0.06]"
      style={{ top: 'calc(var(--tabi-safe-top) + 48px)' }}
    >
      <div className="flex gap-1.5 overflow-x-auto scrollbar-none">
        {days.map((d, i) => {
          const dt      = d.date ? new Date(d.date + 'T00:00:00') : null
          const weekday = dt ? dt.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '') : 'Día'
          const dayNum  = dt ? dt.getDate() : d.day_number
          const active  = d.id === activeId
          const color   = DAY_COLORS[i % DAY_COLORS.length]
          const count   = (items[d.id] ?? []).length
          return (
            <button
              key={d.id}
              ref={el => { chipsRef.current[d.id] = el }}
              onClick={() => go(d.id)}
              className={cn(
                'tap flex-shrink-0 flex flex-col items-center justify-center min-w-[46px] px-2.5 py-1.5 rounded-xl border transition-colors',
                active ? 'bg-brand-50 border-brand-400/40' : 'bg-surface border-ink/[0.06] hover:border-ink/[0.12]',
              )}
            >
              <span className={cn('text-[9.5px] font-semibold uppercase tracking-wide leading-none', active ? 'text-brand-500' : 'text-ink-faint')}>
                {weekday}
              </span>
              <span className={cn('text-[15px] font-bold tabular-nums leading-tight mt-0.5', active ? 'text-brand-500' : 'text-ink')}>
                {dayNum}
              </span>
              <span className="mt-1 w-1.5 h-1.5 rounded-full" style={{ background: count > 0 ? color : 'transparent' }} />
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ─── Itinerary section ────────────────────────────────────────────────────────

interface ItineraryTabProps {
  trip: TripWithStatus
  itinerary: DayWithPlaces[]
  items: PlaceMap
  setItems: React.Dispatch<React.SetStateAction<PlaceMap>>
  onExpenseChange: (placeId: string, cost: number | null, isShared: boolean, splitCount: number, paidBy: string | null, splitMode: SplitMode, original: AmountOriginal | null) => void
  /** Ronda O — dueño del viaje (fallback de paid_by), miembros seleccionables
   *  en "Es un gasto de…" (ExpenseSheet) y quién mira. */
  ownerId: string
  members: BudgetMember[]
  viewerId: string | null
  /** Edición de estancia/⭐ hecha desde la FICHA del mapa (escritorio, MapPanel al lado del itinerario) — patchea items. */
  onPlacePatched: (placeId: string, patch: Partial<Place>) => void
  /** Título / horario del día editado desde la cabecera del día — parchea los días en TripDetailView. */
  onDayPatched: (dayId: string, patch: DayPatch) => void
  accommodations: Accommodation[]
  wishlistPlaces: Place[]
  onWishlistAdd: (place: Place) => void
  isLive: boolean
  focusRequest: { place: Place; key: number } | null
  onPlaceFocus: (place: Place) => void
  flights: Flight[]
  /** Ronda S3 — lista compartida de adjuntos, hilo hasta ItineraryBoard →
   *  DayColumn para el chip de documentos por día (deriva el recuento en vez
   *  de pedirlo aparte, ver useDocumentDayCount removido). */
  attachments: TripAttachment[]
  placesLimit: number
  onNavigate: (section: TripSection) => void
  /** Día a abrir al montar el selector de días móvil (p. ej. el último visto
   *  en el sheet del mapa) — hilo compartido con MobileMapSection. */
  activeDayId?: string | null
  onActiveDayChange?: (id: string) => void
  /** Modo de trayecto por tramo — única fuente en TripDetailView, compartida
   *  con MobileMapSection, para que el mapa móvil vea los cambios de modo
   *  hechos aquí sin recargar la página. */
  segmentModes: Record<string, TravelMode>
  onSegmentModeChange: (fromId: string, toId: string, mode: TravelMode) => void
  /** Duración real por tramo (Google Directions) — única fuente en
   *  TripDetailView, compartida con MobileMapSection (antes cada uno tenía
   *  su propia copia y el mismo tramo mostraba números distintos según la
   *  pantalla). */
  segmentDurations: Record<string, number | null>
  onDurationsComputed: (durations: Record<string, number>) => void
  /** F5 — línea/sentido/paradas/tarifa por tramo transit (reemplaza al antiguo
   *  `segmentTransit`, que vivía solo aquí) — única fuente en TripDetailView,
   *  compartida con MobileMapSection. */
  segmentRoutes: Record<string, SegmentRoute>
  onRoutesComputed: (steps: SegmentStepsMap) => void
  /** "Optimizar ruta" / "Deshacer" — única fuente en TripDetailView (useDayOptimizer), compartida con MobileMapSection. */
  onOptimizeDay: (dayId: string) => void
  onUndoOptimize: (dayId: string) => void
  undoByDay: Record<string, Place[]>
  /** Invalida el snapshot de "Deshacer" de los días afectados tras un reorder MANUAL (drag&drop). */
  onManualReorder: (dayIds: string[]) => void
  /** Ronda I — false para un colaborador 'viewer': apaga drag, papeleras y editores en toda la lista. */
  canEdit: boolean
  /** Ronda P (P4) — aterrizaje al volver de la pestaña Mapa con una parada en
   *  previa/seleccionada: qué lugar resaltar + scrollIntoView (clave
   *  incremental para que el efecto reaccione aunque sea el mismo lugar que
   *  la vez anterior). null cuando no aplica (comportamiento normal). */
  landingRequest?: { placeId: string; key: number } | null
  /** Ronda Q (Q5) — reacciones visibles (place_votes) — única fuente en
   *  TripDetailView, compartida con MobileMapSection. */
  social: TripSocial
  onVote: (placeId: string, value: -1 | 0 | 1) => void
  /** Ronda R (R1b) — señal doble online/offline (useOnlineStatus), única
   *  fuente en TripDetailView. Apaga el mapa (necesita red de verdad) con un
   *  estado gris en vez de dejarlo intentar cargar Google Maps sin red. */
  online: boolean
}

// Conflictos de horario: paradas que suelen cerrar el día planificado (ámbar) o
// están cerradas permanentemente (rojo). Horarios vía caché compartida
// (place_hours) — solo se consulta Google la primera vez. Hook compartido por el
// itinerario y el mapa (móvil + desktop), así el mismo cálculo alimenta ambos.
function useClosedPlaces(tripId: string, itinerary: DayWithPlaces[], items: PlaceMap) {
  const [closedPlaceIds, setClosedPlaceIds] = useState<Set<string>>(new Set())
  const [permanentlyClosedIds, setPermanentlyClosedIds] = useState<Set<string>>(new Set())
  // Hora de cierre (min desde medianoche) por id de parada, para el aviso de
  // "llegas cuando ya cerró" comparando con la hora estimada de llegada.
  const [closingByPlaceId, setClosingByPlaceId] = useState<Record<string, number>>({})
  useEffect(() => {
    const today = new Date(); today.setHours(0, 0, 0, 0)
    const targets: Array<{ id: string; gpid: string; weekday: number }> = []
    for (const day of itinerary) {
      if (!day.date) continue
      const d = new Date(day.date + 'T00:00:00')
      if (d < today) continue
      for (const p of items[day.id] ?? []) {
        if (p.google_place_id) targets.push({ id: p.id, gpid: p.google_place_id, weekday: d.getDay() })
      }
    }
    if (targets.length === 0) return
    let alive = true
    Promise.all([
      import('@/app/actions/placeHours'),
      import('@/lib/trips/conflicts'),
    ]).then(([{ getOpeningHours }, { isClosedOnWeekday, isPermanentlyClosed, closingMinuteOnWeekday }]) =>
      getOpeningHours(Array.from(new Set(targets.map(t => t.gpid)))).then(hours => {
        if (!alive) return
        const closed = new Set<string>()
        const perm   = new Set<string>()
        const closing: Record<string, number> = {}
        for (const t of targets) {
          if (isPermanentlyClosed(hours[t.gpid]))        perm.add(t.id)
          else if (isClosedOnWeekday(hours[t.gpid], t.weekday)) closed.add(t.id)
          const cm = closingMinuteOnWeekday(hours[t.gpid], t.weekday)
          if (cm != null) closing[t.id] = cm
        }
        setClosedPlaceIds(closed)
        setPermanentlyClosedIds(perm)
        setClosingByPlaceId(closing)
      }),
    ).catch(() => { /* best-effort: sin datos no hay avisos */ })
    return () => { alive = false }
  // Snapshot al montar: los horarios no cambian durante la sesión.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripId])
  return { closedPlaceIds, permanentlyClosedIds, closingByPlaceId }
}

function ItineraryTab({ trip, itinerary, items, setItems, onExpenseChange, ownerId, members, viewerId, onPlacePatched, onDayPatched, accommodations, wishlistPlaces, onWishlistAdd, isLive, focusRequest, onPlaceFocus, flights, attachments, placesLimit, onNavigate, activeDayId, onActiveDayChange, segmentModes, onSegmentModeChange, segmentDurations, onDurationsComputed, segmentRoutes, onRoutesComputed, onOptimizeDay, onUndoOptimize, undoByDay, onManualReorder, canEdit, landingRequest, social, onVote, online }: ItineraryTabProps) {
  const isDesktop = useIsDesktop()
  // Sincronización mapa → itinerario: al clicar un pin, se resalta su parada
  // en la lista y se hace scroll hasta ella.
  const [mapSelectedId, setMapSelectedId] = useState<string | null>(null)
  // Ronda P (P4) — aterrizaje al volver de la pestaña Mapa (móvil): reutiliza
  // el mismo mapSelectedId/scrollIntoView de arriba (highlightedPlaceId ya
  // llega a ItineraryBoard más abajo), con un apagado automático tipo "flash"
  // en vez de quedar resaltado indefinidamente como el pin-click de escritorio.
  useEffect(() => {
    if (!landingRequest) return
    setMapSelectedId(landingRequest.placeId)
    const t = setTimeout(() => {
      setMapSelectedId(prev => (prev === landingRequest.placeId ? null : prev))
    }, 1600)
    return () => clearTimeout(t)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [landingRequest?.key])
  useEffect(() => {
    if (!mapSelectedId) return
    document.getElementById(`place-${mapSelectedId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [mapSelectedId])

  // Cerrado ese día (ámbar) / permanente (rojo) + hora de cierre — hook compartido.
  const { closedPlaceIds, permanentlyClosedIds, closingByPlaceId } = useClosedPlaces(trip.id, itinerary, items)

  const daySuggestions = useMemo(
    () => suggestionsByDay(trip.end_date, itinerary, items, accommodations, flights, trip.destinations),
    [trip.end_date, itinerary, items, accommodations, flights, trip.destinations],
  )

  const daysForMap = useMemo<DayWithPlaces[]>(
    () => itinerary.map(d => ({ ...d, places: items[d.id] ?? [] })),
    [itinerary, items],
  )

  const allPlaces = useMemo(() => daysForMap.flatMap(d => d.places), [daysForMap])

  // Total places counting toward the per-trip cap = assigned (in days) + wishlist.
  const placesUsed = allPlaces.length + wishlistPlaces.length

  const handlePlaceAdded = useCallback((dayId: string, place: Place) => {
    // Re-sort by sort_order so "+ agregar aquí" between two places shows up at the
    // right position right away (otherwise the new place appears at the end
    // until the user refreshes).
    setItems(prev => ({
      ...prev,
      [dayId]: [...(prev[dayId] ?? []), place].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)),
    }))
  }, [setItems])

  const defaultCenter = useMemo(() => {
    const dest = trip.destinations.find(d => d.lat && d.lng)
    return dest ? { lat: dest.lat!, lng: dest.lng! } : undefined
  }, [trip.destinations])

  const destination = useMemo(
    () => trip.destinations.map(d => d.city).filter(Boolean).join(', ') || trip.title,
    [trip.destinations, trip.title],
  )

  if (!trip.start_date || !trip.end_date) {
    return <EmptySection icon={Calendar} label="Sin itinerario aún" description="Añade fechas al viaje para ver el itinerario día a día." />
  }
  if (itinerary.length === 0) {
    return <EmptySection icon={Calendar} label="Generando días…" description="Los días aparecerán en cuanto se sincronicen con la base de datos." />
  }

  return (
    <div className="flex gap-5 items-start">
      <div className="w-full md:w-[460px] flex-shrink-0">
        <DaySelector days={itinerary} items={items} initialActiveId={activeDayId} onActiveChange={onActiveDayChange} />
        <PlacesQuotaBar used={placesUsed} limit={placesLimit} />
        {canEdit && (
          <Link
            href={`/trips/${trip.id}/comparar`}
            className="hidden md:inline-flex items-center gap-1.5 mb-3 px-3 py-1.5 rounded-xl border border-ink/[0.12] bg-surface text-xs font-semibold text-ink hover:bg-surface-subtle transition-colors"
          >
            <Columns2 size={13} aria-hidden />
            Comparar versiones
          </Link>
        )}
        {isLive && (
          <div className="flex items-center gap-1.5 mb-3 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            En vivo
          </div>
        )}
        <ItineraryBoard
          days={itinerary}
          onWishlistAdd={onWishlistAdd}
          tripId={trip.id}
          tripTitle={trip.title}
          destination={destination}
          items={items}
          setItems={setItems}
          segmentModes={segmentModes}
          segmentDurations={segmentDurations}
          segmentRoutes={segmentRoutes}
          onSegmentModeChange={onSegmentModeChange}
          onPlaceFocus={onPlaceFocus}
          onExpenseChange={onExpenseChange}
          onDayPatched={onDayPatched}
          ownerId={ownerId}
          members={members}
          viewerId={viewerId}
          accommodations={accommodations}
          wishlistPlaces={wishlistPlaces}
          flights={flights}
          attachments={attachments}
          closedPlaceIds={closedPlaceIds}
          permanentlyClosedIds={permanentlyClosedIds}
          closingByPlaceId={closingByPlaceId}
          suggestionsByDay={daySuggestions}
          onNavigateSection={onNavigate}
          highlightedPlaceId={mapSelectedId}
          tripDayEndMin={trip.day_end_min}
          tripDayStartMin={trip.day_start_min}
          onOptimizeDay={onOptimizeDay}
          onUndoOptimize={onUndoOptimize}
          undoByDay={undoByDay}
          onManualReorder={onManualReorder}
          canEdit={canEdit}
          online={online}
        />
      </div>

      {/* Map — desktop only. On mobile the user has the dedicated Mapa tab; mounting
            it here too would leave portaled overlays (PlaceInfoCard, DirectionsPanel)
            stuck on screen even when this column is CSS-hidden. */}
      {isDesktop && (
        // -mr-6 rompe el padding del contenedor para que el mapa vaya a sangre
        // hasta el borde derecho (estilo Wanderlog), no como tarjeta flotante.
        <div className="hidden md:flex flex-1 min-w-0 sticky top-0 h-screen -mt-[var(--hero-h,0px)] -mr-6 items-center justify-center p-6">
          {online ? (
            <MapPanel
              tripId={trip.id}
              days={daysForMap}
              places={allPlaces}
              defaultCenter={defaultCenter}
              onPlaceAdded={handlePlaceAdded}
              focusRequest={focusRequest}
              segmentModes={segmentModes}
              onDurationsComputed={onDurationsComputed}
              onTransitStepsComputed={onRoutesComputed}
              wishlistPlaces={wishlistPlaces}
              onWishlistAdd={onWishlistAdd}
              onItinerarySelect={setMapSelectedId}
              closedPlaceIds={closedPlaceIds}
              permanentlyClosedIds={permanentlyClosedIds}
              onPlacePatched={onPlacePatched}
              activeDayId={activeDayId}
              onActiveDayChange={onActiveDayChange}
              canEdit={canEdit}
              social={social}
              onVote={onVote}
              ownerId={ownerId}
              members={members}
              viewerId={viewerId}
            />
          ) : (
            <OfflineDisabledPanel label="El mapa vuelve al recuperar conexión" className="w-full h-full" />
          )}
        </div>
      )}
    </div>
  )
}

// ─── Mobile map section ───────────────────────────────────────────────────────

interface MobileMapProps {
  trip: TripWithStatus
  itinerary: DayWithPlaces[]
  items: PlaceMap
  wishlistPlaces: Place[]
  onWishlistAdd: (place: Place) => void
  onPlaceAdded: (dayId: string, place: Place) => void
  /** Edición de estancia/⭐ hecha desde la FICHA del mapa — patchea items (mismo callback compartido con ItineraryTab). */
  onPlacePatched: (placeId: string, patch: Partial<Place>) => void
  flights: Flight[]
  closedPlaceIds?: Set<string>
  permanentlyClosedIds?: Set<string>
  /** Día a abrir al montar el sheet del mapa (p. ej. el último visto en la
   *  lista del itinerario) — hilo compartido con ItineraryTab. */
  activeDayId?: string | null
  onActiveDayChange?: (id: string) => void
  /** Modo de trayecto por tramo — única fuente en TripDetailView, compartida
   *  con ItineraryTab, para que un cambio de modo en la lista se vea aquí sin
   *  recargar. De solo lectura en el mapa/sheet móvil (el picker vive en la
   *  lista); útil también para el cálculo de rutas reales del mapa. */
  segmentModes: Record<string, TravelMode>
  /** Duración real por tramo (Google Directions) — única fuente en
   *  TripDetailView, compartida con ItineraryTab (antes cada uno tenía su
   *  propia copia: en móvil, ItineraryTab nunca la recibía porque su MapPanel
   *  no se monta ahí, así que la lista mostraba siempre el aproximado
   *  mientras el sheet del mapa sí tenía el real). El MapPanel de aquí
   *  también alimenta este mismo Record. */
  segmentDurations: Record<string, number | null>
  onDurationsComputed: (durations: Record<string, number>) => void
  /** F5 — línea/sentido/paradas/tarifa por tramo transit, única fuente en
   *  TripDetailView: antes el MapPanel móvil no pasaba `onTransitStepsComputed`
   *  en absoluto, así que en móvil el conector del itinerario, el sheet del
   *  mapa y Modo Hoy nunca veían pasos transit. */
  segmentRoutes: Record<string, SegmentRoute>
  onRoutesComputed: (steps: SegmentStepsMap) => void
  /** "Optimizar ruta" / "Deshacer" — única fuente en TripDetailView (useDayOptimizer), compartida con ItineraryTab. */
  onOptimizeDay: (dayId: string) => void
  onUndoOptimize: (dayId: string) => void
  undoByDay: Record<string, Place[]>
  /** Ronda I — false para un colaborador 'viewer': apaga la ficha de edición del mapa y "Optimizar ruta". */
  canEdit: boolean
  /** Ronda N (V2a) — "Ver ruta" del conector del sheet: misma forma que focusRequest. */
  directionsRequest?: { placeId: string; key: number } | null
  onOpenDirections?: (placeId: string) => void
  /** Ronda N (V2c) — pestañas Hoy/Deseos/Gastos dentro del sheet, mismos props
   *  que TripDetailView ya usa en sus instancias de página completa. */
  stays: Accommodation[]
  initialWishlist: Place[]
  onAssignedToDay: (place: Place, dayId: string) => void
  onCurrencyChange: (currency: string) => void
  /** Ronda O — dueño del viaje, miembros y viewer, para el BudgetTab
   *  embebido en la pestaña Gastos del sheet (V2c). */
  ownerId: string
  members: BudgetMember[]
  viewerId: string | null
  /** Ronda S3 — reservas, fuente única en TripDetailView, para el BudgetTab
   *  embebido en la pestaña Gastos del sheet (antes el propio BudgetTab las
   *  pedía por su cuenta, ver BudgetTab.tsx). */
  bookings: TripBooking[]
  /** Ronda P (P4) — de qué parada es la ficha/previa abierta en el mapa ahora
   *  mismo (con su día), para que TripDetailView aterrice el itinerario en
   *  su tarjeta al volver de la pestaña Mapa. */
  onActivePlaceChange: (info: { placeId: string; dayId: string } | null) => void
  /** Ronda Q (Q5) — reacciones visibles (place_votes) — única fuente en
   *  TripDetailView, compartida con ItineraryTab. */
  social: TripSocial
  onVote: (placeId: string, value: -1 | 0 | 1) => void
  /** Ronda R (R1b) — señal doble online/offline, única fuente en
   *  TripDetailView. Apaga el mapa móvil (y su sheet) con un estado gris. */
  online: boolean
  /** Ronda R (R2) — hora de cierre por parada, para el TodaySection embebido
   *  en la pestaña Hoy del sheet ("{Lugar} cierra a las {hora}"). */
  closingByPlaceId: Record<string, number>
}

function MobileMapSection({ trip, itinerary, items, wishlistPlaces, onWishlistAdd, onPlaceAdded, onPlacePatched, focusRequest, onPlaceFocus, flights, closedPlaceIds, permanentlyClosedIds, activeDayId, onActiveDayChange, segmentModes, segmentDurations, onDurationsComputed, segmentRoutes, onRoutesComputed, onOptimizeDay, onUndoOptimize, undoByDay, canEdit, directionsRequest, onOpenDirections, stays, initialWishlist, onAssignedToDay, onCurrencyChange, ownerId, members, viewerId, bookings, onActivePlaceChange, social, onVote, online, closingByPlaceId }: MobileMapProps & { focusRequest: { place: Place; key: number } | null; onPlaceFocus: (place: Place) => void }) {
  const daysForMap = useMemo(
    () => itinerary.map(d => ({ ...d, places: items[d.id] ?? [] })),
    [itinerary, items],
  )
  const allPlaces = useMemo(() => daysForMap.flatMap(d => d.places), [daysForMap])
  const defaultCenter = useMemo(() => {
    const dest = trip.destinations.find(d => d.lat && d.lng)
    return dest ? { lat: dest.lat!, lng: dest.lng! } : undefined
  }, [trip.destinations])

  // Hide the day sheet while a place card is open so it doesn't cover the card's actions.
  const [placeCardOpen, setPlaceCardOpen] = useState(false)
  // Y también mientras el overlay de búsqueda está abierto — menos chrome
  // flotante que relayoutear durante el resize del teclado nativo.
  const [searchOpen, setSearchOpen] = useState(false)
  // Ronda N (N2) — la previa (PlacePreviewCard, un toque en un marcador) no
  // desmonta el sheet como la ficha rica, solo lo colapsa (forceCollapsed) para
  // que no choquen visualmente; el usuario puede volver a abrirlo a mano.
  const [previewOpen, setPreviewOpen] = useState(false)

  return (
    <div className="md:hidden fixed inset-0 z-10 top-0">
      {online ? (
        <MapPanel
          tripId={trip.id}
          days={daysForMap}
          places={allPlaces}
          defaultCenter={defaultCenter}
          onPlaceAdded={onPlaceAdded}
          focusRequest={focusRequest}
          segmentModes={segmentModes}
          onDurationsComputed={onDurationsComputed}
          onTransitStepsComputed={onRoutesComputed}
          wishlistPlaces={wishlistPlaces}
          onWishlistAdd={onWishlistAdd}
          onPlacePanelOpenChange={setPlaceCardOpen}
          onPreviewOpenChange={setPreviewOpen}
          onActivePlaceChange={onActivePlaceChange}
          onSearchOpenChange={setSearchOpen}
          closedPlaceIds={closedPlaceIds}
          permanentlyClosedIds={permanentlyClosedIds}
          onPlacePatched={onPlacePatched}
          activeDayId={activeDayId}
          onActiveDayChange={onActiveDayChange}
          canEdit={canEdit}
          directionsRequest={directionsRequest}
          social={social}
          onVote={onVote}
          ownerId={ownerId}
          members={members}
          viewerId={viewerId}
        />
      ) : (
        // El mapa se apaga, pero el sheet de abajo sigue vivo — su pestaña
        // Itinerario lee de `items`/`days`, ya en memoria, sin red.
        <div className="absolute inset-0 flex items-center justify-center p-6 pb-[50vh]">
          <OfflineDisabledPanel label="El mapa vuelve al recuperar conexión" className="w-full" />
        </div>
      )}
      {!placeCardOpen && !searchOpen && (
        <MobileMapDaySheet
          tripId={trip.id}
          days={daysForMap}
          flights={flights}
          onPlaceFocus={onPlaceFocus}
          segmentDurations={segmentDurations}
          segmentModes={segmentModes}
          segmentRoutes={segmentRoutes}
          online={online}
          tripDayEndMin={trip.day_end_min}
          tripDayStartMin={trip.day_start_min}
          initialActiveId={activeDayId ?? undefined}
          onActiveChange={onActiveDayChange}
          onOptimizeDay={onOptimizeDay}
          onUndoOptimize={onUndoOptimize}
          undoByDay={undoByDay}
          canEdit={canEdit}
          forceCollapsed={previewOpen}
          onOpenDirections={onOpenDirections}
          trip={trip}
          items={items}
          stays={stays}
          initialWishlist={initialWishlist}
          onAssignedToDay={onAssignedToDay}
          onCurrencyChange={onCurrencyChange}
          ownerId={ownerId}
          members={members}
          viewerId={viewerId}
          bookings={bookings}
          social={social}
          onVote={onVote}
          closingByPlaceId={closingByPlaceId}
        />
      )}
    </div>
  )
}

// ─── Places quota indicator ────────────────────────────────────────────────────

/**
 * Shows how many places the trip uses against the plan cap, so the limit is
 * visible while planning instead of only surfacing as an error on the next add.
 * Hidden entirely for unlimited plans (limit === -1).
 */
function PlacesQuotaBar({ used, limit }: { used: number; limit: number }) {
  if (limit < 0) return null

  const pct  = Math.min(100, Math.round((used / limit) * 100))
  const full = used >= limit
  const near = !full && used >= limit - 3

  const barColor =
    full ? 'bg-red-500' : near ? 'bg-amber-500' : 'bg-brand-400'
  const textColor =
    full ? 'text-red-600 dark:text-red-400' : near ? 'text-amber-600 dark:text-amber-500' : 'text-ink-faint'

  return (
    <div className="mb-3 rounded-xl border border-ink/[0.06] bg-surface px-3 py-2">
      <div className="flex items-center justify-between gap-2">
        <span className={cn('text-[11.5px] font-semibold tabular-nums', textColor)}>
          {used} / {limit} lugares
        </span>
        {(full || near) && (
          <Link href="/pricing" className="text-[11px] font-semibold text-brand-500 hover:text-brand-600 transition-colors">
            {full ? 'Límite alcanzado · Hazte Pro' : 'Casi al límite · Pro'}
          </Link>
        )}
      </div>
      <div className="mt-1.5 h-1 rounded-full bg-surface-subtle overflow-hidden">
        <div className={cn('h-full rounded-full transition-all duration-500', barColor)} style={{ width: `${pct}%` }} />
      </div>
      {full && (
        <p className="mt-1.5 text-[11px] text-ink-faint leading-snug">
          Has alcanzado el máximo de tu plan en este viaje. Hazte Pro para añadir lugares ilimitados.
        </p>
      )}
    </div>
  )
}

// ─── Shared ───────────────────────────────────────────────────────────────────

function EmptySection({
  icon: Icon, label, description, comingSoon,
}: {
  icon: React.ElementType
  label: string
  description: string
  comingSoon?: boolean
}) {
  return (
    <div className="flex flex-col items-center text-center py-16 max-w-xs mx-auto">
      <div className="w-14 h-14 rounded-2xl bg-surface-subtle flex items-center justify-center mb-4">
        <Icon size={24} className="text-ink-faint" />
      </div>
      <p className="font-display text-display-xs text-ink font-semibold">{label}</p>
      <p className="text-ink-muted text-sm mt-2 text-balance">{description}</p>
      {comingSoon && (
        <span className="mt-4 text-[11px] font-medium px-3 py-1 rounded-full bg-surface-subtle text-ink-faint">
          Próximamente
        </span>
      )}
    </div>
  )
}
