'use client'
import { useState, useRef, useEffect, useCallback } from 'react'
import { useMapsLibrary } from '@vis.gl/react-google-maps'
import { Search, X, ArrowLeft, MapPin } from 'lucide-react'
import { categoryFromGoogleTypes } from '@/lib/trips/placeCategories'
import { type SelectedPlace } from './MapPanel'

// Sugerencia normalizada: cubre tanto el resultado de la API nueva
// (AutocompleteSuggestion) como el fallback headless (AutocompleteService).
interface Suggestion {
  placeId: string
  mainText: string
  secondaryText: string
}

interface Props {
  open: boolean
  onClose: () => void
  onSelect: (place: SelectedPlace) => void
}

/**
 * Pantalla completa de búsqueda de lugares, headless (sin el widget
 * `places.Autocomplete`, deprecado y responsable del congelado al abrir el
 * teclado con el mapa fullscreen detrás). Se abre por encima de todo con un
 * fondo sólido, así el mapa no se repinta mientras el teclado nativo anima.
 */
export function SearchOverlay({ open, onClose, onSelect }: Props) {
  const placesLib = useMapsLibrary('places')
  const [value, setValue] = useState('')
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [loading, setLoading] = useState(false)
  const [selectingId, setSelectingId] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Guarda las PlacePrediction de la API nueva para reusar `toPlace()` al
  // elegir (evita una segunda búsqueda por texto).
  const predictionsRef = useRef<Map<string, google.maps.places.PlacePrediction>>(new Map())

  // Reset cada vez que se abre — sesión de billing nueva por apertura.
  useEffect(() => {
    if (!open) return
    setValue('')
    setSuggestions([])
    setSelectingId(null)
    sessionTokenRef.current = null
    predictionsRef.current.clear()
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const runSearch = useCallback(async (query: string) => {
    if (!placesLib) return
    setLoading(true)
    try {
      if (!sessionTokenRef.current) sessionTokenRef.current = new placesLib.AutocompleteSessionToken()
      const sessionToken = sessionTokenRef.current

      const hasNewApi = typeof placesLib.AutocompleteSuggestion?.fetchAutocompleteSuggestions === 'function'
      if (hasNewApi) {
        const { suggestions: results } = await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: query,
          sessionToken,
          language: 'es',
        })
        predictionsRef.current.clear()
        const mapped: Suggestion[] = []
        for (const s of results) {
          const p = s.placePrediction
          if (!p) continue
          predictionsRef.current.set(p.placeId, p)
          mapped.push({
            placeId: p.placeId,
            mainText: p.mainText?.text ?? p.text.text,
            secondaryText: p.secondaryText?.text ?? '',
          })
        }
        setSuggestions(mapped)
      } else {
        // Fallback headless: sin DOM widget, mismo resultado (predicciones por texto).
        const svc = new placesLib.AutocompleteService()
        const res = await svc.getPlacePredictions({ input: query, sessionToken, language: 'es' })
        setSuggestions((res.predictions ?? []).map(p => ({
          placeId: p.place_id,
          mainText: p.structured_formatting?.main_text ?? p.description,
          secondaryText: p.structured_formatting?.secondary_text ?? '',
        })))
      }
    } catch {
      setSuggestions([])
    } finally {
      setLoading(false)
    }
  }, [placesLib])

  const handleChange = (v: string) => {
    setValue(v)
    if (debounceRef.current) clearTimeout(debounceRef.current)
    if (!v.trim()) { setSuggestions([]); setLoading(false); return }
    debounceRef.current = setTimeout(() => { void runSearch(v.trim()) }, 250)
  }

  const handleSelect = async (s: Suggestion) => {
    if (!placesLib || selectingId) return
    setSelectingId(s.placeId)
    try {
      const prediction = predictionsRef.current.get(s.placeId)
      const place = prediction ? prediction.toPlace() : new placesLib.Place({ id: s.placeId })
      await place.fetchFields({ fields: ['id', 'displayName', 'formattedAddress', 'location', 'types'] })
      if (!place.location) throw new Error('sin ubicación')
      const types = place.types ?? []
      onSelect({
        googlePlaceId: place.id ?? s.placeId,
        name:          place.displayName ?? s.mainText,
        address:       place.formattedAddress ?? s.secondaryText,
        lat:           place.location.lat(),
        lng:           place.location.lng(),
        types,
        category:      categoryFromGoogleTypes(types),
        photoUrl: null, photoUrls: [], rating: null, ratingCount: null,
        description: null, phone: null, website: null, googleMapsUrl: null,
      })
      onClose()
    } catch {
      setSelectingId(null)
    }
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[100] bg-surface flex flex-col">
      {/* Cabecera: volver + input propio (sin el widget legacy) */}
      <div
        className="flex-shrink-0 flex items-center gap-2 px-3 pb-2"
        style={{ paddingTop: 'calc(var(--tabi-safe-top, 0px) + 0.75rem)' }}
      >
        <button
          onClick={onClose}
          aria-label="Cerrar búsqueda"
          className="w-9 h-9 flex-shrink-0 flex items-center justify-center rounded-full text-ink-muted hover:text-ink hover:bg-ink/[0.05] transition-colors"
        >
          <ArrowLeft size={18} />
        </button>
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint pointer-events-none" />
          <input
            ref={inputRef}
            autoFocus
            type="text"
            value={value}
            onChange={e => handleChange(e.target.value)}
            placeholder="Buscar restaurante, atracción, hotel…"
            className="w-full pl-9 pr-9 py-2.5 bg-surface-subtle border border-ink/10 rounded-xl text-sm text-ink placeholder:text-ink-faint focus:outline-none focus:ring-2 focus:ring-brand-400/30 focus:border-brand-400 transition-colors"
          />
          {value && (
            <button
              onClick={() => handleChange('')}
              aria-label="Borrar búsqueda"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Sugerencias */}
      <div className="flex-1 overflow-y-auto px-2 pb-4">
        {loading && suggestions.length === 0 && (
          <p className="px-3 py-4 text-xs text-ink-faint">Buscando…</p>
        )}
        {!loading && value.trim() && suggestions.length === 0 && (
          <p className="px-3 py-4 text-xs text-ink-faint">Sin resultados</p>
        )}
        {suggestions.map(s => (
          <button
            key={s.placeId}
            onClick={() => handleSelect(s)}
            disabled={!!selectingId}
            className="w-full flex items-center gap-3 px-3 py-3 text-left rounded-xl hover:bg-ink/[0.04] active:bg-ink/[0.06] transition-colors disabled:opacity-50"
          >
            <span className="w-8 h-8 flex-shrink-0 flex items-center justify-center rounded-full bg-surface-subtle text-ink-faint">
              {selectingId === s.placeId
                ? <span className="w-3.5 h-3.5 rounded-full border-2 border-brand-400/30 border-t-brand-400 animate-spin" />
                : <MapPin size={14} />}
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-medium text-ink truncate">{s.mainText}</span>
              {s.secondaryText && <span className="block text-xs text-ink-faint truncate">{s.secondaryText}</span>}
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}
