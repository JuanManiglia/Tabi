'use client'
import { type AmountOriginal, savedOriginalOf, originalForWrite } from '@/lib/currency/convert'
import { useState, useRef, useEffect, useCallback, useMemo } from 'react'
import { Map, useMap, useMapsLibrary, useApiLoadingStatus, type MapMouseEvent } from '@vis.gl/react-google-maps'
import { motion, AnimatePresence } from 'framer-motion'
import { Search, X, Plus, ChevronDown, ChevronLeft, ChevronRight, Star, Phone, Globe, MapPin, Heart, Bus, Crosshair, Camera, Clock, Navigation, Check, StickyNote, Wallet, Utensils, Sparkles, AlertTriangle, ZoomIn, Timer, Map as MapIcon, Layers } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { type DayWithPlaces, type Place, type PlaceCategory } from '@/lib/trips/places'
import { type TravelMode, DAY_COLORS } from '@/lib/trips/routes'
import { effectiveDwellMin } from '@/lib/trips/schedule'
import { createPlace, afterPlaceCreated, updatePlaceNotes, updatePlaceExpense, togglePlaceStarred, updatePlaceDuration, updatePlaceTime, refreshPlacePhoto } from '@/app/actions/places'
import { DurationEditor } from '@/components/itinerary/DurationEditor'
import { TimeEditor } from '@/components/itinerary/TimeEditor'
import { ExpenseSheet } from '@/components/itinerary/ExpenseSheet'
import { type BudgetMember, type SplitMode, splitModeOf } from '@/lib/trips/budget'
import { useCurrency, currencySymbol } from '@/lib/context/CurrencyContext'
import { addToWishlist } from '@/app/actions/wishlist'
import { type PlaceLocation, type DirectionStep, type Fare, type SegmentStepsMap } from '@/app/actions/routes'
import { saveSegmentRoute } from '@/lib/offline/segmentRoutes'
import { cachedComputeRoute } from '@/lib/maps/routeClientCache'
import { cacheGet, cacheSet } from '@/lib/cache/clientStore'
import { categoryFromGoogleTypes } from '@/lib/trips/placeCategories'
import { CATEGORY_CONFIG } from '@/components/itinerary/categoryConfig'
import { useIsDark } from '@/lib/hooks/useIsDark'
import { createPlacePinElement, ensurePinStyles, buildPhotoCircleHTML } from '@/lib/maps/placePin'
import { TabiLoader } from '@/components/brand/TabiLoader'
import { type PlaceReview } from '@/app/actions/placeReviews'
import { DirectionsPanel } from './DirectionsPanel'
import { PhotoLightbox } from './PhotoLightbox'
import { PlacePreviewCard } from './PlacePreviewCard'
import { ReactionRow } from './ReactionRow'
import { type TripSocial } from '@/app/actions/social'
import { PhotoSpotLayer } from './PhotoSpotLayer'
import { PhotoSpotCard } from './PhotoSpotCard'
import { AddPhotoSpotModal } from './AddPhotoSpotModal'
import { NearbyFoodSheet } from './NearbyFoodSheet'
import { SearchOverlay, DesktopSearchBar } from './SearchOverlay'
import { nearestInsertion, sortOrderAfter } from '@/lib/trips/insertion'
import { MEDIO_RATIO } from './MobileMapDaySheet'
import { type PhotoSpot } from '@/app/actions/photoSpots'


// Móvil: la ficha/detalle de un lugar (y el botón de acercar) empujan el
// mapa este % de la altura de pantalla hacia arriba, mismo patrón en los
// tres sitios que centran/pantean a un lugar (antes 0.26 en uno de ellos,
// 0.22 en otro — unificado a un solo valor para que el pin siempre caiga en
// el mismo sitio pase lo que pase por dónde se seleccionó).
const MOBILE_PAN_NUDGE_VH = 0.22
const isMobileViewport = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches

// Cache enriched Place Details (rating / hours / gallery) per Google place id so
// re-opening a card does not re-bill Place Details + Photos. 7-day TTL keeps
// ratings/hours reasonably fresh; photos rarely change.
const PLACE_DETAILS_NS  = 'placedetails'
const PLACE_DETAILS_TTL = 7 * 24 * 60 * 60 * 1000
interface PlaceEnrichment {
  photoUrls: string[]
  rating: number | null
  ratingCount: number | null
  description: string | null
  phone: string | null
  website: string | null
  googleMapsUrl: string | null
  todayHours: string | null
  // Present only for map-clicked POIs (not saved places).
  name?: string
  address?: string
  lat?: number
  lng?: number
  types?: string[]
}

export interface SelectedPlace {
  googlePlaceId: string
  name: string
  address: string
  lat: number
  lng: number
  types: string[]
  category: PlaceCategory
  photoUrl: string | null
  /** Full photo gallery (Wanderlog-style). First entry mirrors photoUrl. */
  photoUrls: string[]
  rating: number | null
  ratingCount: number | null
  description: string | null
  phone: string | null
  website: string | null
  googleMapsUrl: string | null
  todayHours?: string | null
  /** True when this is a place already in the itinerary/wishlist (vs an external POI). */
  saved?: boolean
  /** The itinerary place id, when `saved` — used for "Cómo llegar". */
  savedPlaceId?: string
  /** ⭐ imprescindible — solo tiene sentido cuando `savedPlaceId` está presente. */
  starred?: boolean
  /** Estancia manual/IA, solo tiene sentido cuando `savedPlaceId` está presente
   *  (default de categoría si es null — ver effectiveDwellMin). */
  durationMin?: number | null
  durationSource?: string | null
}

interface Props {
  tripId: string
  days: DayWithPlaces[]
  places: Place[]
  defaultCenter?: { lat: number; lng: number }
  onPlaceAdded: (dayId: string, place: Place) => void
  focusRequest?: { place: Place; key: number } | null
  /** Ronda N (V2a) — "Ver ruta" del conector del sheet móvil: misma forma que
   *  focusRequest (key incremental para que pedir la MISMA parada dos veces
   *  seguidas también dispare), abre el DirectionsPanel hacia esa parada. */
  directionsRequest?: { placeId: string; key: number } | null
  segmentModes: Record<string, TravelMode>
  onDurationsComputed: (durations: Record<string, number>) => void
  onTransitStepsComputed?: (steps: SegmentStepsMap) => void
  wishlistPlaces?: Place[]
  onWishlistAdd?: (place: Place) => void
  /** Notifies when the rich place panel opens/closes, so the mobile day sheet
   *  can hide and not cover the card's actions. */
  onPlacePanelOpenChange?: (open: boolean) => void
  /** Ronda N — notifica cuando la vista previa (PlacePreviewCard) abre/cierra,
   *  para que el sheet del día móvil se colapse y no choque visualmente con
   *  ella (mismo patrón que onPlacePanelOpenChange, para la ficha completa). */
  onPreviewOpenChange?: (open: boolean) => void
  /** Ronda P (P4) — de qué parada es la ficha/previa abierta ahora (con su
   *  día), para que TripDetailView pueda aterrizar el itinerario en su
   *  tarjeta al volver de la pestaña Mapa. null si no hay nada abierto. */
  onActivePlaceChange?: (info: { placeId: string; dayId: string } | null) => void
  /** Notifies when el overlay de búsqueda (móvil) abre/cierra, para que el
   *  padre también oculte el day sheet — chrome flotante de menos durante el
   *  resize del teclado nativo (mitigación congelado, ver W1). */
  onSearchOpenChange?: (open: boolean) => void
  /** Al clicar un pin del itinerario, notifica su id para resaltar y hacer
   *  scroll a esa parada en la lista (sincronización mapa → itinerario). */
  onItinerarySelect?: (placeId: string | null) => void
  /** Paradas que suelen cerrar el día planificado / cerradas permanentemente
   *  (calculado en TripDetailView). Se muestran en la ficha del lugar. */
  closedPlaceIds?: Set<string>
  permanentlyClosedIds?: Set<string>
  /** Edición de estancia/⭐ hecha DESDE ESTA ficha — patchea items en TripDetailView
   *  (mismo patrón que onExpenseChange) para que el cronograma recalcule al
   *  instante y ningún re-render lo pise. */
  onPlacePatched?: (placeId: string, patch: Partial<Place>) => void
  /** Día activo compartido (lista móvil / hoja del mapa) — el modo "Solo este día" filtra a él. */
  activeDayId?: string | null
  onActiveDayChange?: (id: string) => void
  /** Ronda I — false para un colaborador 'viewer': sin editores en la ficha
   *  (estrella, duración, gasto, notas) ni "añadir al itinerario"/"lista de
   *  deseos" desde el mapa. La reparación de foto rota (refreshPlacePhoto)
   *  queda siempre activa: no muta el plan, solo repara una URL caducada. */
  canEdit?: boolean
  /** Ronda Q (Q5) — reacciones visibles (place_votes, migración 028) para la
   *  ficha rica: resumen de votos del viaje + callback estable de voto,
   *  únicos en TripDetailView. `available: false` cuando la 028 no está
   *  aplicada o no hay sesión — la ficha simplemente no pinta la fila. */
  social?: TripSocial
  onVote?: (placeId: string, value: -1 | 0 | 1) => void
  /** Ronda S — dueño del viaje (fallback de paid_by), miembros seleccionables
   *  y quién mira — mismos props que ExpenseSheet/PlaceItem, para que el
   *  botón "Coste" de la ficha abra el MISMO editor de reparto (en vez del
   *  mini-editor que convertía cualquier gasto en personal del dueño). */
  ownerId?: string
  members?: BudgetMember[]
  viewerId?: string | null
}

export function MapPanel(props: Props) {
  // El APIProvider vive UNA vez en TripDetailView (TripMapsProvider): aquí solo
  // se lee su estado de carga para el "Mapa no disponible".
  const status = useApiLoadingStatus()

  if (status === 'FAILED' || status === 'AUTH_FAILURE') {
    return (
      <div className="h-full rounded-2xl border border-ink/[0.06] bg-surface-subtle flex flex-col items-center justify-center gap-3 p-6 text-center">
        <div className="w-12 h-12 rounded-2xl bg-surface flex items-center justify-center text-ink-faint"><MapIcon size={22} /></div>
        <p className="font-semibold text-ink text-sm">Mapa no disponible</p>
        <p className="text-xs text-ink-faint max-w-xs">
          Activa la <strong>Maps JavaScript API</strong> y la <strong>Directions API</strong> en Google Cloud Console, y asegúrate de tener facturación configurada.
        </p>
        <button
          onClick={() => window.location.reload()}
          className="px-3 py-1.5 rounded-lg bg-surface border border-ink/10 text-xs font-semibold text-ink-muted hover:text-ink transition-colors"
        >
          Recargar
        </button>
      </div>
    )
  }

  return <MapPanelInner {...props} />
}

// Preguntas rápidas del panel "Preguntar a la IA" (el `id` va al endpoint).
const GUIDE_TOPICS = [
  { id: 'tips',   label: 'Qué saber antes de ir' },
  { id: 'facts',  label: 'Datos curiosos' },
  { id: 'time',   label: 'Cuánto tiempo y mejor hora' },
  { id: 'nearby', label: 'Qué hay cerca' },
] as const

/** Today's opening-hours line from a Places (New) OpeningHours object. */
function todayHoursFrom(oh: { weekdayDescriptions?: string[] } | null | undefined): string | null {
  const wd = oh?.weekdayDescriptions
  if (!wd?.length) return null
  const idx = (new Date().getDay() + 6) % 7 // weekdayDescriptions is Mon→Sun
  return wd[idx]?.replace(/^[^:]+:\s*/, '') ?? null
}

/** Mismo estilo que fmtDur en DayColumn/SegmentConnector/MobileMapDaySheet. */
const fmtDur = (min: number) =>
  min >= 60 ? `${Math.floor(min / 60)}h${min % 60 > 0 ? ` ${min % 60}min` : ''}` : `${min} min`

/** Ronda Q (Q3) — "4,6 · Maravilloso" — umbrales del enunciado; por debajo de
 *  3.5 no hay etiqueta (el número solo ya dice bastante). No puede vivir en
 *  placeReviews.ts: 'use server' solo admite exportar Server Actions async. */
function ratingLabel(rating: number): string | null {
  if (rating >= 4.5) return 'Maravilloso'
  if (rating >= 4)   return 'Muy bueno'
  if (rating >= 3.5) return 'Bueno'
  return null
}

/** Vista instantánea (datos ya guardados, sin red) de una parada del itinerario
 *  como SelectedPlace — usada tanto por la ficha rica (openSavedPlace) como
 *  por la vista previa de un toque (openPlacePreview, Feature F) para no
 *  duplicar la construcción del objeto. */
function buildInstantSelectedPlace(place: Place): SelectedPlace {
  return {
    googlePlaceId: place.google_place_id ?? `saved-${place.id}`,
    name:          place.title,
    address:       place.address ?? '',
    lat:           place.lat ?? 0,
    lng:           place.lng ?? 0,
    types:         [],
    category:      place.category,
    photoUrl:      place.photo_url,
    photoUrls:     place.photo_url ? [place.photo_url] : [],
    rating:        null,
    ratingCount:   null,
    description:   place.notes,
    phone:         null,
    website:       null,
    googleMapsUrl: null,
    todayHours:    null,
    saved:         true,
    savedPlaceId:  place.id,
    starred:       place.starred,
    durationMin:    place.duration_min,
    durationSource: place.duration_source,
  }
}

/** Enriquecimiento desde Google Places (rating, horario, galería…) — cache de
 *  dispositivo primero (PLACE_DETAILS_NS), si no hay hit hace fetchFields.
 *  Compartido entre la ficha rica y la vista previa (Feature F) para que
 *  ambas paguen la MISMA llamada/caché, nunca dos peticiones para el mismo
 *  google_place_id. null si no hay id, no hay librería de Maps, o falla. */
async function fetchPlaceEnrichment(
  placesLib: google.maps.PlacesLibrary | null,
  googlePlaceId: string | null | undefined,
): Promise<PlaceEnrichment | null> {
  if (!googlePlaceId || !placesLib) return null
  // Ronda P (P6) — sufijo de idioma en la clave: antes de esta ronda el
  // script de Maps cargaba sin `language`, así que dispositivos con caché
  // (TTL 7 días) podían tener editorialSummary/horario en inglés. Con la
  // clave vieja (sin sufijo) esas entradas quedan huérfanas — nunca se leen
  // ni se sobreescriben, solo expiran solas por TTL. Purga activa no hacía
  // falta: es la opción barata que pedía el encargo.
  const cacheKey = `${googlePlaceId}:es`
  const cached = cacheGet<PlaceEnrichment>(PLACE_DETAILS_NS, cacheKey)
  if (cached) return cached
  try {
    const g = new placesLib.Place({ id: googlePlaceId })
    await g.fetchFields({
      fields: [
        'photos', 'rating', 'userRatingCount', 'regularOpeningHours',
        'editorialSummary', 'internationalPhoneNumber', 'websiteURI', 'googleMapsURI',
      ],
    })
    const gallery = (g.photos ?? [])
      .slice(0, 8)
      .map(ph => ph.getURI({ maxWidth: 800, maxHeight: 600 }))
      .filter((u): u is string => !!u)
    const enrich: PlaceEnrichment = {
      photoUrls:     gallery,
      rating:        g.rating ?? null,
      ratingCount:   g.userRatingCount ?? null,
      description:   g.editorialSummary ?? null,
      phone:         g.internationalPhoneNumber ?? null,
      website:       g.websiteURI ?? null,
      googleMapsUrl: g.googleMapsURI ?? null,
      todayHours:    todayHoursFrom(g.regularOpeningHours),
    }
    if (gallery.length || enrich.rating != null) cacheSet(PLACE_DETAILS_NS, cacheKey, enrich, PLACE_DETAILS_TTL)
    return enrich
  } catch {
    return null
  }
}

function MapPanelInner({ tripId, days, places, defaultCenter, onPlaceAdded, focusRequest, directionsRequest, segmentModes, onDurationsComputed, onTransitStepsComputed, wishlistPlaces, onWishlistAdd, onPlacePanelOpenChange, onPreviewOpenChange, onActivePlaceChange, onSearchOpenChange, onItinerarySelect, closedPlaceIds, permanentlyClosedIds, onPlacePatched, activeDayId, onActiveDayChange, canEdit = true, social, onVote, ownerId, members = [], viewerId }: Props) {
  const [selected, setSelected]           = useState<SelectedPlace | null>(null)
  // Fuente de verdad para estancia/⭐ de una parada GUARDADA: SIEMPRE los datos
  // vivos de `places` (mismo `items` que alimenta el resto del itinerario) en
  // vez de la copia congelada en `selected` — mismo principio que el chip de
  // PlaceItem tras el fix de Bug D, evita que la ficha y el itinerario
  // muestren valores distintos para la misma parada.
  const livePlace = selected?.savedPlaceId ? places.find(p => p.id === selected.savedPlaceId) : undefined
  const liveStarred = livePlace ? livePlace.starred : (selected?.starred ?? false)
  const liveDurationMin = livePlace ? livePlace.duration_min : (selected?.durationMin ?? null)
  const liveDurationSource = livePlace ? livePlace.duration_source : (selected?.durationSource ?? null)

  // Vista previa de un toque (Ronda M, Feature F) — móvil: primer toque en un
  // marcador de parada guardada abre esto en vez de la ficha rica (`selected`
  // más arriba). Ref espejo para leerla desde handlePlaceClick/handleMapClick
  // sin meter `previewPlace` en las deps de esos callbacks (mismo motivo que
  // onDurationsRef en DayRouteLayer: identidad estable hacia el árbol del mapa).
  const [previewPlace, setPreviewPlace] = useState<SelectedPlace | null>(null)
  const previewPlaceRef = useRef(previewPlace)
  useEffect(() => { previewPlaceRef.current = previewPlace }, [previewPlace])
  const livePreviewPlace  = previewPlace?.savedPlaceId ? places.find(p => p.id === previewPlace.savedPlaceId) : undefined
  const previewDurationMin = livePreviewPlace ? livePreviewPlace.duration_min : (previewPlace?.durationMin ?? null)
  const previewDwellMin = previewPlace
    ? effectiveDwellMin({ title: previewPlace.name, category: previewPlace.category, duration_min: previewDurationMin })
    : 0
  // "Visitado" de solo lectura en la previa (Ronda N, N2) — misma clave
  // localStorage que el resto de la app (PlaceItem/DayColumn/TodaySection/
  // MobileMapDaySheet). Se lee al abrir cada previa, igual que `visited` hace
  // para la ficha rica (`selected`) más abajo — PlacePreviewCard sigue sin
  // estado/efectos propios, solo recibe el booleano ya resuelto.
  const [previewVisited, setPreviewVisited] = useState(false)
  useEffect(() => {
    const id = previewPlace?.savedPlaceId
    setPreviewVisited(!!id && typeof window !== 'undefined' && window.localStorage.getItem(`tabi:visited:${id}`) === '1')
  }, [previewPlace?.savedPlaceId])
  // Ronda N (V2b) — "Visitado" pasa de solo-lectura a ACCIONABLE en la previa
  // (mismo dato/evento que el toggle de la ficha rica y el de las tarjetas del
  // sheet — misma clave localStorage, mismo 'tabi:visited-change').
  const togglePreviewVisited = useCallback(() => {
    const id = previewPlaceRef.current?.savedPlaceId
    if (!id) return
    setPreviewVisited(v => {
      const next = !v
      try {
        window.localStorage.setItem(`tabi:visited:${id}`, next ? '1' : '0')
        window.dispatchEvent(new Event('tabi:visited-change'))
      } catch { /* ignore */ }
      return next
    })
  }, [])

  const [galleryIdx, setGalleryIdx]       = useState(0)
  // Ronda Q (Q7) — lightbox a pantalla completa desde la pestaña Fotos.
  const [photoLightboxOpen, setPhotoLightboxOpen] = useState(false)
  // Auto-reparar la foto de portada si está rota (photo name de Google
  // caducado) — un intento por sesión (mismo guard que usePhotoRetry, para
  // compartir el tope si la misma parada se ve rota en más de un sitio).
  // Solo tiene sentido para paradas guardadas (savedPlaceId = fila real en
  // BD); un POI externo del buscador no tiene photo_url que reparar, así que
  // solo cae al icono.
  const handlePhotoError = useCallback(() => {
    const placeId = selected?.savedPlaceId
    if (!placeId) {
      setSelected(prev => prev ? { ...prev, photoUrl: null, photoUrls: [] } : prev)
      return
    }
    const guardKey = `tabi:photoretry:${placeId}`
    let alreadyTried = false
    try {
      alreadyTried = !!sessionStorage.getItem(guardKey)
      if (!alreadyTried) sessionStorage.setItem(guardKey, '1')
    } catch { /* sessionStorage no disponible — trata como no intentado */ }

    if (alreadyTried) {
      setSelected(prev => (prev?.savedPlaceId === placeId) ? { ...prev, photoUrl: null, photoUrls: [] } : prev)
      return
    }
    refreshPlacePhoto(placeId, tripId).then(newUrl => {
      setSelected(prev => {
        if (!prev || prev.savedPlaceId !== placeId) return prev
        return newUrl ? { ...prev, photoUrl: newUrl, photoUrls: [newUrl] } : { ...prev, photoUrl: null, photoUrls: [] }
      })
    }).catch(() => {
      setSelected(prev => (prev?.savedPlaceId === placeId) ? { ...prev, photoUrl: null, photoUrls: [] } : prev)
    })
  }, [selected?.savedPlaceId, tripId])
  // Wanderlog-style place-card actions (only for saved places)
  const currency = useCurrency()
  const symbol   = currencySymbol(currency)
  const [visited, setVisited]         = useState(false)
  const [noteEditing, setNoteEditing] = useState(false)
  const [noteVal, setNoteVal]         = useState('')
  // Ronda S — la ficha ya NO tiene su propio mini-editor de coste (bug real:
  // guardaba SIEMPRE is_shared=false/split_count=1/paid_by perdido, ver
  // Diagnóstico #3). El botón "Coste" abre el MISMO ExpenseSheet que
  // PlaceItem, con los valores reales de `livePlace` (fuente única, nunca un
  // espejo local — D18) y los guarda con onPlacePatched (D17/D18) + revert.
  const [expenseSheetOpen, setExpenseSheetOpen] = useState(false)
  const [savingExpense, setSavingExpense]       = useState(false)
  const [foodOpen, setFoodOpen]       = useState(false)
  const [foodCenter, setFoodCenter]   = useState<{ lat: number; lng: number } | null>(null)
  const [guide, setGuide]             = useState('')
  const [guideLoading, setGuideLoading] = useState(false)
  const [guideTopic, setGuideTopic]   = useState<string | null>(null)
  const [detailTab, setDetailTab]     = useState<'about' | 'photos' | 'reviews'>('about')
  const [reviews, setReviews]         = useState<PlaceReview[] | null>(null)
  const [reviewsLoading, setReviewsLoading] = useState(false)
  // Ronda Q (Q3) — "Aspectos destacados": resumen IA de reseñas, cargado
  // DESPUÉS de reviews (lo necesita como input) — null persistente = "no hay
  // resumen" (sin reseñas, sin cuota, o la 037 no está aplicada todavía),
  // distinto de undefined = "aún cargando".
  const [reviewSummary, setReviewSummary]         = useState<string | null | undefined>(undefined)
  const [reviewSummaryLoading, setReviewSummaryLoading] = useState(false)

  // Streamed AI guide: text appears as it's generated (feels instant) + cached server-side.
  const loadGuide = async (topic: string) => {
    if (!selected) return
    setGuideTopic(topic); setGuideLoading(true); setGuide('')
    try {
      // Ronda Q (Q8) — "contexto del lugar precargado ... día si está en el
      // plan": si la parada ya está asignada a un día del itinerario, se lo
      // pasamos al asistente para que pueda ajustar el consejo (p. ej. "mejor
      // hora" cambia según el día de la semana).
      const day = selected.savedPlaceId ? days.find(d => d.places.some(p => p.id === selected.savedPlaceId)) : undefined
      const dayLabel = day
        ? `Día ${day.day_number}${day.date ? ` (${new Date(day.date + 'T00:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })})` : ''}`
        : undefined
      const res = await fetch('/api/place-guide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: selected.name, category: selected.category, address: selected.address, topic, dayLabel }),
      })
      if (!res.ok || !res.body) throw new Error('guide failed')
      const reader = res.body.getReader()
      const dec = new TextDecoder()
      let acc = ''
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        acc += dec.decode(value, { stream: true })
        setGuide(acc)
      }
      if (!acc.trim()) setGuide('No tengo datos fiables de este lugar.')
    } catch { toast.error('No se pudo cargar la guía') }
    finally { setGuideLoading(false) }
  }

  // Sync card-action state when a saved place is selected
  useEffect(() => {
    if (!selected?.savedPlaceId) return
    const sp = places.find(p => p.id === selected.savedPlaceId)
    setVisited(typeof window !== 'undefined' && window.localStorage.getItem(`tabi:visited:${selected.savedPlaceId}`) === '1')
    setNoteEditing(false); setExpenseSheetOpen(false)
    setNoteVal(sp?.notes ?? '')
  }, [selected?.savedPlaceId]) // eslint-disable-line react-hooks/exhaustive-deps

  const toggleVisited = () => {
    const id = selected?.savedPlaceId
    if (!id) return
    setVisited(v => { const n = !v; try { window.localStorage.setItem(`tabi:visited:${id}`, n ? '1' : '0') } catch { /* ignore */ } return n })
  }
  const saveNote = async () => {
    const id = selected?.savedPlaceId
    if (!id) return
    setNoteEditing(false)
    try { await updatePlaceNotes(id, noteVal.trim(), tripId); toast.success('Nota guardada') }
    catch { toast.error('No se pudo guardar la nota') }
  }
  // Ronda S — mismo patrón que PlaceItem.handleSheetSave: patchea `items` en
  // el padre (onPlacePatched, D17/D18) ANTES de escribir, revert con el
  // valor previo si falla. `livePlace` (no `selected`) es la fuente de
  // verdad — mismo motivo que liveStarred/liveDurationMin más arriba.
  const handleSaveExpense = async (cost: number | null, shared: boolean, count: number, paidBy: string | null, splitIds: string[] | null, mode: SplitMode, original: AmountOriginal | null) => {
    const id = selected?.savedPlaceId
    if (!id) return
    setSavingExpense(true)
    const prev = livePlace
      ? { cost: livePlace.cost, is_shared: livePlace.is_shared, split_count: livePlace.split_count, paid_by: livePlace.paid_by, split_member_ids: livePlace.split_member_ids, split_mode: livePlace.split_mode, amount_original: livePlace.amount_original ?? null, currency_original: livePlace.currency_original ?? null }
      : null
    onPlacePatched?.(id, { cost, is_shared: shared, split_count: count, paid_by: paidBy, split_member_ids: splitIds, split_mode: mode, amount_original: original?.amount ?? null, currency_original: original?.currency ?? null })
    try {
      const res = await updatePlaceExpense(id, cost, shared, count, tripId, paidBy, splitIds, mode, originalForWrite(original, savedOriginalOf(livePlace ?? {}, currency) != null))
      // Ronda S4 — la acción DEVUELVE el error (en producción lanzar lo sanitiza).
      if (!res.ok) throw new Error(res.error)
      setExpenseSheetOpen(false)
    } catch (e) {
      if (prev) onPlacePatched?.(id, prev)
      const msg = e instanceof Error ? e.message : 'error desconocido'
      toast.error(`No se pudo guardar el gasto: ${msg}`)
    } finally {
      setSavingExpense(false)
    }
  }
  const [selectedDayId, setSelectedDayId] = useState<string>(days[0]?.id ?? '')
  const [searchOpen, setSearchOpen]       = useState(false)
  // Resultados de la búsqueda que siguen vivos al abrir uno (Ronda S6): nº de
  // sugerencias del overlay y el lugar que se abrió desde ellas (para el pill
  // "‹ Resultados (N)" de la ficha). setState = identidad estable (D17).
  const [searchResultCount, setSearchResultCount] = useState(0)
  const [searchPickedId, setSearchPickedId]       = useState<string | null>(null)
  const handleSearchSelect = useCallback((place: SelectedPlace) => {
    setSearchPickedId(place.googlePlaceId)
    setSelected(place)
  }, [])
  // Dónde cae el lugar al añadirlo desde el mapa: 'near' = tras la parada más
  // cercana (por defecto), 'end' = al final, 'pick' = hueco elegido a mano
  // (pickAfterIndex: -1 = al principio, i = tras days[día].places[i]).
  const [insertMode, setInsertMode]           = useState<'near' | 'end' | 'pick'>('near')
  const [pickAfterIndex, setPickAfterIndex]   = useState(-1)
  const [pickListOpen, setPickListOpen]       = useState(false)
  const [adding, setAdding]               = useState(false)
  const [loadingPoi, setLoadingPoi]       = useState(false)
  const [wishedIds, setWishedIds] = useState<Set<string>>(() => {
    const ids = new Set<string>()
    wishlistPlaces?.forEach(p => { if (p.google_place_id) ids.add(p.google_place_id) })
    return ids
  })
  const [wishing, setWishing]    = useState(false)
  const [showTransit, setShowTransit] = useState(false)
  const [showPhotoSpots, setShowPhotoSpots] = useState(false)
  const [addSpotOpen, setAddSpotOpen] = useState(false)
  const [photoSpotReloadKey, setPhotoSpotReloadKey] = useState(0)
  const [selectedPhotoSpot, setSelectedPhotoSpot] = useState<PhotoSpot | null>(null)
  const [selectedItineraryId, setSelectedItineraryId] = useState<string | null>(null)
  const [directionsDestId, setDirectionsDestId] = useState<string | null>(null)
  const [directionsPath, setDirectionsPath] = useState<{ lat: number; lng: number }[] | null>(null)
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null)

  // Rutas por día ESCALONADAS: antes los N días calculaban sus rutas a la vez
  // al abrir el mapa (ráfaga de Directions + espera). Ahora el día 1 calcula al
  // instante y el resto se activa cada ~1,2s; mientras tanto se pinta la línea
  // recta. Seleccionar un lugar salta la cola y activa su día al momento.
  const [activeRouteDays, setActiveRouteDays] = useState(1)
  useEffect(() => {
    if (activeRouteDays >= days.length) return
    const t = setTimeout(() => setActiveRouteDays(n => n + 1), 1200)
    return () => clearTimeout(t)
  }, [activeRouteDays, days.length])
  const focusedDayIndex = useMemo(() => {
    if (!selectedItineraryId) return -1
    return days.findIndex(d => d.places.some(p => p.id === selectedItineraryId))
  }, [days, selectedItineraryId])
  // Día a resaltar en el mapa: el de la parada seleccionada, o el día activo de
  // los chips. Su ruta se pinta gruesa + halo (estilo Wanderlog) y las demás se
  // atenúan, para que se lea UN recorrido y no spaghetti de 17 días.
  const emphasizedDayIndex = useMemo(() => {
    if (focusedDayIndex >= 0) return focusedDayIndex
    return days.findIndex(d => d.id === selectedDayId)
  }, [focusedDayIndex, days, selectedDayId])
  // "Solo este día" (bloque G): solo se pintan pines y ruta del día activo y el
  // mapa encuadra sus paradas. Estado local de MapPanel (nadie más lo necesita),
  // persistido por viaje. Wishlist y photo spots no se filtran.
  const onlyDayKey = `tabi:mapOnlyDay:${tripId}`
  const [onlyActiveDay, setOnlyActiveDay] = useState(false)
  useEffect(() => {
    try { setOnlyActiveDay(window.localStorage.getItem(onlyDayKey) === '1') } catch { /* sin storage */ }
  }, [onlyDayKey])
  const toggleOnlyActiveDay = useCallback(() => {
    setOnlyActiveDay(v => {
      const next = !v
      try { window.localStorage.setItem(onlyDayKey, next ? '1' : '0') } catch { /* sin storage */ }
      return next
    })
  }, [onlyDayKey])
  const effectiveActiveDayId = (activeDayId && days.some(d => d.id === activeDayId)) ? activeDayId : (days[0]?.id ?? '')
  const isDark = useIsDark()

  const directionsDest = useMemo(() => places.find(p => p.id === directionsDestId) ?? null, [places, directionsDestId])
  const previousPlaceInDay = useMemo(() => {
    if (!directionsDestId) return null
    for (const day of days) {
      const idx = day.places.findIndex(p => p.id === directionsDestId)
      if (idx > 0) return day.places[idx - 1]
      if (idx === 0) return null
    }
    return null
  }, [days, directionsDestId])

  // Geolocation: watch for live updates (best-effort, silent on deny)
  useEffect(() => {
    if (typeof window === 'undefined' || !navigator.geolocation) return
    const watchId = navigator.geolocation.watchPosition(
      pos => setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => {},
      { enableHighAccuracy: true, maximumAge: 15000, timeout: 10000 },
    )
    return () => navigator.geolocation.clearWatch(watchId)
  }, [])

  const wished = selected
    ? (wishedIds.has(selected.googlePlaceId) || (wishlistPlaces?.some(w => w.google_place_id === selected.googlePlaceId) ?? false))
    : false
  // Ronda N (V2b) — mismo cálculo que `wished`, para el botón "Guardar" de la
  // previa. Hoy previewPlace siempre es una parada YA guardada (openPlacePreview
  // solo se llama desde marcadores del itinerario), así que este botón no se ve
  // en la práctica — implementado igualmente para cuando la previa se abra
  // también desde un POI/wishlist sin guardar.
  const previewWished = previewPlace
    ? (wishedIds.has(previewPlace.googlePlaceId) || (wishlistPlaces?.some(w => w.google_place_id === previewPlace.googlePlaceId) ?? false))
    : false
  const [previewWishing, setPreviewWishing] = useState(false)

  useEffect(() => { setWishing(false) }, [selected])
  useEffect(() => { setGalleryIdx(0); setGuide(''); setGuideLoading(false); setDetailTab('about'); setReviews(null); setReviewSummary(undefined); setPhotoLightboxOpen(false) }, [selected?.googlePlaceId])

  // Reseñas de Google: se piden solo al abrir la pestaña (lazy + cuota).
  useEffect(() => {
    if (detailTab !== 'reviews' || reviews !== null || !selected?.googlePlaceId) return
    setReviewsLoading(true)
    import('@/app/actions/placeReviews')
      .then(({ getPlaceReviews }) => getPlaceReviews(selected.googlePlaceId))
      .then(rv => setReviews(rv))
      .catch(() => setReviews([]))
      .finally(() => setReviewsLoading(false))
  }, [detailTab, reviews, selected?.googlePlaceId])

  // Ronda Q (Q3) — "Aspectos destacados": solo una vez que `reviews` ya
  // resolvió (encadenado, lo necesita como input) — mismo placeId guard que
  // arriba para no pedirlo dos veces.
  useEffect(() => {
    if (detailTab !== 'reviews' || reviews === null || reviews.length === 0 || reviewSummary !== undefined || !selected?.googlePlaceId) return
    setReviewSummaryLoading(true)
    const gpid = selected.googlePlaceId
    import('@/app/actions/placeReviews')
      .then(({ getPlaceReviewSummary }) => getPlaceReviewSummary(gpid, reviews))
      .then(s => setReviewSummary(s))
      .catch(() => setReviewSummary(null))
      .finally(() => setReviewSummaryLoading(false))
  }, [detailTab, reviews, reviewSummary, selected?.googlePlaceId])
  useEffect(() => { onPlacePanelOpenChange?.(!!selected) }, [selected, onPlacePanelOpenChange])
  useEffect(() => { onPreviewOpenChange?.(!!previewPlace) }, [previewPlace, onPreviewOpenChange])

  // Ronda P (P4) — "de quién es este toque" en el mapa (ficha rica O previa,
  // lo que esté abierto), para que TripDetailView sepa a qué tarjeta/día
  // aterrizar al volver a Itinerario. Mismo patrón que onPreviewOpenChange.
  const activePlaceId = selected?.savedPlaceId ?? previewPlace?.savedPlaceId ?? null
  const activePlaceDayId = useMemo(
    () => (activePlaceId ? (days.find(d => d.places.some(p => p.id === activePlaceId))?.id ?? null) : null),
    [days, activePlaceId],
  )
  useEffect(() => {
    onActivePlaceChange?.(activePlaceId && activePlaceDayId ? { placeId: activePlaceId, dayId: activePlaceDayId } : null)
  }, [activePlaceId, activePlaceDayId, onActivePlaceChange])
  useEffect(() => { onSearchOpenChange?.(searchOpen) }, [searchOpen, onSearchOpenChange])
  const map            = useMap()
  const placesLib      = useMapsLibrary('places')
  const hasFitBounds   = useRef(false)

  const recenter = useCallback(() => {
    if (!map || !userLocation) return
    map.panTo(userLocation)
    map.setZoom(Math.max(map.getZoom() ?? 14, 15))
  }, [map, userLocation])

  // Al cerrar el overlay de búsqueda, el mapa vuelve de display:none — un
  // contenedor con tamaño 0 mientras estuvo oculto puede dejar tiles grises
  // hasta que se avisa a Google Maps del cambio de tamaño (patrón estándar:
  // disparar 'resize' y reafirmar el centro, que el propio resize puede desplazar).
  const wasSearchOpenRef = useRef(false)
  useEffect(() => {
    if (wasSearchOpenRef.current && !searchOpen && map) {
      const center = map.getCenter()
      google.maps.event.trigger(map, 'resize')
      if (center) map.setCenter(center)
    }
    wasSearchOpenRef.current = searchOpen
  }, [searchOpen, map])

  // Stable callbacks so child components don't see a fresh function reference on every
  // render — DirectionsPanel's useEffect depends on `onRouteComputed`, and an unstable
  // ref was re-firing computeRoute() forever, leaving the UI in "Calculando…" limbo.
  const handleRouteComputed = useCallback((result: { path: { lat: number; lng: number }[] } | null) => {
    setDirectionsPath(result?.path ?? null)
  }, [])

  const handleDirectionsClose = useCallback(() => {
    setDirectionsDestId(null)
    setDirectionsPath(null)
  }, [])

  const closePanel = useCallback(() => {
    setSelected(null)
    setSelectedItineraryId(null)
    onItinerarySelect?.(null)
  }, [onItinerarySelect])

  const handlePhotoSpotClick = useCallback((s: PhotoSpot) => {
    setSelectedPhotoSpot(s)
    if (map && s.lat && s.lng) map.panTo({ lat: s.lat, lng: s.lng })
  }, [map])

  // Clicking a place already in the itinerary opens the rich panel with an
  // instant view from saved data, then enriches it (photo gallery, rating,
  // hours, description) from Google Places — Wanderlog-style.
  const openSavedPlace = useCallback(async (place: Place) => {
    setSelectedItineraryId(place.id)
    onItinerarySelect?.(place.id)
    setGuide(''); setGuideTopic(null) // limpia la guía IA del lugar anterior
    // Solo el pan inicial (sin nudge): setSelected() de abajo siempre dispara
    // el useEffect de `selected`, que hace su propio panTo+zoom+nudge — si
    // este panBy también nudgeara, el pin quedaría con doble desplazamiento
    // (y se va fuera de pantalla). Una sola fuente de verdad para el nudge.
    if (map && place.lat != null && place.lng != null) map.panTo({ lat: place.lat, lng: place.lng })
    setSelected(buildInstantSelectedPlace(place))
    const enrich = await fetchPlaceEnrichment(placesLib, place.google_place_id)
    if (!enrich) return
    setSelected(prev => (prev && prev.savedPlaceId === place.id) ? {
      ...prev,
      photoUrls:     enrich.photoUrls.length ? enrich.photoUrls : prev.photoUrls,
      photoUrl:      enrich.photoUrls[0] ?? prev.photoUrl,
      rating:        enrich.rating ?? prev.rating,
      ratingCount:   enrich.ratingCount ?? prev.ratingCount,
      description:   enrich.description ?? prev.description,
      phone:         enrich.phone,
      website:       enrich.website,
      googleMapsUrl: enrich.googleMapsUrl,
      todayHours:    enrich.todayHours,
    } : prev)
  }, [map, placesLib, onItinerarySelect])

  // Vista previa de un toque (Feature F) — mismo arranque instantáneo +
  // enriquecimiento que openSavedPlace, pero escribe en `previewPlace` en vez
  // de `selected`: nunca abre la ficha rica por su cuenta.
  const openPlacePreview = useCallback(async (place: Place) => {
    setSelectedItineraryId(place.id)
    onItinerarySelect?.(place.id)
    if (map && place.lat != null && place.lng != null) map.panTo({ lat: place.lat, lng: place.lng })
    setPreviewPlace(buildInstantSelectedPlace(place))
    const enrich = await fetchPlaceEnrichment(placesLib, place.google_place_id)
    if (!enrich) return
    setPreviewPlace(prev => (prev && prev.savedPlaceId === place.id) ? {
      ...prev,
      rating:      enrich.rating ?? prev.rating,
      ratingCount: enrich.ratingCount ?? prev.ratingCount,
      todayHours:  enrich.todayHours,
      // Ronda N (V2b) — "Acerca de" 2 líneas en la previa: mismo enriquecimiento
      // que la ficha rica (editorialSummary de Google), sin petición nueva.
      // Cae a la nota de la parada (prev.description, ya la traía
      // buildInstantSelectedPlace) si Google no tiene descripción.
      description: enrich.description ?? prev.description,
    } : prev)
  }, [map, placesLib, onItinerarySelect])

  const closePlacePreview = useCallback(() => setPreviewPlace(null), [])

  // Móvil: primer toque en un marcador de parada guardada → vista previa;
  // "Ficha" (más abajo) o un SEGUNDO toque en ESE MISMO marcador → ficha rica
  // completa. Tocar un marcador DISTINTO (con la previa o la ficha rica ya
  // abiertas) reemplaza el contenido por el de la nueva parada — nunca
  // apila. Desktop no cambia: abre la ficha rica directo, como siempre.
  const handlePlaceClick = useCallback((p: Place) => {
    if (isMobileViewport()) {
      if (previewPlaceRef.current?.savedPlaceId === p.id) {
        setPreviewPlace(null)
        void openSavedPlace(p)
      } else {
        setSelected(null)
        void openPlacePreview(p)
      }
      return
    }
    void openSavedPlace(p)
  }, [openPlacePreview, openSavedPlace])

  // Fit map to all existing places on first load
  useEffect(() => {
    if (!map || hasFitBounds.current) return
    const withCoords = places.filter(p => p.lat != null && p.lng != null)
    if (withCoords.length === 0) return
    hasFitBounds.current = true
    if (withCoords.length === 1) {
      map.panTo({ lat: withCoords[0].lat!, lng: withCoords[0].lng! })
      map.setZoom(15)
      return
    }
    const bounds = new google.maps.LatLngBounds()
    withCoords.forEach(p => bounds.extend({ lat: p.lat!, lng: p.lng! }))
    // Móvil: el day sheet en modo medio cubre ~MEDIO_RATIO de la pantalla —
    // padding inferior extra para que el fitBounds inicial no deje pines
    // tapados detrás del sheet.
    if (isMobileViewport()) {
      const bottom = 60 + Math.round(window.innerHeight * MEDIO_RATIO)
      map.fitBounds(bounds, { top: 60, right: 60, bottom, left: 60 })
    } else {
      map.fitBounds(bounds, 60)
    }
  }, [map, places])

  // Modo "Solo este día": al activarlo o al cambiar de día activo, encuadra las
  // paradas con coordenadas de ese día (1 → panTo + zoom 15; ninguna → no mueve).
  // Depende de los ids, no de `days` (cambia en cada edición), para no
  // re-encuadrar al editar.
  const activeDayPlacesRef = useRef<Place[]>([])
  activeDayPlacesRef.current = days.find(d => d.id === effectiveActiveDayId)?.places ?? []
  useEffect(() => {
    if (!map || !onlyActiveDay) return
    const withCoords = activeDayPlacesRef.current.filter(p => p.lat != null && p.lng != null)
    if (withCoords.length === 0) return
    if (withCoords.length === 1) {
      map.panTo({ lat: withCoords[0].lat!, lng: withCoords[0].lng! })
      map.setZoom(15)
      return
    }
    const bounds = new google.maps.LatLngBounds()
    withCoords.forEach(p => bounds.extend({ lat: p.lat!, lng: p.lng! }))
    const bottom = isMobileViewport() ? 60 + Math.round(window.innerHeight * MEDIO_RATIO) : 60
    map.fitBounds(bounds, { top: 60, right: 60, bottom, left: 60 })
  }, [map, onlyActiveDay, effectiveActiveDayId])

  // Pan to place clicked in itinerary — focusRequest always has a new key, so same place re-triggers
  useEffect(() => {
    if (!map || !focusRequest?.place.lat || !focusRequest?.place.lng) return
    map.setZoom(16)
    void openSavedPlace(focusRequest.place)
  }, [map, focusRequest, openSavedPlace])

  // "Ver ruta" del conector del sheet móvil (Ronda N, V2a) — misma forma que
  // focusRequest (key incremental), abre el DirectionsPanel de siempre.
  useEffect(() => {
    if (!directionsRequest) return
    setDirectionsDestId(directionsRequest.placeId)
  }, [directionsRequest])

  useEffect(() => {
    if (selected && map) {
      map.panTo({ lat: selected.lat, lng: selected.lng })
      map.setZoom(15)
      // On mobile the detail sheet covers part of the screen, so nudge the pin
      // up into the visible top band (positive y pans the center south, which
      // moves the marker upward on screen).
      if (isMobileViewport()) {
        const dy = Math.round(window.innerHeight * MOBILE_PAN_NUDGE_VH)
        window.setTimeout(() => map.panBy(0, dy), 90)
      }
    }
  }, [selected, map])

  const handleWishlistMarkerSelect = useCallback((place: Place) => {
    setSelected({
      googlePlaceId: place.google_place_id ?? `wishlist-${place.id}`,
      name:          place.title,
      address:       place.address ?? '',
      lat:           place.lat!,
      lng:           place.lng!,
      types:         [],
      category:      place.category,
      photoUrl:      place.photo_url,
      photoUrls:     place.photo_url ? [place.photo_url] : [],
      rating:        null,
      ratingCount:   null,
      description:   place.notes,
      phone:         null,
      website:       null,
      googleMapsUrl: null,
    })
  }, [])


  const handleMapClick = useCallback(async (event: MapMouseEvent) => {
    // Vista previa (Feature F): tocar fuera del marcador/tarjeta la descarta
    // — cualquier toque en el mapa base cuenta, sea un POI o fondo vacío.
    if (previewPlaceRef.current) setPreviewPlace(null)
    const placeId = event.detail.placeId
    if (!placeId || !placesLib) return
    event.stop()

    // Ronda P (P6) — mismo sufijo de idioma que fetchPlaceEnrichment, para
    // que un POI cacheado antes de esta ronda (sin `language=es`) no se sirva
    // en inglés — la entrada vieja queda huérfana y expira sola por TTL.
    const cacheKey = `${placeId}:es`
    // Device cache hit → no Place Details / Photos call.
    const cached = cacheGet<PlaceEnrichment>(PLACE_DETAILS_NS, cacheKey)
    if (cached && cached.lat != null && cached.lng != null) {
      setSelected({
        googlePlaceId: placeId,
        name:          cached.name ?? '',
        address:       cached.address ?? '',
        lat:           cached.lat,
        lng:           cached.lng,
        types:         cached.types ?? [],
        category:      categoryFromGoogleTypes(cached.types ?? []),
        photoUrl:      cached.photoUrls[0] ?? null,
        photoUrls:     cached.photoUrls,
        rating:        cached.rating,
        ratingCount:   cached.ratingCount,
        description:   cached.description,
        phone:         cached.phone,
        website:       cached.website,
        googleMapsUrl: cached.googleMapsUrl,
        todayHours:    cached.todayHours,
      })
      return
    }

    setLoadingPoi(true)
    try {
      const place = new placesLib.Place({ id: placeId })
      await place.fetchFields({
        fields: [
          'displayName', 'formattedAddress', 'location', 'types',
          'photos', 'rating', 'userRatingCount', 'regularOpeningHours',
          'editorialSummary', 'internationalPhoneNumber', 'websiteURI', 'googleMapsURI',
        ],
      })
      if (!place.location) return
      const gallery = (place.photos ?? [])
        .slice(0, 8)
        .map(ph => ph.getURI({ maxWidth: 800, maxHeight: 600 }))
        .filter((u): u is string => !!u)
      const lat = place.location.lat()
      const lng = place.location.lng()
      const enrich: PlaceEnrichment = {
        photoUrls:     gallery,
        rating:        place.rating ?? null,
        ratingCount:   place.userRatingCount ?? null,
        description:   place.editorialSummary ?? null,
        phone:         place.internationalPhoneNumber ?? null,
        website:       place.websiteURI ?? null,
        googleMapsUrl: place.googleMapsURI ?? null,
        todayHours:    todayHoursFrom(place.regularOpeningHours),
        name:          place.displayName ?? '',
        address:       place.formattedAddress ?? '',
        lat, lng,
        types:         place.types ?? [],
      }
      cacheSet(PLACE_DETAILS_NS, cacheKey, enrich, PLACE_DETAILS_TTL)
      setSelected({
        googlePlaceId: placeId,
        name:          enrich.name ?? '',
        address:       enrich.address ?? '',
        lat,
        lng,
        types:         enrich.types ?? [],
        category:      categoryFromGoogleTypes(place.types ?? []),
        photoUrl:      gallery[0] ?? null,
        photoUrls:     gallery,
        rating:        enrich.rating,
        ratingCount:   enrich.ratingCount,
        description:   enrich.description,
        phone:         enrich.phone,
        website:       enrich.website,
        googleMapsUrl: enrich.googleMapsUrl,
        todayHours:    enrich.todayHours,
      })
    } catch {
      toast.error('No se pudo obtener información del lugar')
    } finally {
      setLoadingPoi(false)
    }
  }, [placesLib])

  // ⭐ imprescindible — update optimista. Patchea `items` en TripDetailView
  // SÍNCRONO (onPlacePatched) además de la ficha local: mismo bug de fondo
  // que el DurationEditor de la tarjeta (Bug D) — sin esto, el itinerario no
  // ve el cambio hasta que la sincronización en vivo complete su ida y
  // vuelta, y un re-render de la ficha (con la prop `places` vieja) puede
  // pisar el optimismo local.
  const handleToggleStarred = async () => {
    if (!selected?.savedPlaceId) return
    const id = selected.savedPlaceId
    const next = !liveStarred
    setSelected(prev => (prev && prev.savedPlaceId === id) ? { ...prev, starred: next } : prev)
    onPlacePatched?.(id, { starred: next })
    try { await togglePlaceStarred(id, next) }
    catch (e) {
      setSelected(prev => (prev && prev.savedPlaceId === id) ? { ...prev, starred: !next } : prev)
      onPlacePatched?.(id, { starred: !next })
      const msg = e instanceof Error ? e.message : 'error desconocido'
      toast.error(`No se pudo actualizar: ${msg}`)
    }
  }

  // Estancia — mismo patrón optimista + patcheo síncrono de `items` que el ⭐ de arriba.
  const handleDurationChange = async (minutes: number | null) => {
    if (!selected?.savedPlaceId) return
    const id = selected.savedPlaceId
    const prevMin = liveDurationMin, prevSource = liveDurationSource
    const nextSource = minutes == null ? null : 'manual'
    setSelected(prev => (prev && prev.savedPlaceId === id) ? { ...prev, durationMin: minutes, durationSource: nextSource } : prev)
    onPlacePatched?.(id, { duration_min: minutes, duration_source: nextSource })
    try { await updatePlaceDuration(id, tripId, minutes) }
    catch (e) {
      setSelected(prev => (prev && prev.savedPlaceId === id) ? { ...prev, durationMin: prevMin, durationSource: prevSource } : prev)
      onPlacePatched?.(id, { duration_min: prevMin ?? null, duration_source: prevSource ?? null })
      const msg = e instanceof Error ? e.message : 'error desconocido'
      toast.error(`No se pudo actualizar la duración: ${msg}`)
    }
  }

  // Hora fija desde la ficha — mismo patrón que la tarjeta (D18): patchea items
  // en el padre y revierte con el mensaje real si la action devuelve error.
  const handleTimeChange = async (time: string | null) => {
    const id = selected?.savedPlaceId
    if (!id) return
    const prev = livePlace?.start_time ?? null
    onPlacePatched?.(id, { start_time: time })
    const res = await updatePlaceTime(id, tripId, time)
    if (!res.ok) {
      onPlacePatched?.(id, { start_time: prev })
      toast.error(`No se pudo guardar la hora: ${res.error}`)
    }
  }

  const handleWishlist = async () => {
    if (!selected || wished || wishing) return
    setWishing(true)
    try {
      const { id, sort_order } = await addToWishlist({
        tripId,
        title:        selected.name,
        category:     selected.category,
        notes:        selected.description,
        address:      selected.address,
        lat:          selected.lat,
        lng:          selected.lng,
        googlePlaceId: selected.googlePlaceId,
        photoUrl:     selected.photoUrl,
      })
      setWishedIds(prev => new Set(prev).add(selected.googlePlaceId))
      onWishlistAdd?.({
        id,
        trip_id:         tripId,
        trip_day_id:     null,
        title:           selected.name,
        category:        selected.category,
        notes:           selected.description,
        address:         selected.address,
        lat:             selected.lat,
        lng:             selected.lng,
        google_place_id: selected.googlePlaceId,
        photo_url:       selected.photoUrl,
        start_time: null, end_time: null, duration_min: null, duration_source: null,
        cost: null, is_shared: false, split_count: 1, paid_by: null, segment_note: null,
        starred: false, next_mode: null,
        sort_order,
      })
      toast.success(`"${selected.name}" guardado en lista de deseos`)
    } catch {
      toast.error('No se pudo guardar en lista de deseos')
    } finally {
      setWishing(false)
    }
  }

  // Ronda N (V2b) — mismo flujo que handleWishlist, para el botón "Guardar" de
  // la previa (oculto hoy en la práctica, ver comentario de previewWished).
  const handlePreviewWishlist = async () => {
    const p = previewPlace
    if (!p || previewWished || previewWishing) return
    setPreviewWishing(true)
    try {
      const { id, sort_order } = await addToWishlist({
        tripId,
        title:        p.name,
        category:     p.category,
        notes:        p.description,
        address:      p.address,
        lat:          p.lat,
        lng:          p.lng,
        googlePlaceId: p.googlePlaceId,
        photoUrl:     p.photoUrl,
      })
      setWishedIds(prev => new Set(prev).add(p.googlePlaceId))
      onWishlistAdd?.({
        id,
        trip_id:         tripId,
        trip_day_id:     null,
        title:           p.name,
        category:        p.category,
        notes:           p.description,
        address:         p.address,
        lat:             p.lat,
        lng:             p.lng,
        google_place_id: p.googlePlaceId,
        photo_url:       p.photoUrl,
        start_time: null, end_time: null, duration_min: null, duration_source: null,
        cost: null, is_shared: false, split_count: 1, paid_by: null, segment_note: null,
        starred: false, next_mode: null,
        sort_order,
      })
      toast.success(`"${p.name}" guardado en lista de deseos`)
    } catch {
      toast.error('No se pudo guardar en lista de deseos')
    } finally {
      setPreviewWishing(false)
    }
  }

  // Parada más cercana del día elegido para el lugar seleccionado (solo si hay
  // al menos una parada: en un día vacío no hay opciones de posición).
  const dayPlacesForInsert = useMemo(() => days.find(d => d.id === selectedDayId)?.places ?? [], [days, selectedDayId])
  const nearInsertion = useMemo(
    () => (selected && dayPlacesForInsert.length > 0
      ? nearestInsertion(dayPlacesForInsert, { lat: selected.lat, lng: selected.lng })
      : null),
    [selected, dayPlacesForInsert],
  )
  // Al cambiar de lugar o de día se vuelve al valor por defecto.
  useEffect(() => { setInsertMode('near'); setPickListOpen(false) }, [selected?.googlePlaceId, selectedDayId])

  const handleAdd = async () => {
    if (!selected || !selectedDayId) return
    setAdding(true)
    const day     = days.find(d => d.id === selectedDayId)
    const maxSort = day ? Math.max(0, ...day.places.map(p => p.sort_order)) : 0
    // sort_order según la posición elegida (FLOAT8: media entre vecinos).
    const newSort = insertMode === 'near' && nearInsertion ? nearInsertion.sortOrder
      : insertMode === 'pick' && day && day.places.length > 0 ? sortOrderAfter(day.places, Math.min(pickAfterIndex, day.places.length - 1))
      : maxSort + 1
    try {
      const { id } = await createPlace({
        tripId,
        dayId:        selectedDayId,
        title:        selected.name,
        category:     selected.category,
        address:      selected.address,
        lat:          selected.lat,
        lng:          selected.lng,
        googlePlaceId: selected.googlePlaceId,
        photoUrl:     selected.photoUrl ?? undefined,
        maxSortOrder: maxSort,
        sortOrder:    newSort,
      })
      // XP/insignias/plantilla fuera del camino crítico (sin esperar).
      afterPlaceCreated(tripId).catch(() => {})
      onPlaceAdded(selectedDayId, {
        id,
        trip_id:         tripId,
        trip_day_id:     selectedDayId,
        title:           selected.name,
        category:        selected.category,
        address:         selected.address,
        lat:             selected.lat,
        lng:             selected.lng,
        google_place_id: selected.googlePlaceId,
        photo_url:       selected.photoUrl,
        notes: null, start_time: null, end_time: null,
        duration_min: null, duration_source: null, cost: null,
        is_shared: false, split_count: 1, paid_by: null, segment_note: null,
        starred: false, next_mode: null,
        sort_order: newSort,
      })
      toast.success(`"${selected.name}" añadido al día ${days.findIndex(d => d.id === selectedDayId) + 1}`)
      setSelected(null)
      // Imputación de estancia en segundo plano (mapa/búsqueda) — sin await,
      // la sincronización en vivo parchea duration_min/source al terminar.
      import('@/app/actions/places').then(({ estimateDurationForPlace }) =>
        estimateDurationForPlace(id, tripId)
      ).catch(() => { /* best-effort */ })
    } catch {
      toast.error('No se pudo añadir el lugar')
    } finally {
      setAdding(false)
    }
  }

  const center = defaultCenter ?? { lat: 40.4168, lng: -3.7038 }

  // Prev/next navigation through the selected place's day (saved places only).
  const navList = useMemo(() => {
    const id = selected?.savedPlaceId
    if (!id) return [] as Place[]
    const day = days.find(d => d.places.some(p => p.id === id))
    return (day?.places ?? []).filter(p => p.lat != null && p.lng != null)
  }, [days, selected?.savedPlaceId])
  const navIdx = useMemo(
    () => navList.findIndex(p => p.id === selected?.savedPlaceId),
    [navList, selected?.savedPlaceId],
  )
  const hasNav  = navList.length > 1 && navIdx >= 0
  const goPrev  = navIdx > 0 ? () => openSavedPlace(navList[navIdx - 1]) : undefined
  const goNext  = navIdx >= 0 && navIdx < navList.length - 1 ? () => openSavedPlace(navList[navIdx + 1]) : undefined

  // Ronda P (P3) — mismo patrón que arriba (navList/goPrev/goNext), pero para
  // la previa: flechas ‹ › + swipe horizontal cambian de parada dentro del
  // día que contiene la parada en previa (equivalente a "el día activo": una
  // previa solo se abre tocando un pin de ESE día). Sin wrap — en el primer/
  // último lugar el hueco correspondiente queda sin callback (undefined).
  const previewNavList = useMemo(() => {
    const id = previewPlace?.savedPlaceId
    if (!id) return [] as Place[]
    const day = days.find(d => d.places.some(p => p.id === id))
    return (day?.places ?? []).filter(p => p.lat != null && p.lng != null)
  }, [days, previewPlace?.savedPlaceId])
  const previewNavIdx = useMemo(
    () => previewNavList.findIndex(p => p.id === previewPlace?.savedPlaceId),
    [previewNavList, previewPlace?.savedPlaceId],
  )
  const previewHasNav = previewNavList.length > 1 && previewNavIdx >= 0
  const previewGoPrev = previewNavIdx > 0 ? () => openPlacePreview(previewNavList[previewNavIdx - 1]) : undefined
  const previewGoNext = previewNavIdx >= 0 && previewNavIdx < previewNavList.length - 1 ? () => openPlacePreview(previewNavList[previewNavIdx + 1]) : undefined
  // Ronda Q (Q2) — datos mínimos de la vecina para el "asomo" del carrusel
  // (ver PreviewPeek en PlacePreviewCard): solo foto + categoría, nunca el
  // Place completo.
  const previewPrevPeek = previewNavIdx > 0
    ? { photoUrl: previewNavList[previewNavIdx - 1].photo_url, category: previewNavList[previewNavIdx - 1].category }
    : null
  const previewNextPeek = previewNavIdx >= 0 && previewNavIdx < previewNavList.length - 1
    ? { photoUrl: previewNavList[previewNavIdx + 1].photo_url, category: previewNavList[previewNavIdx + 1].category }
    : null

  return (
    <div className="relative flex flex-col w-full h-full overflow-hidden border-l border-ink/[0.08] md:rounded-none rounded-2xl">
      {/* Search bar — sits below the device status bar (safe-area), narrows on
            desktop when the side panel is open. Móvil: botón con pinta de
            input que abre el overlay a pantalla completa (evita el congelado
            del teclado nativo con el mapa fullscreen detrás). Escritorio:
            input inline con dropdown propio debajo, estilo Wanderlog — el
            mapa nunca se oculta ni hay overlay de por medio. */}
      <div
        className={cn(
          'absolute left-3 z-10 transition-all duration-300',
          selected ? 'right-3 md:right-[328px]' : 'right-3',
        )}
        style={{ top: 'calc(var(--tabi-safe-top, 0px) + 0.75rem)' }}
      >
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          className="md:hidden relative w-full text-left pl-9 pr-3 py-3 bg-surface/95 backdrop-blur-sm border border-ink/10 rounded-xl text-sm text-ink-faint shadow-card hover:border-brand-400/30 transition-colors"
        >
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint pointer-events-none" />
          Buscar restaurante, atracción, hotel…
        </button>
        <DesktopSearchBar onSelect={handleSearchSelect} onResultsChange={setSearchResultCount} className="hidden md:block" />
      </div>

      <SearchOverlay
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelect={handleSearchSelect}
        onResultsChange={setSearchResultCount}
      />

      {/* Pill "‹ Resultados (N)": la lista de la búsqueda sigue viva al abrir
          un resultado; este botón reabre el overlay (móvil). En escritorio el
          dropdown recuerda los resultados al volver a enfocar el input. */}
      {/* "Solo este día" (bloque G): pill coral claro cuando está activo. En
          escritorio, con el modo encendido, un selector elige el día. */}
      {days.length > 1 && !searchOpen && (
        <div
          className="absolute left-3 z-20 flex items-center gap-2"
          style={{ top: 'calc(var(--tabi-safe-top, 0px) + 4.25rem)' }}
        >
          <button
            type="button"
            onClick={toggleOnlyActiveDay}
            aria-pressed={onlyActiveDay}
            className={cn(
              'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border shadow-card text-[12px] font-semibold transition-colors',
              onlyActiveDay ? 'bg-brand-50 border-brand-400/40 text-brand-500' : 'bg-surface border-ink/10 text-ink-muted hover:text-ink',
            )}
          >
            <Layers size={13} />
            Solo este día
          </button>
          {onlyActiveDay && onActiveDayChange && (
            <select
              value={effectiveActiveDayId}
              onChange={e => onActiveDayChange(e.target.value)}
              aria-label="Día mostrado"
              className="hidden md:block appearance-none px-3 py-1.5 rounded-full bg-surface border border-ink/10 shadow-card text-[12px] font-semibold text-ink focus:outline-none"
            >
              {days.map(d => <option key={d.id} value={d.id}>Día {d.day_number}</option>)}
            </select>
          )}
        </div>
      )}

      {selected && !selected.savedPlaceId && selected.googlePlaceId === searchPickedId && searchResultCount > 0 && !searchOpen && (
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          className="md:hidden absolute left-3 z-20 inline-flex items-center gap-1 pl-2 pr-3 py-1.5 rounded-full bg-surface border border-ink/10 shadow-card text-[12px] font-semibold text-ink"
          style={{ top: 'calc(var(--tabi-safe-top, 0px) + 7.5rem)' }}
        >
          <ChevronLeft size={14} />
          Resultados ({searchResultCount})
        </button>
      )}

      {/* Mitigación congelado (móvil, APK con Keyboard.resize:'native' hasta
          recompilar): con el overlay de búsqueda abierto, TODO este chrome
          (mapa + paneles flotantes) pasa a display:none — a diferencia de
          visibility:hidden, esto lo saca del layout, así el resize del
          WebView al abrir el teclado no tiene que relayoutear el mapa (hasta
          17 DayRouteLayer con polilíneas) ni el resto. El <Map> de vis.gl NO
          se desmonta (solo su wrapper), para no perder su estado/instancia.
          OJO: el wrapper NECESITA altura (h-full, como la tenía el Map cuando
          era hijo directo del root) — sin clases de tamaño su altura era
          auto=0 y el mapa (h-full) quedaba invisible en toda la app. */}
      <div className="h-full min-h-0" style={{ display: searchOpen ? 'none' : undefined }}>
      {/* POI loading pill */}
      <AnimatePresence>
        {loadingPoi && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="absolute top-[120px] left-1/2 -translate-x-1/2 z-10 bg-surface/90 backdrop-blur-sm px-3 py-1.5 rounded-full shadow-card border border-ink/10 flex items-center gap-2 whitespace-nowrap"
          >
            <span className="w-3 h-3 rounded-full border-2 border-brand-400/30 border-t-brand-400 animate-spin" />
            <span className="text-xs text-ink-muted">Cargando lugar…</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Map */}
      <Map
        key={isDark ? 'dark' : 'light'}
        mapId={
          isDark
            ? (process.env.NEXT_PUBLIC_GOOGLE_MAP_ID_DARK ?? 'DEMO_MAP_ID')
            : (process.env.NEXT_PUBLIC_GOOGLE_MAP_ID_LIGHT ?? 'DEMO_MAP_ID')
        }
        colorScheme={isDark ? 'DARK' : 'LIGHT'}
        defaultCenter={center}
        defaultZoom={12}
        gestureHandling="greedy"
        disableDefaultUI={false}
        mapTypeControl={false}
        streetViewControl={false}
        fullscreenControl={false}
        className="w-full h-full"
        style={{ width: '100%', height: '100%' }}
        onClick={handleMapClick}
      >
        {days.map((day, i) => (onlyActiveDay && day.id !== effectiveActiveDayId) ? null : (
          <DayRouteLayer
            key={day.id}
            dayIndex={i}
            active={i < activeRouteDays || i === focusedDayIndex || onlyActiveDay}
            emphasized={emphasizedDayIndex < 0 || i === emphasizedDayIndex}
            places={day.places}
            segmentModes={segmentModes}
            tripId={tripId}
            onDurationsComputed={onDurationsComputed}
            onTransitStepsComputed={onTransitStepsComputed}
            selectedPlaceId={selectedItineraryId}
            onPlaceClick={handlePlaceClick}
          />
        ))}
        {showTransit && <TransitOverlay />}
        {showPhotoSpots && (
          <PhotoSpotLayer
            key={photoSpotReloadKey}
            onSpotClick={handlePhotoSpotClick}
            selectedId={selectedPhotoSpot?.id}
          />
        )}
        {directionsPath && directionsPath.length >= 2 && <HighlightedRoute path={directionsPath} />}
        {userLocation && <UserLocationMarker location={userLocation} />}
        {wishlistPlaces?.filter(p => p.lat && p.lng).map(p => (
          <WishlistMarker key={p.id} place={p} onSelect={handleWishlistMarkerSelect} />
        ))}
        {selected && (
          <SelectedMarker lat={selected.lat} lng={selected.lng} name={selected.name} />
        )}
      </Map>

      {/* ── Directions panel + highlighted polyline ────────────────────── */}
      <DirectionsPanel
        tripId={tripId}
        destination={directionsDest}
        previousPlace={previousPlaceInDay}
        userLocation={userLocation}
        onClose={handleDirectionsClose}
        onRouteComputed={handleRouteComputed}
      />

      {/* ── Vista previa de un toque (móvil, Feature F) ──────────────────
            z-30: por encima del day sheet colapsado y de la ficha rica
            (ambos z-20), por debajo del portal de DirectionsPanel (z-[70]) —
            nunca se solapan porque abrir direcciones cierra la previa. */}
      <PlacePreviewCard
        place={previewPlace}
        dwellMin={previewDwellMin}
        closed={!!(previewPlace?.savedPlaceId && closedPlaceIds?.has(previewPlace.savedPlaceId))}
        permanentlyClosed={!!(previewPlace?.savedPlaceId && permanentlyClosedIds?.has(previewPlace.savedPlaceId))}
        visited={previewVisited}
        onToggleVisited={togglePreviewVisited}
        wished={previewWished}
        onSave={handlePreviewWishlist}
        saving={previewWishing}
        canEdit={canEdit}
        hasNav={previewHasNav}
        onPrev={previewGoPrev}
        onNext={previewGoNext}
        prevPeek={previewPrevPeek}
        nextPeek={previewNextPeek}
        onDismiss={closePlacePreview}
        onOpenFicha={() => {
          const raw = previewPlace?.savedPlaceId ? places.find(p => p.id === previewPlace.savedPlaceId) : undefined
          setPreviewPlace(null)
          if (raw) void openSavedPlace(raw)
        }}
      />

      {/* Ronda Q (Q7) — lightbox de fotos a pantalla completa (portal a body,
          z-[80] > DirectionsPanel z-[70]). */}
      {photoLightboxOpen && selected && selected.photoUrls.length > 0 && (
        <PhotoLightbox
          photos={selected.photoUrls}
          index={Math.min(galleryIdx, selected.photoUrls.length - 1)}
          onIndexChange={setGalleryIdx}
          onClose={() => setPhotoLightboxOpen(false)}
        />
      )}

      {/* ── Floating action cluster (bottom-right) ───────────────────────
            Sits above the mobile "Lugares del día" sheet (peek = 168px,
            sheet bottom = 64px) so it stays tappable; on desktop where the
            sheet doesn't render, drops back to a standard bottom-4. */}
      <div className="absolute bottom-[244px] md:bottom-4 right-4 z-10 flex flex-col items-end gap-2">
        {userLocation && (
          <button
            onClick={recenter}
            title="Centrar en mi ubicación"
            aria-label="Centrar en mi ubicación"
            className="w-10 h-10 flex items-center justify-center rounded-full shadow-card border bg-surface text-ink-muted border-ink/[0.10] hover:text-brand-400 transition-colors"
          >
            <Crosshair size={15} />
          </button>
        )}
        {showPhotoSpots && userLocation && (
          <button
            onClick={() => setAddSpotOpen(true)}
            title="Añadir photo spot en tu ubicación"
            className="flex items-center gap-1.5 px-3 py-2 rounded-full text-[12px] font-semibold shadow-card border bg-violet-500 text-white border-violet-500 hover:bg-violet-600 transition-colors"
          >
            <Plus size={13} />
            Añadir spot
          </button>
        )}
        <button
          onClick={() => setShowPhotoSpots(v => !v)}
          title={showPhotoSpots ? 'Ocultar photo spots' : 'Mostrar photo spots de la comunidad'}
          className={cn(
            'flex items-center gap-1.5 px-3 py-2 rounded-full text-[12px] font-medium shadow-card border transition-colors',
            showPhotoSpots
              ? 'bg-violet-500 text-white border-violet-500 hover:bg-violet-600'
              : 'bg-surface text-ink-muted border-ink/[0.10] hover:text-ink',
          )}
        >
          <Camera size={13} />
          Photo spots
        </button>
        <button
          onClick={() => setShowTransit(v => !v)}
          title={showTransit ? 'Ocultar transporte público' : 'Mostrar transporte público'}
          className={cn(
            'flex items-center gap-1.5 px-3 py-2 rounded-full text-[12px] font-medium shadow-card border transition-colors',
            showTransit
              ? 'bg-brand-400 text-white border-brand-400 hover:bg-brand-500'
              : 'bg-surface text-ink-muted border-ink/[0.10] hover:text-ink',
          )}
        >
          <Bus size={13} />
          Transporte
        </button>
        <button
          onClick={() => {
            const c = map?.getCenter()
            const center = c ? { lat: c.lat(), lng: c.lng() } : defaultCenter ?? null
            if (!center) { toast('Mueve el mapa a una zona primero'); return }
            setFoodCenter(center); setFoodOpen(true)
          }}
          title="Restaurantes mejor valorados cerca del centro del mapa"
          className="flex items-center gap-1.5 px-3 py-2 rounded-full text-[12px] font-semibold shadow-card border bg-orange-500 text-white border-orange-500 hover:bg-orange-600 transition-colors"
        >
          <Utensils size={13} />
          Comer cerca
        </button>
      </div>

      <NearbyFoodSheet
        open={foodOpen}
        center={foodCenter}
        days={days}
        tripId={tripId}
        onClose={() => setFoodOpen(false)}
        onAdded={(dayId, place) => onPlaceAdded(dayId, place)}
      />

      <PhotoSpotCard spot={selectedPhotoSpot} onClose={() => setSelectedPhotoSpot(null)} />
      <AddPhotoSpotModal
        open={addSpotOpen}
        location={userLocation}
        onClose={() => setAddSpotOpen(false)}
        onCreated={() => setPhotoSpotReloadKey(k => k + 1)}
      />

      {/* Ronda S — botón "Coste" de la ficha: mismo editor que PlaceItem, con
          los valores vivos de `livePlace` (nunca un espejo local, D18). */}
      {selected?.savedPlaceId && (
        <ExpenseSheet
          open={expenseSheetOpen}
          placeTitle={selected.name}
          initialCost={livePlace?.cost ?? null}
          initialSplitCount={livePlace?.split_count ?? 1}
          saving={savingExpense}
          onClose={() => setExpenseSheetOpen(false)}
          onSave={handleSaveExpense}
          tripId={tripId}
          initialOriginal={livePlace ? savedOriginalOf(livePlace, currency) : null}
          paidBy={livePlace?.paid_by}
          ownerId={ownerId}
          members={members}
          viewerId={viewerId}
          initialSplitMemberIds={livePlace?.split_member_ids}
          initialSplitMode={livePlace ? splitModeOf(livePlace) : 'personal'}
        />
      )}

      {/* ── Rich detail panel (mobile: centered card · desktop: right side rail) ──── */}
      <AnimatePresence>
        {selected && (
          <motion.div
            initial={{ opacity: 0, y: -8, x: 0 }}
            animate={{ opacity: 1, y: 0,  x: 0 }}
            exit={{ opacity: 0, y: -8, x: 0 }}
            transition={{ duration: 0.24, ease: [0.23, 1, 0.32, 1] }}
            data-tabi-version="rich-panel-v4"
            className="tabi-rich-panel absolute z-20 bg-surface shadow-modal flex flex-col overflow-hidden rounded-t-3xl border-t border-ink/10 md:rounded-none md:border-t-0 md:border-l md:border-l-ink/[0.06]"
            style={{
              top: 'var(--tabi-panel-top, auto)',
              left: 'var(--tabi-panel-left, 0px)',
              right: 'var(--tabi-panel-right, 0px)',
              bottom: 'var(--tabi-panel-bottom, 64px)',
            }}
          >
            {/* Mobile handle + prev/next navigation through the day */}
            <div className="md:hidden flex-shrink-0 flex items-center justify-between gap-2 px-2 pt-1.5 pb-1">
              {hasNav ? (
                <button
                  onClick={goPrev}
                  disabled={!goPrev}
                  className="w-9 h-9 flex items-center justify-center rounded-full text-ink-muted disabled:opacity-25 active:bg-ink/[0.05] transition-colors"
                  aria-label="Lugar anterior"
                >
                  <ChevronLeft size={20} />
                </button>
              ) : <span className="w-9" />}

              <button onClick={closePanel} className="flex-1 flex flex-col items-center gap-1 py-1" aria-label="Cerrar">
                <div className="w-10 h-1 rounded-full bg-ink/20" />
                {hasNav && (
                  <span className="text-[10px] font-semibold text-ink-faint tabular-nums">{navIdx + 1} / {navList.length}</span>
                )}
              </button>

              <div className="flex items-center gap-0.5">
                <button
                  onClick={() => {
                    if (!map || !selected) return
                    map.setZoom(Math.max(map.getZoom() ?? 15, 17))
                    map.setCenter({ lat: selected.lat, lng: selected.lng })
                    // En móvil el panel tapa la mitad inferior: sube el lugar a la
                    // zona visible del mapa (por encima del panel). setCenter es
                    // instantáneo, así que panBy parte del centro ya fijado.
                    if (isMobileViewport()) {
                      map.panBy(0, Math.round(window.innerHeight * MOBILE_PAN_NUDGE_VH))
                    }
                  }}
                  className="w-9 h-9 flex items-center justify-center rounded-full text-ink-muted active:bg-ink/[0.05] transition-colors"
                  aria-label="Acercar a este lugar en el mapa"
                  title="Acercar en el mapa"
                >
                  <ZoomIn size={18} />
                </button>
                {hasNav ? (
                  <button
                    onClick={goNext}
                    disabled={!goNext}
                    className="w-9 h-9 flex items-center justify-center rounded-full text-ink-muted disabled:opacity-25 active:bg-ink/[0.05] transition-colors"
                    aria-label="Siguiente lugar"
                  >
                    <ChevronRight size={20} />
                  </button>
                ) : <span className="w-9" />}
              </div>
            </div>

            {/* Pestañas: Acerca de / Fotos + acciones (guardar / cerrar) */}
            <div className="flex-shrink-0 flex items-center gap-4 px-4 border-b border-ink/[0.07]">
              {([['about', 'Acerca de'], ['photos', 'Fotos'], ['reviews', 'Reseñas']] as const).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setDetailTab(id)}
                  className={cn(
                    'relative py-2.5 text-[13px] font-semibold transition-colors',
                    detailTab === id ? 'text-ink' : 'text-ink-faint hover:text-ink-muted',
                  )}
                >
                  {label}
                  {detailTab === id && <span className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-brand-400" />}
                </button>
              ))}
              <div className="ml-auto flex items-center gap-1">
                {canEdit && selected.savedPlaceId && (
                  <button
                    onClick={handleToggleStarred}
                    title={liveStarred ? 'Quitar de imprescindibles' : 'Marcar como imprescindible'}
                    className={cn(
                      'w-8 h-8 rounded-full flex items-center justify-center transition-colors',
                      liveStarred ? 'text-amber-500' : 'text-ink-faint hover:text-amber-500 hover:bg-amber-500/10',
                    )}
                  >
                    <Star size={15} className={cn(liveStarred && 'fill-amber-500')} />
                  </button>
                )}
                {!canEdit && selected.savedPlaceId && liveStarred && (
                  <span className="w-8 h-8 flex items-center justify-center text-amber-500" title="Imprescindible ⭐">
                    <Star size={15} className="fill-amber-500" />
                  </span>
                )}
                {canEdit && !selected.saved && (
                  <button
                    onClick={handleWishlist}
                    disabled={wishing}
                    title={wished ? 'Guardado en lista de deseos' : 'Guardar en lista de deseos'}
                    className={cn(
                      'w-8 h-8 rounded-full flex items-center justify-center transition-colors',
                      wished ? 'text-brand-400 bg-brand-50' : 'text-ink-faint hover:text-brand-400 hover:bg-brand-50',
                    )}
                  >
                    {wishing
                      ? <span className="w-3 h-3 rounded-full border-2 border-brand-400/30 border-t-brand-400 animate-spin" />
                      : <Heart size={15} className={cn(wished && 'fill-brand-400')} />}
                  </button>
                )}
                <button onClick={closePanel} className="w-8 h-8 flex items-center justify-center text-ink-faint hover:text-ink rounded-full transition-colors" aria-label="Cerrar">
                  <X size={17} />
                </button>
              </div>
            </div>

            {/* Fotos: la galería solo se muestra en la pestaña Fotos */}
            {detailTab === 'photos' && (
            <motion.div
              className="relative flex-shrink-0"
              drag={hasNav ? 'x' : false}
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.4}
              onDragEnd={(_, info) => {
                if (info.offset.x < -60 && goNext) goNext()
                else if (info.offset.x > 60 && goPrev) goPrev()
              }}
            >
            {/* Photo header + gallery — Ronda P (P5): stopPropagation en fase
                de captura para que tocar/arrastrar la foto o la tira de
                miniaturas NUNCA llegue al drag="x" del contenedor padre (que
                cambia de PARADA, no de foto) — el usuario reportaba que
                deslizar las fotos saltaba a la siguiente parada. */}
            <div
              className="relative flex-shrink-0"
              onPointerDownCapture={e => e.stopPropagation()}
            >
              {selected.photoUrl ? (
                <>
                  {/* En la pestaña Fotos la galería es protagonista: alta en vh
                      (escala con la pantalla) — el h-28 era herencia de cuando
                      la foto solo coronaba la ficha. */}
                  {/* Ronda Q (Q7) — tocar la foto abre el lightbox a pantalla
                      completa (botón, no <img> suelto, para foco/teclado). */}
                  <button
                    type="button"
                    onClick={() => setPhotoLightboxOpen(true)}
                    aria-label="Ver foto a pantalla completa"
                    className="relative block w-full h-[28vh] md:h-72"
                  >
                    <img
                      src={selected.photoUrls[galleryIdx] ?? selected.photoUrl}
                      alt={selected.name}
                      className="w-full h-full object-cover"
                      onError={handlePhotoError}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-surface/85 via-transparent to-black/15" />
                    {/* Photo counter */}
                    {selected.photoUrls.length > 1 && (
                      <span className="absolute bottom-2 left-3 text-[10.5px] font-semibold text-white/90 bg-ink/45 backdrop-blur-sm px-2 py-0.5 rounded-full tabular-nums">
                        {galleryIdx + 1} / {selected.photoUrls.length}
                      </span>
                    )}
                  </button>
                  {/* Thumbnail strip */}
                  {selected.photoUrls.length > 1 && (
                    <div className="flex gap-1.5 overflow-x-auto px-3 py-2 bg-surface scrollbar-none">
                      {selected.photoUrls.map((url, i) => (
                        <button
                          key={url + i}
                          onClick={() => setGalleryIdx(i)}
                          className={cn(
                            'flex-shrink-0 w-14 h-14 rounded-lg overflow-hidden transition-all duration-150',
                            i === galleryIdx ? 'ring-2 ring-brand-400 ring-offset-1 ring-offset-surface' : 'opacity-70 hover:opacity-100',
                          )}
                        >
                          <img src={url} alt="" className="w-full h-full object-cover" loading="lazy" />
                        </button>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="flex items-center justify-between px-4 pt-4 pb-2">
                  <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center', CATEGORY_CONFIG[selected.category].bg)}>
                    {(() => { const Icon = CATEGORY_CONFIG[selected.category].icon; return <Icon size={18} className={CATEGORY_CONFIG[selected.category].text} /> })()}
                  </div>
                  <div className="flex items-center gap-1">
                    {canEdit && !selected.saved && (
                      <button
                        onClick={handleWishlist}
                        disabled={wishing}
                        title={wished ? 'Guardado en lista de deseos' : 'Guardar en lista de deseos'}
                        className={cn(
                          'w-7 h-7 rounded-full flex items-center justify-center transition-colors',
                          wished ? 'text-brand-400 bg-brand-50' : 'text-ink-faint hover:text-brand-400 hover:bg-brand-50',
                        )}
                      >
                        {wishing
                          ? <span className="w-3 h-3 rounded-full border-2 border-brand-400/30 border-t-brand-400 animate-spin" />
                          : <Heart size={14} className={cn(wished && 'fill-brand-400')} />
                        }
                      </button>
                    )}
                    <button
                      onClick={closePanel}
                      className="p-1.5 text-ink-faint hover:text-ink rounded-lg transition-colors"
                    >
                      <X size={16} />
                    </button>
                  </div>
                </div>
              )}
            </div>
            </motion.div>
            )}

            {/* Contenido — pestaña "Acerca de" */}
            {detailTab === 'about' && (
            <div className="flex-1 overflow-y-auto px-4 pb-4">
              {/* Header: nombre + miniatura (abre la pestaña Fotos) */}
              <div className="flex items-start gap-2.5 mt-3 mb-2">
                <h3 className="flex-1 min-w-0 font-display font-semibold text-ink text-base leading-snug">{selected.name}</h3>
                {selected.photoUrl ? (
                  <button onClick={() => setDetailTab('photos')} className="flex-shrink-0 w-14 h-14 rounded-xl overflow-hidden ring-1 ring-ink/[0.06]" aria-label="Ver fotos">
                    <img src={selected.photoUrl} alt="" className="w-full h-full object-cover" />
                  </button>
                ) : (
                  <div className={cn('flex-shrink-0 w-14 h-14 rounded-xl flex items-center justify-center', CATEGORY_CONFIG[selected.category].bg)}>
                    {(() => { const Icon = CATEGORY_CONFIG[selected.category].icon; return <Icon size={20} className={CATEGORY_CONFIG[selected.category].text} /> })()}
                  </div>
                )}
              </div>
              {/* Category + rating */}
              <div className="flex items-center gap-2 mt-3 mb-1.5 flex-wrap">
                {(() => {
                  const cfg  = CATEGORY_CONFIG[selected.category]
                  const Icon = cfg.icon
                  return (
                    <span className={cn('inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full', cfg.bg, cfg.text)}>
                      <Icon size={10} />{cfg.label}
                    </span>
                  )
                })()}
                {selected.rating != null && (
                  <span className="inline-flex items-center gap-1 text-xs text-amber-500 font-medium">
                    <Star size={10} fill="currentColor" />
                    {selected.rating.toFixed(1)}
                    {selected.ratingCount != null && (
                      <span className="text-ink-faint font-normal">({selected.ratingCount.toLocaleString('es-ES')})</span>
                    )}
                  </span>
                )}
              </div>

              {/* Ronda Q (Q5) — reacciones visibles: solo tiene sentido para
                  una parada ya guardada (place_votes referencia places.id) y
                  si la migración 028 está aplicada y hay sesión. Opinar no
                  muta el plan (D6) — visible también sin canEdit. */}
              {selected.savedPlaceId && social?.available && onVote && (
                <div className="mb-1.5">
                  <ReactionRow
                    summary={social.votes[selected.savedPlaceId]}
                    onVote={value => onVote(selected.savedPlaceId!, value)}
                  />
                </div>
              )}

              {/* Aviso de cerrado: rojo permanente / ámbar ese día (solo paradas del itinerario) */}
              {selected.savedPlaceId && permanentlyClosedIds?.has(selected.savedPlaceId) ? (
                <span className="inline-flex w-fit items-center gap-1 mt-1 mb-0.5 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400">
                  <AlertTriangle size={11} strokeWidth={2.5} /> Cerrado permanentemente
                </span>
              ) : selected.savedPlaceId && closedPlaceIds?.has(selected.savedPlaceId) ? (
                <span className="inline-flex w-fit items-center gap-1 mt-1 mb-0.5 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  <AlertTriangle size={11} strokeWidth={2.5} /> Suele cerrar este día
                </span>
              ) : null}

              {/* Address */}
              {selected.address && (
                <p className="flex items-start gap-2 text-xs text-ink-muted mt-1 mb-1.5">
                  <MapPin size={12} className="text-ink-faint flex-shrink-0 mt-0.5" />
                  <span className="line-clamp-2">{selected.address}</span>
                </p>
              )}

              {/* Today's hours */}
              {selected.todayHours && (
                <p className="flex items-center gap-1.5 text-xs text-ink-muted mb-3">
                  <Clock size={12} className="text-ink-faint flex-shrink-0" />
                  <span>{selected.todayHours}</span>
                </p>
              )}

              {/* Estancia — solo para paradas guardadas del itinerario (default
                  de categoría si no hay edición manual). Misma cadena de
                  resolución que la tarjeta del itinerario (effectiveDwellMin). */}
              {selected.saved && selected.savedPlaceId && (() => {
                const dwellMin      = effectiveDwellMin({ title: selected.name, category: selected.category, duration_min: liveDurationMin })
                const isManualDwell = liveDurationSource === 'manual'
                // Ronda Q (Q6) — "frase social": solo cuando el dato de estancia es
                // REAL (IA o el propio dueño lo puso a mano), nunca para el default
                // silencioso de categoría (effectiveDwellMin siempre resuelve a algo,
                // ver su comentario) — ahí seguimos con el número pelado de siempre.
                const hasRealDwellSource = liveDurationSource === 'manual' || liveDurationSource === 'ai'
                return (
                  <p className="flex items-center gap-1.5 text-xs text-ink-muted mb-3">
                    <DurationEditor
                      value={liveDurationMin}
                      onChange={handleDurationChange}
                      trigger={({ onClick }) => (
                        <button
                          onClick={onClick}
                          disabled={!canEdit}
                          className={cn(
                            'inline-flex items-center gap-1.5 text-left transition-colors',
                            canEdit ? 'hover:text-brand-400' : 'pointer-events-none',
                            isManualDwell ? 'text-ink-muted font-medium' : 'text-ink-faint',
                          )}
                          title={canEdit ? 'Duración de la visita — toca para cambiarla' : 'Duración de la visita'}
                        >
                          <Timer size={12} className="flex-shrink-0" />
                          {hasRealDwellSource
                            ? `La gente suele pasar ${isManualDwell ? '' : '~'}${fmtDur(dwellMin)} aquí`
                            : `~${fmtDur(dwellMin)}`}
                        </button>
                      )}
                    />
                    {/* Hora fija (el cronograma la usa como ancla) — solo paradas guardadas. */}
                    {livePlace && (canEdit ? (
                      <TimeEditor
                        value={livePlace.start_time}
                        onChange={handleTimeChange}
                        trigger={({ onClick }) => (
                          <button
                            onClick={onClick}
                            className={cn('inline-flex items-center gap-1 transition-colors hover:text-brand-400', livePlace.start_time ? 'text-ink-muted font-medium' : 'text-ink-faint')}
                            title="Hora fija de la parada"
                          >
                            <Clock size={12} className="flex-shrink-0" />
                            {livePlace.start_time ? livePlace.start_time.slice(0, 5) : '+ hora'}
                          </button>
                        )}
                      />
                    ) : livePlace.start_time ? (
                      <span className="inline-flex items-center gap-1 text-ink-muted font-medium">
                        <Clock size={12} className="flex-shrink-0" />
                        {livePlace.start_time.slice(0, 5)}
                      </span>
                    ) : null)}
                  </p>
                )
              })()}

              {/* Description */}
              {selected.description && (
                <p className="text-xs text-ink-muted leading-relaxed mb-3 line-clamp-4">{selected.description}</p>
              )}

              {/* Ronda Q (Q8) — "Preguntar a la IA": antes era una etiqueta de
                  texto pequeña; ahora un botón coral de verdad (estilo del CTA
                  de Wanderlog) que abre directo la primera pregunta rápida.
                  Las demás preguntas quedan como chips secundarios debajo —
                  mismo asistente (/api/place-guide), ya gateado con
                  enforceQuota('ai') igual que "Ajustar duraciones con IA". */}
              <div className="mb-3">
                {!guideTopic ? (
                  <div>
                    <button
                      onClick={() => loadGuide(GUIDE_TOPICS[0].id)}
                      className="w-full flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-brand-400 text-white text-[13px] font-semibold hover:bg-brand-500 transition-colors mb-1.5"
                    >
                      <Sparkles size={14} /> Preguntar a la IA
                    </button>
                    <div className="flex flex-wrap gap-1.5">
                      {GUIDE_TOPICS.map(t => (
                        <button
                          key={t.id}
                          onClick={() => loadGuide(t.id)}
                          className="text-[11.5px] px-2.5 py-1.5 rounded-full bg-surface-subtle border border-ink/[0.08] text-ink-muted hover:text-brand-500 hover:border-brand-400/30 transition-colors"
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl bg-surface-subtle/60 border border-ink/[0.06] p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11.5px] font-semibold text-ink">{GUIDE_TOPICS.find(t => t.id === guideTopic)?.label}</span>
                    </div>
                    {guide
                      ? <p className="text-[12.5px] text-ink-muted leading-relaxed whitespace-pre-line">{guide}</p>
                      : <p className="flex items-center gap-2 text-xs text-ink-faint">
                          <TabiLoader size={18} variant="tumble" className="flex-shrink-0" />
                          La maleta está buscando…
                        </p>}
                    {!guideLoading && (
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <button
                          onClick={() => { setGuideTopic(null); setGuide('') }}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-500 hover:text-brand-600 transition-colors"
                        >
                          <ChevronLeft size={12} /> Otra pregunta
                        </button>
                        {guide && <span className="text-[10px] text-ink-faint/70">IA · puede contener errores</span>}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Contact info */}
              {(selected.phone || selected.website) && (
                <div className="space-y-2 mb-3">
                  {selected.phone && (
                    <a
                      href={`tel:${selected.phone}`}
                      className="flex items-center gap-2 text-xs text-ink-muted hover:text-brand-400 transition-colors"
                    >
                      <Phone size={12} className="text-ink-faint flex-shrink-0" />
                      <span>{selected.phone}</span>
                    </a>
                  )}
                  {selected.website && (
                    <a
                      href={selected.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 text-xs text-ink-muted hover:text-brand-400 transition-colors"
                    >
                      <Globe size={12} className="text-ink-faint flex-shrink-0" />
                      <span className="truncate">
                        {(() => { try { return new URL(selected.website).hostname } catch { return selected.website } })()}
                      </span>
                    </a>
                  )}
                </div>
              )}

              {/* Ronda Q (Q4) — "Abrir en": deep links de solo búsqueda (cero APIs de
                  pago). Google Maps usa la URL real de Google (googleMapsURI, por
                  place_id) cuando la tenemos; Tripadvisor y Google son búsquedas por
                  nombre + dirección (no hay place_id de Tripadvisor que mapear). */}
              <div className="flex gap-2 mb-4 flex-wrap">
                {selected.googleMapsUrl && (
                  <a
                    href={selected.googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg bg-surface-subtle hover:bg-brand-50 text-ink-muted hover:text-brand-500 border border-ink/10 transition-colors"
                  >
                    <MapPin size={11} />
                    Google Maps
                  </a>
                )}
                <a
                  href={`https://www.tripadvisor.com/Search?q=${encodeURIComponent([selected.name, selected.address].filter(Boolean).join(' '))}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg bg-surface-subtle hover:bg-emerald-50 dark:hover:bg-emerald-500/10 text-ink-muted hover:text-emerald-600 dark:hover:text-emerald-300 border border-ink/10 transition-colors"
                >
                  <Globe size={11} />
                  Tripadvisor
                </a>
                <a
                  href={`https://www.google.com/search?q=${encodeURIComponent([selected.name, selected.address].filter(Boolean).join(' '))}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg bg-surface-subtle hover:bg-sky-50 dark:hover:bg-sky-500/10 text-ink-muted hover:text-sky-600 dark:hover:text-sky-300 border border-ink/10 transition-colors"
                >
                  <Globe size={11} />
                  Google
                </a>
                {selected.category === 'food' && (
                  <a
                    href={`https://www.google.com/search?q=${encodeURIComponent(selected.name + ' tabelog')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Buscar reseñas locales en Tabelog (Japón)"
                    className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg bg-surface-subtle hover:bg-orange-50 dark:hover:bg-orange-500/10 text-ink-muted hover:text-orange-600 dark:hover:text-orange-300 border border-ink/10 transition-colors"
                  >
                    🍜 Tabelog
                  </a>
                )}
              </div>

              {/* Action — saved place: Wanderlog-style card actions · external POI: add to itinerary */}
              {selected.saved ? (
                <div className="border-t border-ink/[0.06] pt-3 space-y-2.5">
                  {/* Quick actions row */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      onClick={toggleVisited}
                      className={cn(
                        'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-semibold transition-colors',
                        visited ? 'bg-brand-400 text-white' : 'bg-surface-subtle text-ink-muted hover:text-ink',
                      )}
                    >
                      <Check size={13} strokeWidth={3} />
                      {visited ? 'Visitado' : 'Marcar visitado'}
                    </button>
                    {canEdit ? (
                      <button
                        onClick={() => { setNoteEditing(v => !v) }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-medium bg-surface-subtle text-ink-muted hover:text-ink transition-colors"
                      >
                        <StickyNote size={13} />
                        {noteVal ? 'Nota' : '+ Nota'}
                      </button>
                    ) : null}
                    {/* Ronda S — "Coste" abre el MISMO ExpenseSheet que
                        PlaceItem (reparto dinámico/participantes/paid_by) en
                        vez del mini-editor que perdía is_shared/paid_by. */}
                    {canEdit ? (
                      <button
                        onClick={() => setExpenseSheetOpen(true)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-medium bg-surface-subtle text-ink-muted hover:text-ink transition-colors"
                      >
                        <Wallet size={13} />
                        {livePlace?.cost != null ? `${symbol} ${livePlace.cost}` : '+ Coste'}
                      </button>
                    ) : livePlace?.cost != null ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-medium bg-surface-subtle text-ink-muted">
                        <Wallet size={13} />
                        {symbol} {livePlace.cost}
                      </span>
                    ) : null}
                  </div>

                  {/* Note editor */}
                  {canEdit && noteEditing && (
                    <textarea
                      value={noteVal}
                      onChange={e => setNoteVal(e.target.value)}
                      onBlur={saveNote}
                      rows={2}
                      autoFocus
                      placeholder="Añadir notas, enlaces, etc."
                      className="w-full text-[13px] text-ink bg-surface-subtle border border-brand-400/30 rounded-xl px-3 py-2 resize-none focus:outline-none focus:ring-2 focus:ring-brand-400/30 placeholder:text-ink-faint"
                    />
                  )}
                  {(!canEdit || !noteEditing) && noteVal && (
                    <p className="text-[12.5px] text-ink-muted italic leading-snug">{noteVal}</p>
                  )}

                  <button
                    onClick={() => { if (selected.savedPlaceId) setDirectionsDestId(selected.savedPlaceId); setSelected(null) }}
                    className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5 bg-brand-400 text-white text-[13px] font-semibold rounded-xl shadow-sm hover:bg-brand-500 transition-colors"
                  >
                    <Navigation size={14} />
                    Cómo llegar
                  </button>
                </div>
              ) : canEdit ? (
                <div className="border-t border-ink/[0.06] pt-3">
                  <p className="text-[11px] font-medium text-ink-faint mb-2">Añadir al itinerario</p>
                  <div className="flex flex-col gap-2">
                    <div className="relative">
                      <select
                        value={selectedDayId}
                        onChange={e => setSelectedDayId(e.target.value)}
                        className="w-full appearance-none pl-3 pr-8 py-2.5 text-[13px] bg-surface-subtle border border-ink/[0.10] rounded-xl text-ink focus:outline-none focus:ring-2 focus:ring-brand-400/30 hover:border-ink/[0.18] transition-colors"
                      >
                        {days.map((day, i) => (
                          <option key={day.id} value={day.id}>
                            Día {i + 1}{day.date ? ` · ${new Date(day.date + 'T00:00:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })}` : ''}
                          </option>
                        ))}
                      </select>
                      <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-faint pointer-events-none" />
                    </div>

                    {/* Posición dentro del día (Ronda S6): por defecto tras la
                        parada más cercana, que es donde acorta la ruta. */}
                    {dayPlacesForInsert.length > 0 && (
                      <div className="flex flex-col gap-1.5">
                        <div className="flex flex-wrap gap-1.5">
                          {([
                            ['near', nearInsertion?.anchorTitle ? `Tras ${nearInsertion.anchorTitle}` : 'Al principio'],
                            ['end', 'Al final'],
                            ['pick', insertMode === 'pick'
                              ? (pickAfterIndex < 0 ? 'Al principio' : `Tras ${dayPlacesForInsert[Math.min(pickAfterIndex, dayPlacesForInsert.length - 1)].title}`)
                              : 'Elegir posición…'],
                          ] as const).map(([mode, label]) => (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => { setInsertMode(mode); setPickListOpen(mode === 'pick' ? v => !v : false) }}
                              className={cn(
                                'max-w-full truncate px-2.5 py-1.5 rounded-lg text-[12px] font-medium transition-colors',
                                insertMode === mode ? 'bg-brand-400 text-white' : 'bg-surface-subtle text-ink-muted hover:text-ink',
                              )}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                        {pickListOpen && (
                          <ul className="max-h-40 overflow-y-auto rounded-xl border border-ink/[0.08] bg-surface divide-y divide-ink/[0.05]">
                            {Array.from({ length: dayPlacesForInsert.length + 1 }, (_, k) => k - 1).map(idx => (
                              <li key={idx}>
                                <button
                                  type="button"
                                  onClick={() => { setPickAfterIndex(idx); setInsertMode('pick'); setPickListOpen(false) }}
                                  className={cn(
                                    'w-full text-left px-3 py-2 text-[12.5px] truncate transition-colors hover:bg-surface-subtle',
                                    pickAfterIndex === idx ? 'text-brand-500 font-semibold' : 'text-ink-muted',
                                  )}
                                >
                                  {idx < 0 ? 'Al principio'
                                    : idx === dayPlacesForInsert.length - 1 ? `Al final, tras ${dayPlacesForInsert[idx].title}`
                                    : `Después de ${dayPlacesForInsert[idx].title}`}
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                    <button
                      onClick={handleAdd}
                      disabled={adding}
                      className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5 bg-brand-400 text-white text-[13px] font-semibold rounded-xl shadow-sm hover:bg-brand-500 disabled:opacity-60 transition-colors"
                    >
                      {adding
                        ? <><span className="w-3.5 h-3.5 rounded-full border-2 border-white/30 border-t-white animate-spin" />Añadiendo…</>
                        : <><Plus size={14} />Añadir al viaje</>
                      }
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
            )}

            {/* Reseñas de Google */}
            {detailTab === 'reviews' && (
            <div className="flex-1 overflow-y-auto px-4 py-3">
              {/* Ronda Q (Q3) — rating grande: "4,6 · Maravilloso · 25.852
                  reseñas · Desde Google". Independiente de reviewsLoading —
                  selected.rating ya viene del enriquecimiento de la pestaña
                  Acerca de, no hace falta esperar a las reseñas en sí. */}
              {selected.rating != null && (
                <div className="flex items-baseline gap-2 mb-3 pb-3 border-b border-ink/[0.06] flex-wrap">
                  <span className="text-2xl font-bold text-ink tabular-nums">{selected.rating.toFixed(1).replace('.', ',')}</span>
                  {ratingLabel(selected.rating) && (
                    <span className="text-sm font-semibold text-amber-600 dark:text-amber-400">{ratingLabel(selected.rating)}</span>
                  )}
                  <span className="text-[11px] text-ink-faint ml-auto">
                    {selected.ratingCount != null && `${selected.ratingCount.toLocaleString('es-ES')} reseñas · `}Desde Google
                  </span>
                </div>
              )}

              {/* "Aspectos destacados" — solo cuando hay reseñas Y (cargando o
                  ya hay resumen); si getPlaceReviewSummary devolvió null (sin
                  cuota, sin la 037 aplicada, o menos de 1 reseña) no se pinta
                  nada — degradación silenciosa, no un hueco vacío con título. */}
              {reviews && reviews.length > 0 && (reviewSummaryLoading || reviewSummary) && (
                <div className="mb-4 rounded-xl bg-surface-subtle/60 border border-ink/[0.06] p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-brand-500 mb-1.5">
                    <Sparkles size={12} /> Aspectos destacados
                  </div>
                  {reviewSummaryLoading ? (
                    <p className="flex items-center gap-2 text-xs text-ink-faint">
                      <TabiLoader size={18} variant="tumble" className="flex-shrink-0" />
                      Resumiendo reseñas…
                    </p>
                  ) : (
                    <p className="text-[12.5px] text-ink-muted leading-relaxed whitespace-pre-line">{reviewSummary}</p>
                  )}
                </div>
              )}

              {reviewsLoading ? (
                <div className="flex flex-col items-center justify-center py-12 gap-3">
                  <TabiLoader size={40} />
                  <p className="text-xs text-ink-faint">Cargando reseñas…</p>
                </div>
              ) : reviews && reviews.length > 0 ? (
                <div className="space-y-3">
                  {reviews.map((r, i) => (
                    <div key={i} className="border-b border-ink/[0.06] last:border-0 pb-3 last:pb-0">
                      <div className="flex items-center gap-2 mb-1">
                        {r.photo
                          ? <img src={r.photo} alt="" className="w-6 h-6 rounded-full object-cover flex-shrink-0" referrerPolicy="no-referrer" />
                          : <div className="w-6 h-6 rounded-full bg-surface-subtle flex-shrink-0" />}
                        <span className="text-[12.5px] font-semibold text-ink truncate">{r.author}</span>
                        <span className="ml-auto flex items-center gap-0.5 text-[11px] text-amber-500 font-semibold flex-shrink-0">
                          <Star size={10} fill="currentColor" />{r.rating}
                        </span>
                      </div>
                      <p className="text-[12.5px] text-ink-muted leading-relaxed">{r.text}</p>
                      {r.when && <p className="text-[10.5px] text-ink-faint mt-1">{r.when}</p>}
                    </div>
                  ))}
                  <p className="text-[10px] text-ink-faint/70 text-center pt-1">Reseñas de Google</p>
                </div>
              ) : (
                <p className="py-12 text-center text-xs text-ink-faint">Sin reseñas para este lugar.</p>
              )}
            </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      </div>

    </div>
  )
}

// ─── Day route layer ──────────────────────────────────────────────────────────

type RouteSegment = { path: google.maps.LatLngLiteral[]; durationMin: number | null; fallback: boolean; steps?: DirectionStep[]; fare?: Fare | null }

function TransitOverlay() {
  const map = useMap()
  useEffect(() => {
    if (!map) return
    const layer = new google.maps.TransitLayer()
    layer.setMap(map)
    return () => { layer.setMap(null) }
  }, [map])
  return null
}

function HighlightedRoute({ path }: { path: google.maps.LatLngLiteral[] }) {
  const map = useMap()
  useEffect(() => {
    if (!map || path.length < 2) return
    // Layered: charcoal halo + coral line on top for an emphasized look
    const halo = new google.maps.Polyline({
      path, geodesic: true,
      strokeColor: '#0f0d0b', strokeOpacity: 0.5, strokeWeight: 8,
      map, zIndex: 99,
    })
    const line = new google.maps.Polyline({
      path, geodesic: true,
      strokeColor: '#ff6b6b', strokeOpacity: 1, strokeWeight: 5,
      map, zIndex: 100,
    })
    // Auto-fit bounds to the route
    const bounds = new google.maps.LatLngBounds()
    path.forEach(p => bounds.extend(p))
    map.fitBounds(bounds, 80)
    return () => { halo.setMap(null); line.setMap(null) }
  }, [map, path])
  return null
}

function DayRouteLayer({ dayIndex, active, emphasized, places, segmentModes, tripId, onDurationsComputed, onTransitStepsComputed, selectedPlaceId, onPlaceClick }: {
  dayIndex: number
  /** false = aún no le toca calcular rutas (cola escalonada) — pinta línea recta */
  active: boolean
  /** true = ruta gruesa + halo (día enfocado); false = atenuada (día de fondo) */
  emphasized: boolean
  places: Place[]
  segmentModes: Record<string, TravelMode>
  /** F5 — string estable (D17): solo se usa para escribir en el store de
   *  trayectos offline, nunca entra en deps de efectos del mapa. */
  tripId: string
  onDurationsComputed: (durations: Record<string, number>) => void
  onTransitStepsComputed?: (steps: SegmentStepsMap) => void
  selectedPlaceId?: string | null
  onPlaceClick?: (place: Place) => void
}) {
  const map = useMap()
  const [segments, setSegments]   = useState<RouteSegment[]>([])
  const [computing, setComputing] = useState(false)

  // Callbacks en refs: si un padre pasa lambdas recreadas en cada render, NO
  // deben re-disparar el cálculo de rutas (una lambda inline en el mapa móvil
  // provocó un bucle infinito rutas→setState→render→rutas que congelaba la app).
  const onDurationsRef = useRef(onDurationsComputed)
  onDurationsRef.current = onDurationsComputed
  const onTransitRef = useRef(onTransitStepsComputed)
  onTransitRef.current = onTransitStepsComputed

  const color   = DAY_COLORS[dayIndex % DAY_COLORS.length]
  const ordered = useMemo(
    () => places.filter(p => p.lat != null && p.lng != null),
    [places]
  )

  useEffect(() => {
    if (!map || ordered.length < 2) { setSegments([]); return }
    if (!active) return // en cola — la línea recta cubre mientras tanto
    let cancelled = false
    setComputing(true)

    ;(async () => {
      const promises = ordered.slice(0, -1).map(async (from, idx) => {
        const to     = ordered[idx + 1]
        const segKey = `${from.id}-${to.id}`
        const mode   = (segmentModes[segKey] ?? 'WALKING') as 'WALKING' | 'BICYCLING' | 'TRANSIT' | 'TRANSIT_RAIL' | 'DRIVING' | 'SHINKANSEN'
        const origin: PlaceLocation = { lat: from.lat!, lng: from.lng!, googlePlaceId: from.google_place_id }
        const dest:   PlaceLocation = { lat: to.lat!,   lng: to.lng!,   googlePlaceId: to.google_place_id   }

        const result = await cachedComputeRoute(origin, dest, mode)
        if (result) {
          // F5 — best-effort, nunca lanza: lo que ya pagamos en Directions se
          // guarda para que el tramo siga mostrando línea/sentido/tarifa sin
          // red. Conoce from.id/to.id/mode aquí mismo, por tramo.
          void saveSegmentRoute(tripId, from.id, to.id, mode, result)
          return {
            path: result.path as google.maps.LatLngLiteral[],
            durationMin: result.durationMin,
            fallback: false,
            steps: result.steps,
            fare: result.fare ?? null,
          }
        }

        // Preferred mode failed — use WALKING for a street-following fallback path
        const walk = mode !== 'WALKING' ? await cachedComputeRoute(origin, dest, 'WALKING') : null
        return {
          path: (walk?.path ?? [origin, dest]) as google.maps.LatLngLiteral[],
          durationMin: null,
          fallback: true,
        }
      })

      const results = await Promise.all(promises)
      if (cancelled) return

      setSegments(results)
      setComputing(false)
      const durations: Record<string, number> = {}
      const stepsMap: SegmentStepsMap = {}
      results.forEach((r, i) => {
        const key = `${ordered[i].id}-${ordered[i + 1].id}`
        if (!r.fallback && r.durationMin != null) durations[key] = r.durationMin
        if (r.steps) stepsMap[key] = { steps: r.steps, fare: r.fare ?? null }
      })
      onDurationsRef.current(durations)
      if (Object.keys(stepsMap).length > 0) onTransitRef.current?.(stepsMap)
    })()

    return () => { cancelled = true; setComputing(false) }
  }, [map, active, ordered, segmentModes, tripId])

  return (
    <>
      {/* `active` solo decide CUÁNDO calcular; una vez hay rutas, se quedan */}
      {(computing || segments.length === 0) && ordered.length >= 2 && (
        <StraightPolyline places={ordered} color={color} emphasized={emphasized} />
      )}
      {!computing && segments.map((seg, i) =>
        seg.fallback
          ? <FallbackPolyline key={i} path={seg.path} color={color} emphasized={emphasized} />
          : <RoutePolyline    key={i} path={seg.path} color={color} emphasized={emphasized} />
      )}
      {ordered.map((place, i) => (
        <NumberedMarker key={place.id} place={place} index={i + 1} color={color} selected={place.id === selectedPlaceId} onClick={onPlaceClick} />
      ))}
    </>
  )
}

// Ronda P (P2) — a prueba contra el vídeo real de Wanderlog: trazo continuo
// grueso del color del día en vez de casing blanco + línea de color encima.
// Reversible con esta constante — en false vuelve exactamente al estilo
// anterior (ya probado) si el usuario prefiere ese look.
const THICK_DAY_ROUTE = true

function RoutePolyline({ path, color, emphasized }: { path: google.maps.LatLngLiteral[]; color: string; emphasized?: boolean }) {
  const map = useMap()
  useEffect(() => {
    if (!map || path.length < 2) return
    const lines: google.maps.Polyline[] = []
    if (emphasized && THICK_DAY_ROUTE) {
      lines.push(new google.maps.Polyline({ path, geodesic: true, strokeColor: color, strokeOpacity: 0.9, strokeWeight: 6, zIndex: 4, map }))
    } else if (emphasized) {
      // Casing blanco por debajo + línea de color gruesa encima: la ruta del día
      // enfocado destaca y se lee como un recorrido claro (estilo Wanderlog/Google).
      lines.push(new google.maps.Polyline({ path, geodesic: true, strokeColor: '#ffffff', strokeOpacity: 0.95, strokeWeight: 8, zIndex: 3, map }))
      lines.push(new google.maps.Polyline({ path, geodesic: true, strokeColor: color, strokeOpacity: 1, strokeWeight: 5, zIndex: 4, map }))
    } else {
      lines.push(new google.maps.Polyline({ path, geodesic: true, strokeColor: color, strokeOpacity: 0.3, strokeWeight: 2.5, zIndex: 1, map }))
    }
    return () => { lines.forEach(l => l.setMap(null)) }
  }, [map, path, color, emphasized])
  return null
}

function StraightPolyline({ places, color, emphasized }: { places: Place[]; color: string; emphasized?: boolean }) {
  const map = useMap()
  useEffect(() => {
    if (!map || places.length < 2) return
    const path = places.map(p => ({ lat: p.lat!, lng: p.lng! }))
    const line = new google.maps.Polyline({ path, geodesic: true, strokeColor: color,
      strokeOpacity: emphasized ? 0.5 : 0.2, strokeWeight: emphasized ? 3.5 : 2, map })
    return () => { line.setMap(null) }
  }, [map, places, color, emphasized])
  return null
}

function FallbackPolyline({ path, color, emphasized }: { path: google.maps.LatLngLiteral[]; color: string; emphasized?: boolean }) {
  const map = useMap()
  useEffect(() => {
    if (!map || path.length < 2) return
    const line = new google.maps.Polyline({
      path,
      geodesic: true,
      strokeColor: color,
      strokeOpacity: 0,
      icons: [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: emphasized ? 0.7 : 0.25, scale: emphasized ? 3.5 : 2.5 }, offset: '0', repeat: '12px' }],
      map,
    })
    return () => { line.setMap(null) }
  }, [map, path, color, emphasized])
  return null
}

function NumberedMarker({ place, index, color, selected, onClick }: { place: Place; index: number; color: string; selected?: boolean; onClick?: (place: Place) => void }) {
  const map     = useMap()
  const mapsLib = useMapsLibrary('marker')
  // Keep a fresh reference to onClick + place inside a ref so the effect can
  // call them without re-subscribing every render (would recreate the marker
  // each time → flicker).
  const onClickRef = useRef(onClick)
  const placeRef   = useRef(place)
  useEffect(() => { onClickRef.current = onClick }, [onClick])
  useEffect(() => { placeRef.current   = place   }, [place])

  // Primitives only — realtime sync rebuilds the place object every push, but
  // the actual lat/lng/category don't change, so the marker stays put.
  const lat       = place.lat
  const lng       = place.lng
  const category  = place.category
  const title     = place.title
  const photoUrl  = place.photo_url

  useEffect(() => {
    if (!map || !mapsLib || lat == null || lng == null) return
    ensurePinStyles()
    const el = createPlacePinElement({ category, orderNumber: index, selected, color, photoUrl })
    const marker = new mapsLib.AdvancedMarkerElement({
      map,
      position: { lat, lng },
      content: el,
      title,
      zIndex: selected ? 999 : 1,
      gmpClickable: true,
    })
    const listener = marker.addListener('click', () => onClickRef.current?.(placeRef.current))
    return () => { listener.remove(); marker.map = null }
  }, [map, mapsLib, lat, lng, category, title, index, selected, color, photoUrl])
  return null
}

function UserLocationMarker({ location }: { location: { lat: number; lng: number } }) {
  const map     = useMap()
  const mapsLib = useMapsLibrary('marker')

  useEffect(() => {
    if (!map || !mapsLib) return
    const el = document.createElement('div')
    el.style.cssText = 'position:relative;width:18px;height:18px;'
    el.innerHTML = `
      <div style="position:absolute;inset:-10px;border-radius:50%;background:#4285F4;opacity:0.18;animation:tabi-user-loc-pulse 2s ease-out infinite;"></div>
      <div style="position:relative;width:18px;height:18px;background:#4285F4;border:3px solid white;border-radius:50%;box-shadow:0 2px 8px rgba(66,133,244,0.55);"></div>
    `
    ensureUserLocStyles()
    const marker = new mapsLib.AdvancedMarkerElement({ map, position: location, content: el, title: 'Tu ubicación' })
    return () => { marker.map = null }
  }, [map, mapsLib, location])

  return null
}

let userLocStylesInjected = false
function ensureUserLocStyles() {
  if (typeof document === 'undefined' || userLocStylesInjected) return
  const style = document.createElement('style')
  style.id = 'tabi-user-loc-styles'
  style.textContent = `
    @keyframes tabi-user-loc-pulse {
      0%   { transform: scale(0.5); opacity: 0.35; }
      80%  { transform: scale(1.6); opacity: 0;    }
      100% { transform: scale(1.6); opacity: 0;    }
    }
  `
  document.head.appendChild(style)
  userLocStylesInjected = true
}

function SelectedMarker({ lat, lng, name }: { lat: number; lng: number; name: string }) {
  const map     = useMap()
  const mapsLib = useMapsLibrary('marker')
  useEffect(() => {
    if (!map || !mapsLib) return
    const el = document.createElement('div')
    el.style.cssText = `background:#FF6B6B;color:white;padding:6px 10px;border-radius:20px;font-size:12px;font-weight:600;white-space:nowrap;box-shadow:0 4px 12px rgba(255,107,107,.4);border:2px solid white;max-width:160px;overflow:hidden;text-overflow:ellipsis;font-family:Inter,sans-serif;`
    el.textContent = name
    const marker = new mapsLib.AdvancedMarkerElement({ map, position: { lat, lng }, content: el, title: name })
    return () => { marker.map = null }
  }, [map, mapsLib, lat, lng, name])
  return null
}

function WishlistMarker({ place, onSelect }: { place: Place; onSelect: (p: Place) => void }) {
  const map     = useMap()
  const mapsLib = useMapsLibrary('marker')
  useEffect(() => {
    if (!map || !mapsLib || !place.lat || !place.lng) return
    ensurePinStyles()
    const el = document.createElement('div')
    // Corazón clásico — fallback si no hay foto, o si la foto falla al cargar.
    const renderHeart = () => {
      el.style.cssText = `position:relative;width:28px;height:28px;background:white;border:2.5px solid #f43f5e;border-radius:50%;display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 2px 8px rgba(244,63,94,.3);`
      el.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="#f43f5e" stroke="none"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>'
    }
    if (place.photo_url) {
      // Deseos con foto: círculo gris ligeramente translúcido, badge "D" gris
      // (distingue de los números de parada del itinerario, que son por día).
      el.style.cssText = 'position:relative;width:38px;height:38px;cursor:pointer;'
      el.innerHTML = buildPhotoCircleHTML({
        photoUrl: place.photo_url, diameter: 38, ringColor: '#ffffff', opacity: 0.82, grayscale: true,
        badge: { text: 'D', bg: '#A8A29E' },
      })
      const img = el.querySelector('img')
      if (img) img.addEventListener('error', renderHeart, { once: true })
    } else {
      renderHeart()
    }
    el.addEventListener('click', e => { e.stopPropagation(); onSelect(place) })
    const marker = new mapsLib.AdvancedMarkerElement({ map, position: { lat: place.lat!, lng: place.lng! }, content: el, title: place.title })
    return () => { marker.map = null }
  }, [map, mapsLib, place, onSelect])
  return null
}
