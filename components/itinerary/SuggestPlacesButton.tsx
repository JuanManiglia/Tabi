'use client'
import { useState, useRef, useMemo } from 'react'
import { Sparkles, Plus, Check, RefreshCw, X, Info, Star, MapPin, Clock, Heart } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { type Place } from '@/lib/trips/places'
import { suggestPlaces, searchPlaceDetails, type SuggestedPlace, type PlaceDetails } from '@/app/actions/ai'
import { createPlace, afterPlaceCreated } from '@/app/actions/places'
import { addToWishlist, assignWishlistToDay } from '@/app/actions/wishlist'
import { CATEGORY_CONFIG } from './categoryConfig'

interface Props {
  tripId: string
  dayId: string
  dayNumber: number
  tripTitle: string
  destination: string
  places: Place[]
  lastPlace: Place | null
  onAdded: (place: Place) => void
  wishlistPlaces?: Place[]
  allTripPlaces?: string[]
}

type PreviewState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; details: PlaceDetails }

export function SuggestPlacesButton({ tripId, dayId, dayNumber, tripTitle, destination, places, lastPlace, onAdded, wishlistPlaces, allTripPlaces }: Props) {
  const [open, setOpen]               = useState(false)
  const [fetching, setFetching]       = useState(false)
  const [suggestions, setSuggestions] = useState<SuggestedPlace[]>([])
  const [previews, setPreviews]       = useState<Record<number, PreviewState>>({})
  const [added,      setAdded]      = useState<Set<number>>(new Set())
  const [addingIdx,  setAddingIdx]  = useState<number | null>(null)
  const [wished,     setWished]     = useState<Set<number>>(new Set())
  const [wishingIdx, setWishingIdx] = useState<number | null>(null)
  const panelRef  = useRef<HTMLDivElement>(null)

  const geoDistSq = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) =>
    (a.lat - b.lat) ** 2 + (a.lng - b.lng) ** 2

  // ~1 km threshold in squared degrees (1 deg ≈ 111 km)
  const NEARBY_THRESHOLD_SQ = (1 / 111) ** 2

  const nearbyWishlist = useMemo(() => {
    if (!lastPlace?.lat || !lastPlace?.lng || !wishlistPlaces?.length) return []
    const anchor = { lat: lastPlace.lat, lng: lastPlace.lng }
    return wishlistPlaces.filter(w => {
      if (!w.lat || !w.lng) return false
      return geoDistSq({ lat: w.lat, lng: w.lng }, anchor) <= NEARBY_THRESHOLD_SQ
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wishlistPlaces, lastPlace?.lat, lastPlace?.lng])

  const handleWish = async (suggestion: SuggestedPlace, idx: number) => {
    if (wished.has(idx) || wishingIdx !== null) return
    setWishingIdx(idx)
    try {
      await addToWishlist({ tripId, title: suggestion.title, category: suggestion.category, notes: suggestion.description })
      setWished(prev => new Set(prev).add(idx))
      toast.success(`"${suggestion.title}" guardado en lista de deseos`)
    } catch {
      toast.error('No se pudo guardar')
    } finally {
      setWishingIdx(null)
    }
  }

  const fetchSuggestions = async () => {
    setFetching(true)
    setAdded(new Set())
    setWished(new Set())
    setPreviews({})
    try {
      const result = await suggestPlaces({
        destination,
        dayNumber,
        tripTitle,
        existingPlaces: places.map(p => p.title),
        allTripPlaces,
        wishlistNames: wishlistPlaces?.map(p => p.title),
        lastPlace: lastPlace
          ? { name: lastPlace.title, lat: lastPlace.lat ?? undefined, lng: lastPlace.lng ?? undefined }
          : null,
      })

      // If the last place has coordinates, fetch details for all suggestions in parallel,
      // sort them by geographic distance (closest first), and pre-populate previews.
      if (lastPlace?.lat && lastPlace?.lng) {
        const anchor = { lat: lastPlace.lat, lng: lastPlace.lng }
        const bias   = anchor
        const settled = await Promise.allSettled(
          result.map(s => searchPlaceDetails(s.title, destination, bias))
        )
        const enriched = result.map((s, i) => ({
          s,
          details: settled[i].status === 'fulfilled' ? settled[i].value : null,
        }))
        enriched.sort((a, b) => {
          const da = a.details ? geoDistSq(a.details, anchor) : Infinity
          const db = b.details ? geoDistSq(b.details, anchor) : Infinity
          return da - db
        })
        const initPreviews: Record<number, PreviewState> = {}
        enriched.forEach((e, i) => {
          if (e.details) initPreviews[i] = { status: 'ready', details: e.details }
        })
        setSuggestions(enriched.map(e => e.s))
        setPreviews(initPreviews)
      } else {
        setSuggestions(result)
      }

      setOpen(true)
    } catch {
      toast.error('No se pudieron generar sugerencias')
    } finally {
      setFetching(false)
    }
  }

  const loadPreview = async (suggestion: SuggestedPlace, idx: number) => {
    const current = previews[idx]
    if (current?.status === 'ready' || current?.status === 'loading') return
    setPreviews(prev => ({ ...prev, [idx]: { status: 'loading' } }))
    try {
      const bias = lastPlace?.lat && lastPlace?.lng ? { lat: lastPlace.lat, lng: lastPlace.lng } : undefined
      const details = await searchPlaceDetails(suggestion.title, destination, bias)
      if (details) {
        setPreviews(prev => ({ ...prev, [idx]: { status: 'ready', details } }))
      } else {
        setPreviews(prev => { const n = { ...prev }; delete n[idx]; return n })
        toast.error('No se encontró información del lugar')
      }
    } catch {
      setPreviews(prev => { const n = { ...prev }; delete n[idx]; return n })
      toast.error('Error al buscar información')
    }
  }

  const closePreview = (idx: number) =>
    setPreviews(prev => { const n = { ...prev }; delete n[idx]; return n })

  const handleAdd = async (suggestion: SuggestedPlace, idx: number, details?: PlaceDetails) => {
    setAddingIdx(idx)
    const maxSort = places.length > 0 ? Math.max(...places.map(p => p.sort_order)) : 0

    // Always resolve full place details (use pre-fetched preview if available)
    let resolvedDetails = details
    if (!resolvedDetails) {
      try {
        const bias = lastPlace?.lat && lastPlace?.lng ? { lat: lastPlace.lat, lng: lastPlace.lng } : undefined
        resolvedDetails = await searchPlaceDetails(suggestion.title, destination, bias) ?? undefined
      } catch {
        // continue with no details if lookup fails
      }
    }

    const title = resolvedDetails?.name ?? suggestion.title
    try {
      const { id } = await createPlace({
        tripId,
        dayId,
        title,
        category:      suggestion.category,
        maxSortOrder:  maxSort,
        address:       resolvedDetails?.address,
        lat:           resolvedDetails?.lat,
        lng:           resolvedDetails?.lng,
        googlePlaceId: resolvedDetails?.googlePlaceId,
        photoUrl:      resolvedDetails?.photoUrl ?? undefined,
      })
      // XP/insignias/plantilla fuera del camino crítico (sin esperar).
      afterPlaceCreated(tripId).catch(() => {})
      onAdded({
        id,
        trip_id:         tripId,
        trip_day_id:     dayId,
        title,
        category:        suggestion.category,
        notes:           suggestion.description,
        address:         resolvedDetails?.address   ?? null,
        lat:             resolvedDetails?.lat       ?? null,
        lng:             resolvedDetails?.lng       ?? null,
        google_place_id: resolvedDetails?.googlePlaceId ?? null,
        photo_url:       resolvedDetails?.photoUrl  ?? null,
        start_time:      null,
        end_time:        null,
        duration_min:    null,
        duration_source: null,
        cost:            null,
        is_shared:       false,
        split_count:     1,
        paid_by:         null,
        segment_note:    null,
        starred:         false,
        next_mode:       null,
        sort_order:      maxSort + 1,
      })
      setAdded(prev => new Set(prev).add(idx))
      closePreview(idx)
      toast.success(`"${title}" añadido al itinerario`)
      // Scroll the panel so the user sees the updated list above
      panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    } catch {
      toast.error('No se pudo añadir el lugar')
    } finally {
      setAddingIdx(null)
    }
  }

  // ── Collapsed trigger button ─────────────────────────────────────────────────
  if (!open) {
    return (
      <button
        onClick={fetchSuggestions}
        disabled={fetching}
        className="w-full flex items-center justify-center gap-1.5 py-2 mt-1 text-xs text-ink-faint hover:text-brand-400 hover:bg-brand-50/50 rounded-xl transition-colors border border-dashed border-ink/[0.08] hover:border-brand-400/30 disabled:opacity-50"
      >
        {fetching
          ? <span className="w-3.5 h-3.5 rounded-full border-2 border-brand-400/30 border-t-brand-400 animate-spin" />
          : <Sparkles size={13} />
        }
        {fetching ? 'Generando sugerencias…' : 'Sugerir lugares con IA'}
      </button>
    )
  }

  // ── Expanded suggestion panel ────────────────────────────────────────────────
  return (
    <div ref={panelRef} className="mt-1 rounded-xl border border-brand-400/20 bg-brand-50/20 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-brand-400/10">
        <span className="text-xs font-semibold text-brand-500 flex items-center gap-1.5">
          <Sparkles size={12} /> Sugerencias IA
        </span>
        <div className="flex items-center gap-0.5">
          <button
            onClick={fetchSuggestions}
            disabled={fetching}
            title="Regenerar"
            className="p-1.5 text-ink-faint hover:text-brand-400 transition-colors rounded-lg"
          >
            <RefreshCw size={12} className={cn(fetching && 'animate-spin')} />
          </button>
          <button
            onClick={() => setOpen(false)}
            className="p-1.5 text-ink-faint hover:text-ink transition-colors rounded-lg"
          >
            <X size={12} />
          </button>
        </div>
      </div>

      {/* Nearby wishlist items */}
      {nearbyWishlist.length > 0 && (
        <div className="border-b border-brand-400/20">
          <p className="text-[10px] font-semibold text-brand-400 uppercase tracking-wide px-3 pt-2 pb-0.5 flex items-center gap-1">
            <Heart size={9} fill="currentColor" /> Cerca · Lista de deseos
          </p>
          <div className="divide-y divide-ink/[0.04]">
            {nearbyWishlist.map(w => (
              <NearbyWishlistItem key={w.id} place={w} tripId={tripId} dayId={dayId} onAdded={onAdded} />
            ))}
          </div>
        </div>
      )}

      {/* Suggestion list */}
      <div className="divide-y divide-ink/[0.04]">
        {suggestions.map((s, i) => {
          const cfg       = CATEGORY_CONFIG[s.category] ?? CATEGORY_CONFIG.custom
          const Icon      = cfg.icon
          const isAdded   = added.has(i)
          const isAdding  = addingIdx === i
          const isWished  = wished.has(i)
          const isWishing = wishingIdx === i
          const preview   = previews[i]

          // ── Preview card (expanded) ──────────────────────────────────────
          if (preview?.status === 'ready') {
            const d = preview.details
            return (
              <div key={i} className="overflow-hidden bg-surface/60">
                {/* Photo */}
                {d.photoUrl && (
                  <div className="relative h-36">
                    <img src={d.photoUrl} alt={d.name} className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
                    <button
                      onClick={() => closePreview(i)}
                      className="absolute top-2 right-2 w-6 h-6 bg-black/40 backdrop-blur-sm rounded-full flex items-center justify-center text-white hover:bg-black/60 transition-colors"
                    >
                      <X size={11} />
                    </button>
                  </div>
                )}

                <div className="px-3 py-2.5 space-y-2">
                  {/* Badges row */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={cn('inline-flex items-center gap-0.5 text-[10px] font-medium px-1.5 py-0.5 rounded-full', cfg.bg, cfg.text)}>
                      <Icon size={9} />{cfg.label}
                    </span>
                    {d.rating != null && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-amber-500">
                        <Star size={9} fill="currentColor" />
                        {d.rating.toFixed(1)}
                        {d.ratingCount != null && (
                          <span className="text-ink-faint font-normal ml-0.5">({d.ratingCount.toLocaleString()})</span>
                        )}
                      </span>
                    )}
                    {d.isOpenNow != null && (
                      <span className={cn('text-[10px] font-semibold', d.isOpenNow ? 'text-emerald-600' : 'text-red-500')}>
                        {d.isOpenNow ? '● Abierto' : '● Cerrado'}
                      </span>
                    )}
                  </div>

                  {/* Name */}
                  <p className="text-xs font-bold text-ink leading-tight">{d.name}</p>

                  {/* Address */}
                  {d.address && (
                    <p className="flex items-start gap-1 text-[11px] text-ink-faint leading-relaxed">
                      <MapPin size={10} className="flex-shrink-0 mt-0.5" />
                      <span className="line-clamp-2">{d.address}</span>
                    </p>
                  )}

                  {/* Today's hours */}
                  {d.todayHours && (
                    <p className="flex items-center gap-1 text-[11px] text-ink-faint">
                      <Clock size={10} className="flex-shrink-0" />
                      <span className="truncate">{d.todayHours}</span>
                    </p>
                  )}

                  {/* Description */}
                  {(d.description || s.description) && (
                    <p className="text-[11px] text-ink-muted leading-relaxed line-clamp-3">
                      {d.description || s.description}
                    </p>
                  )}

                  {/* Actions */}
                  <div className="flex gap-2 pt-0.5">
                    {!d.photoUrl && (
                      <button
                        onClick={() => closePreview(i)}
                        className="flex-1 py-1.5 text-xs text-ink-faint hover:text-ink border border-ink/10 rounded-lg transition-colors"
                      >
                        Volver
                      </button>
                    )}
                    <button
                      onClick={() => !isAdded && !isAdding && handleAdd(s, i, d)}
                      disabled={isAdded || isAdding}
                      className={cn(
                        'flex-1 flex items-center justify-center gap-1 py-1.5 text-xs font-semibold rounded-lg transition-all',
                        isAdded
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-brand-400 text-white hover:bg-brand-500 disabled:opacity-60',
                      )}
                    >
                      {isAdding
                        ? <span className="w-3.5 h-3.5 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                        : isAdded
                          ? <><Check size={12} /> Añadido</>
                          : <><Plus size={12} /> Añadir al itinerario</>
                      }
                    </button>
                  </div>
                </div>
              </div>
            )
          }

          // ── Normal card ──────────────────────────────────────────────────
          return (
            <div key={i} className="flex items-start gap-2.5 px-3 py-2.5">
              <div className={cn('w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5', cfg.bg)}>
                <Icon size={14} className={cfg.text} />
              </div>

              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-ink leading-tight">{s.title}</p>
                <p className="text-[11px] text-ink-faint mt-0.5 line-clamp-2 leading-relaxed">{s.description}</p>
              </div>

              <div className="flex items-center gap-1 flex-shrink-0 mt-0.5">
                {/* Info / preview button */}
                {!isAdded && (
                  <button
                    onClick={() => loadPreview(s, i)}
                    disabled={preview?.status === 'loading'}
                    title="Ver fotos y horarios"
                    className="w-6 h-6 rounded-full flex items-center justify-center text-ink-faint hover:text-brand-400 hover:bg-brand-50 transition-colors disabled:opacity-50"
                  >
                    {preview?.status === 'loading'
                      ? <span className="w-3 h-3 rounded-full border-2 border-brand-400/30 border-t-brand-400 animate-spin" />
                      : <Info size={13} />
                    }
                  </button>
                )}

                {/* Save to wishlist */}
                {!isAdded && (
                  <button
                    onClick={() => handleWish(s, i)}
                    disabled={isWished || isWishing}
                    title={isWished ? 'En lista de deseos' : 'Guardar en lista de deseos'}
                    className={cn(
                      'w-6 h-6 rounded-full flex items-center justify-center transition-all',
                      isWished
                        ? 'text-brand-400 bg-brand-50'
                        : 'text-ink-faint hover:text-brand-400 hover:bg-brand-50 disabled:opacity-50',
                    )}
                  >
                    {isWishing
                      ? <span className="w-3 h-3 rounded-full border-2 border-brand-400/30 border-t-brand-400 animate-spin" />
                      : <Heart size={12} className={cn(isWished && 'fill-brand-400')} />
                    }
                  </button>
                )}

                {/* Quick-add button */}
                <button
                  onClick={() => !isAdded && !isAdding && handleAdd(s, i)}
                  disabled={isAdded || isAdding}
                  title={isAdded ? 'Añadido' : 'Añadir rápido'}
                  className={cn(
                    'w-6 h-6 rounded-full flex items-center justify-center transition-all',
                    isAdded
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                      : 'bg-brand-400 text-white hover:bg-brand-500 disabled:opacity-60',
                  )}
                >
                  {isAdding
                    ? <span className="w-3 h-3 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                    : isAdded
                      ? <Check size={11} />
                      : <Plus size={12} />
                  }
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ─── Nearby wishlist item ─────────────────────────────────────────────────────

function NearbyWishlistItem({ place, tripId, dayId, onAdded }: {
  place: Place
  tripId: string
  dayId: string
  onAdded: (place: Place) => void
}) {
  const [adding, setAdding] = useState(false)
  const [added,  setAdded]  = useState(false)

  const handleAdd = async () => {
    setAdding(true)
    try {
      await assignWishlistToDay(place.id, dayId, tripId)
      onAdded({ ...place, trip_day_id: dayId })
      setAdded(true)
      toast.success(`"${place.title}" añadido al itinerario`)
    } catch {
      toast.error('No se pudo añadir el lugar')
    } finally {
      setAdding(false)
    }
  }

  const cfg  = CATEGORY_CONFIG[place.category] ?? CATEGORY_CONFIG.custom
  const Icon = cfg.icon

  return (
    <div className="flex items-center gap-2.5 px-3 py-2.5">
      <div className={cn('w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0', cfg.bg)}>
        <Icon size={14} className={cfg.text} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1">
          <p className="text-xs font-semibold text-ink leading-tight truncate">{place.title}</p>
          <Heart size={9} fill="currentColor" className="text-brand-400 flex-shrink-0" />
        </div>
        {place.address && (
          <p className="text-[11px] text-ink-faint mt-0.5 truncate">{place.address}</p>
        )}
      </div>
      <button
        onClick={handleAdd}
        disabled={adding || added}
        title={added ? 'Añadido' : 'Añadir al itinerario'}
        className={cn(
          'w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 transition-all',
          added
            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
            : 'bg-brand-400 text-white hover:bg-brand-500 disabled:opacity-60',
        )}
      >
        {adding
          ? <span className="w-3 h-3 rounded-full border-2 border-white/30 border-t-white animate-spin" />
          : added ? <Check size={11} /> : <Plus size={12} />
        }
      </button>
    </div>
  )
}
