'use client'
import { useState, useRef, useEffect } from 'react'
import { Plus, X, Loader2, MapPin, BedDouble } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { type PlaceCategory } from '@/lib/trips/places'
import { type Accommodation } from '@/lib/trips/accommodations'
import { createPlace, afterPlaceCreated, refreshPlacePhoto } from '@/app/actions/places'
import { usePlaceAutocomplete } from '@/lib/maps/usePlaceAutocomplete'
import { searchPlaceSuggestions, type PlaceSuggestion } from '@/app/actions/ai'
import { CATEGORIES } from './categoryConfig'

interface Props {
  tripId: string
  dayId: string
  maxSortOrder: number
  /** Trip / day destination, used to bias the Google search ("shibuya" → "shibuya Tokio") */
  destination?: string
  /** Lat/lng anchor for nearby biasing — usually the last place added that day */
  biasLat?: number | null
  biasLng?: number | null
  /** Ronda K2 — hotel donde se duerme esa noche (getNightStayForDay en
   *  DayColumn); si existe, ofrece un atajo de un tap para insertarlo como
   *  parada justo en este punto, sin tener que buscarlo a mano. */
  nightStay?: Accommodation | null
  onAdded: (place: {
    id: string
    title: string
    category: PlaceCategory
    sort_order: number
    address?: string | null
    lat?: number | null
    lng?: number | null
    googlePlaceId?: string | null
    photoUrl?: string | null
  }) => void
  /** When true the form is open from mount, used by the "+ agregar" affordance in SegmentConnector */
  autoFocus?: boolean
  onCancel?: () => void
}

const DEBOUNCE_MS = 240

/** Fila de sugerencia unificada: autocompletado directo (sin coordenadas, se
 *  resuelven al elegir) o resultado completo de la server action (fallback). */
interface SuggestionRow {
  placeId: string
  name: string
  address: string
  photoUrl: string | null
  full?: PlaceSuggestion
}

export function AddPlaceInline({
  tripId, dayId, maxSortOrder, destination, biasLat, biasLng, nightStay,
  onAdded, autoFocus, onCancel,
}: Props) {
  const [open, setOpen]               = useState(autoFocus ?? false)
  const [title, setTitle]             = useState('')
  const [category, setCategory]       = useState<PlaceCategory>('attraction')
  const [loading, setLoading]         = useState(false)
  const [serverSuggestions, setServerSuggestions] = useState<PlaceSuggestion[]>([])
  const [serverSearching, setServerSearching]     = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const reqIdRef = useRef(0)

  useEffect(() => { if (open) inputRef.current?.focus() }, [open])

  // Camino principal: autocompletado directo de Google en el navegador (Places
  // JS con sessionToken), sin pasar por el servidor. `ready` solo es true con el
  // SDK de Maps cargado; sin él (sin red, aún cargando) cae al camino de
  // servidor de abajo para no romper offline.
  const trimmedQuery = title.trim()
  const direct = usePlaceAutocomplete({
    query: trimmedQuery.length >= 2 ? trimmedQuery : '',
    bias: biasLat != null && biasLng != null ? { lat: biasLat, lng: biasLng } : null,
    enabled: open,
  })
  const useDirect = direct.ready

  // Fallback: autocomplete por server action — bumps a request id so
  // out-of-order responses can't overwrite fresher results.
  useEffect(() => {
    if (!open || useDirect) return
    const q = title.trim()
    if (q.length < 2) { setServerSuggestions([]); setServerSearching(false); return }
    const myId = ++reqIdRef.current
    setServerSearching(true)
    const handle = setTimeout(async () => {
      try {
        const bias = biasLat != null && biasLng != null ? { lat: biasLat, lng: biasLng } : undefined
        const results = await searchPlaceSuggestions(q, destination, bias)
        if (reqIdRef.current === myId) setServerSuggestions(results)
      } catch {
        if (reqIdRef.current === myId) setServerSuggestions([])
      } finally {
        if (reqIdRef.current === myId) setServerSearching(false)
      }
    }, DEBOUNCE_MS)
    return () => clearTimeout(handle)
  }, [title, open, useDirect, destination, biasLat, biasLng])

  const suggestions: SuggestionRow[] = useDirect
    ? direct.suggestions.map(s => ({ placeId: s.placeId, name: s.mainText, address: s.secondaryText, photoUrl: null }))
    : serverSuggestions.map(s => ({ placeId: s.placeId, name: s.name, address: s.address, photoUrl: s.photoUrl, full: s }))
  const searching = useDirect ? direct.loading : serverSearching

  const reset = () => {
    setTitle('')
    setCategory('attraction')
    setServerSuggestions([])
    direct.resetSession()
    setOpen(false)
  }

  // Turn createPlace's thrown business errors into a clear message instead of a
  // generic failure. The places-per-trip cap throws UPGRADE_REQUIRED:…:<limit>.
  const reportAddError = (e: unknown) => {
    const msg = e instanceof Error ? e.message : ''
    const m = msg.match(/^UPGRADE_REQUIRED:places_per_trip:(\d+)/)
    if (m) {
      toast.error(`Has alcanzado el límite de ${m[1]} lugares en este viaje (plan Free). Hazte Pro para añadir más.`)
    } else if (msg.startsWith('UPGRADE_REQUIRED')) {
      toast.error('Has alcanzado un límite de tu plan. Hazte Pro para continuar.')
    } else {
      toast.error('No se pudo agregar la actividad')
    }
  }

  const handleManualSubmit = async () => {
    const trimmed = title.trim()
    if (!trimmed) return
    setLoading(true)
    try {
      const { id } = await createPlace({ tripId, dayId, title: trimmed, category, maxSortOrder })
      // XP/insignias/plantilla fuera del camino crítico (sin esperar).
      afterPlaceCreated(tripId).catch(() => {})
      onAdded({ id, title: trimmed, category, sort_order: maxSortOrder + 1 })
      reset()
    } catch (e) {
      reportAddError(e)
    } finally {
      setLoading(false)
    }
  }

  const handlePickSuggestion = async (row: SuggestionRow) => {
    setLoading(true)
    try {
      // Del autocompletado directo solo llega el id: se resuelven coordenadas y
      // dirección aquí (una llamada a Places, la que cierra la sesión).
      let s: PlaceSuggestion
      if (row.full) s = row.full
      else {
        const r = await direct.resolve({ placeId: row.placeId, mainText: row.name, secondaryText: row.address })
        if (!r) { toast.error('No se pudo cargar ese lugar. Prueba con otro.'); return }
        s = r
      }
      const { id } = await createPlace({
        tripId, dayId, title: s.name, category, maxSortOrder,
        address:       s.address || undefined,
        lat:           s.lat || undefined,
        lng:           s.lng || undefined,
        googlePlaceId: s.placeId,
        photoUrl:      s.photoUrl ?? undefined,
      })
      // XP/insignias/plantilla fuera del camino crítico (sin esperar).
      afterPlaceCreated(tripId).catch(() => {})
      onAdded({
        id, title: s.name, category, sort_order: maxSortOrder + 1,
        address: s.address, lat: s.lat, lng: s.lng,
        googlePlaceId: s.placeId, photoUrl: s.photoUrl,
      })
      // Sin foto (autocompletado directo): se pide en segundo plano y la
      // sincronización en vivo la parchea al escribirse photo_url.
      if (!s.photoUrl) refreshPlacePhoto(id, tripId).catch(() => { /* best-effort */ })
      reset()
    } catch (e) {
      reportAddError(e)
    } finally {
      setLoading(false)
    }
  }

  // Ronda K2 — inserta el hotel de esa noche tal cual (mismos datos que
  // "Volver al hotel" en DayColumn: sin googlePlaceId, Accommodation no lo
  // tiene), en el punto exacto de inserción (maxSortOrder).
  const handleAddHotel = async () => {
    if (!nightStay) return
    setLoading(true)
    try {
      const { id } = await createPlace({
        tripId, dayId, title: nightStay.name, category: 'hotel', maxSortOrder,
        address: nightStay.address ?? undefined,
        lat:     nightStay.lat ?? undefined,
        lng:     nightStay.lng ?? undefined,
      })
      // XP/insignias/plantilla fuera del camino crítico (sin esperar).
      afterPlaceCreated(tripId).catch(() => {})
      onAdded({
        id, title: nightStay.name, category: 'hotel', sort_order: maxSortOrder + 1,
        address: nightStay.address, lat: nightStay.lat, lng: nightStay.lng,
      })
      reset()
    } catch (e) {
      reportAddError(e)
    } finally {
      setLoading(false)
    }
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 w-full px-3 py-2 text-sm text-ink-faint hover:text-brand-400 hover:bg-brand-50 rounded-xl transition-colors"
      >
        <Plus size={15} />
        Agregar actividad
      </button>
    )
  }

  const hasSuggestions = suggestions.length > 0
  const canManualAdd   = title.trim().length >= 2

  return (
    <div className="rounded-xl border border-brand-400/30 bg-brand-50/50 p-3 space-y-2">
      {/* Category selector */}
      <div className="flex gap-1 flex-wrap">
        {CATEGORIES.map(([key, cfg]) => {
          const Icon = cfg.icon
          return (
            <button
              key={key}
              onClick={() => setCategory(key)}
              className={cn(
                'flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs font-medium transition-colors',
                category === key ? `${cfg.bg} ${cfg.text}` : 'text-ink-faint hover:text-ink hover:bg-surface-subtle'
              )}
            >
              <Icon size={12} />
              {cfg.label}
            </button>
          )
        })}
      </div>

      {/* Atajo al hotel de esa noche (Ronda K2) — un tap, sin buscarlo a mano */}
      {nightStay && (
        <button
          onClick={handleAddHotel}
          disabled={loading}
          className="flex items-center gap-2 w-full px-3 py-2 rounded-lg text-sm font-medium text-blue-600 dark:text-blue-300 bg-blue-50 dark:bg-blue-500/10 hover:bg-blue-100 dark:hover:bg-blue-500/20 disabled:opacity-60 transition-colors"
        >
          <BedDouble size={15} className="flex-shrink-0" />
          <span className="truncate">Ir al hotel · {nightStay.name}</span>
        </button>
      )}

      {/* Title input */}
      <div className="flex gap-1.5">
        <div className="relative flex-1">
          <input
            ref={inputRef}
            type="text"
            value={title}
            onChange={e => setTitle(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') {
                e.preventDefault()
                if (hasSuggestions) handlePickSuggestion(suggestions[0])
                else handleManualSubmit()
              }
              if (e.key === 'Escape') { reset(); onCancel?.() }
            }}
            placeholder="Busca un lugar (ej. Shibuya Crossing)…"
            className="w-full pl-3 pr-9 py-2 text-sm bg-surface border border-ink/10 rounded-lg text-ink placeholder:text-ink-faint focus:outline-none focus:ring-2 focus:ring-brand-400/30 focus:border-brand-400 transition-colors"
          />
          {searching && (
            <Loader2
              size={14}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-faint animate-spin"
            />
          )}
        </div>
        <button
          onClick={handleManualSubmit}
          disabled={!canManualAdd || loading}
          className="px-3 py-2 bg-brand-400 text-white text-sm font-semibold rounded-lg hover:bg-brand-500 disabled:opacity-40 transition-colors"
          aria-label="Agregar tal cual"
          title="Agregar tal cual"
        >
          {loading
            ? <span className="w-4 h-4 block rounded-full border-2 border-white/30 border-t-white animate-spin" />
            : <Plus size={16} />}
        </button>
        <button
          onClick={() => { reset(); onCancel?.() }}
          className="px-2 py-2 text-ink-faint hover:text-red-500 rounded-lg bg-surface border border-ink/10 hover:border-red-200 hover:bg-red-50 transition-colors"
          aria-label="Descartar"
          title="Descartar"
        >
          <X size={16} />
        </button>
      </div>

      {/* Autocomplete results */}
      {hasSuggestions && (
        <ul className="rounded-lg border border-ink/10 bg-surface overflow-hidden divide-y divide-ink/[0.06]">
          {suggestions.map(s => (
            <li key={s.placeId}>
              <button
                onClick={() => handlePickSuggestion(s)}
                disabled={loading}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 text-left hover:bg-brand-50/60 active:bg-brand-50 transition-colors disabled:opacity-50"
              >
                {s.photoUrl
                  ? (
                    <img
                      src={s.photoUrl}
                      alt=""
                      className="w-10 h-10 rounded-md object-cover flex-shrink-0"
                      loading="lazy"
                    />
                  )
                  : (
                    <div className="w-10 h-10 rounded-md bg-brand-50 flex items-center justify-center flex-shrink-0">
                      <MapPin size={14} className="text-brand-400" />
                    </div>
                  )
                }
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-ink truncate">{s.name}</p>
                  {s.address && (
                    <p className="text-[11px] text-ink-faint truncate">{s.address}</p>
                  )}
                </div>
                <Plus size={14} className="text-ink-faint flex-shrink-0" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* Empty state hint */}
      {!hasSuggestions && !searching && title.trim().length >= 2 && (
        <p className="text-[11px] text-ink-faint">
          Sin coincidencias. Pulsa <span className="font-semibold">+</span> para agregar tal cual lo escribiste.
        </p>
      )}

      {!title && (
        <p className="text-[10.5px] text-ink-faint">
          Escribe el nombre del lugar y elige una sugerencia para guardar foto, dirección y coordenadas.
        </p>
      )}
    </div>
  )
}
