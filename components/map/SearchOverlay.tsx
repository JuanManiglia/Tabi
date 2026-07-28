'use client'
import { useState, useRef, useEffect, useCallback } from 'react'
import { useMapsLibrary } from '@vis.gl/react-google-maps'
import { Search, X, ArrowLeft, MapPin } from 'lucide-react'
import { cn } from '@/lib/utils'
import { categoryFromGoogleTypes } from '@/lib/trips/placeCategories'
import { type SelectedPlace } from './MapPanel'

// Sugerencia normalizada: cubre tanto el resultado de la API nueva
// (AutocompleteSuggestion) como el fallback headless (AutocompleteService).
interface Suggestion {
  placeId: string
  mainText: string
  secondaryText: string
}

/**
 * Búsqueda de lugares headless (sin el widget `places.Autocomplete`,
 * deprecado y responsable del congelado del teclado en móvil — ver
 * SearchOverlay). Comparte lógica entre el overlay a pantalla completa
 * (móvil) y el input inline con dropdown (desktop): debounce ~250ms,
 * AutocompleteSuggestion con sessionToken (fallback a AutocompleteService si
 * no está disponible en el runtime), y toPlace()+fetchFields() al elegir.
 */
function usePlaceSearch(onSelect: (place: SelectedPlace) => void) {
  const placesLib = useMapsLibrary('places')
  const [value, setValue] = useState('')
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [loading, setLoading] = useState(false)
  const [selectingId, setSelectingId] = useState<string | null>(null)
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Guarda las PlacePrediction de la API nueva para reusar `toPlace()` al
  // elegir (evita una segunda búsqueda por texto).
  const predictionsRef = useRef<Map<string, google.maps.places.PlacePrediction>>(new Map())

  // Sesión de billing nueva cada vez que se resetea (apertura del overlay,
  // cierre del dropdown de escritorio, etc.).
  const reset = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    setValue('')
    setSuggestions([])
    setSelectingId(null)
    sessionTokenRef.current = null
    predictionsRef.current.clear()
  }, [])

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

  const onChange = useCallback((v: string) => {
    setValue(v)
    if (debounceRef.current) clearTimeout(debounceRef.current)
    if (!v.trim()) { setSuggestions([]); setLoading(false); return }
    debounceRef.current = setTimeout(() => { void runSearch(v.trim()) }, 250)
  }, [runSearch])

  /** true si se resolvió y se llamó a onSelect; false si falló (deja al llamador decidir qué hacer). */
  const selectSuggestion = useCallback(async (s: Suggestion): Promise<boolean> => {
    if (!placesLib || selectingId) return false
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
      return true
    } catch {
      setSelectingId(null)
      return false
    }
  }, [placesLib, selectingId, onSelect])

  return { value, suggestions, loading, selectingId, onChange, selectSuggestion, reset }
}

/** Fila de sugerencia — misma pinta en el overlay móvil y el dropdown de escritorio. */
function SuggestionRow({ s, active, selecting, onPick, dense }: {
  s: Suggestion
  active?: boolean
  selecting: boolean
  onPick: () => void
  /** Compacto para el dropdown de escritorio (menos padding, iconos más pequeños). */
  dense?: boolean
}) {
  return (
    <button
      onClick={onPick}
      disabled={selecting}
      className={cn(
        'w-full flex items-center text-left rounded-xl transition-colors disabled:opacity-50',
        dense ? 'gap-2.5 px-3 py-2.5' : 'gap-3 px-3 py-3',
        active ? 'bg-surface-subtle' : 'hover:bg-ink/[0.04] active:bg-ink/[0.06]',
      )}
    >
      <span className={cn(
        'flex-shrink-0 flex items-center justify-center rounded-full bg-surface-subtle text-ink-faint',
        dense ? 'w-7 h-7' : 'w-8 h-8',
      )}>
        {selecting
          ? <span className="w-3.5 h-3.5 rounded-full border-2 border-brand-400/30 border-t-brand-400 animate-spin" />
          : <MapPin size={dense ? 13 : 14} />}
      </span>
      <span className="min-w-0">
        <span className={cn('block font-semibold text-ink truncate', dense ? 'text-[13px]' : 'text-sm font-medium')}>{s.mainText}</span>
        {s.secondaryText && <span className={cn('block text-ink-faint truncate', dense ? 'text-[11.5px]' : 'text-xs')}>{s.secondaryText}</span>}
      </span>
    </button>
  )
}

interface OverlayProps {
  open: boolean
  onClose: () => void
  onSelect: (place: SelectedPlace) => void
}

/**
 * Pantalla completa de búsqueda — SOLO móvil. Fondo sólido por encima de
 * todo, así el mapa fullscreen no se repinta mientras el teclado nativo
 * anima (esto es lo que evita el congelado, ver W1).
 */
export function SearchOverlay({ open, onClose, onSelect }: OverlayProps) {
  const { value, suggestions, loading, selectingId, onChange, selectSuggestion, reset } = usePlaceSearch(onSelect)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => { if (open) reset() }, [open, reset])

  // Foco diferido (mitigación congelado en móvil): con la APK aún compilada
  // con Keyboard.resize:'native' (hasta recompilar con W5), enfocar el input
  // AL INSTANTE de montar el overlay dispara el teclado nativo justo cuando
  // el mapa todavía está en el árbol de layout, y el resize del WebView lo
  // relayoutea entero. Dando dos frames + ~300ms de margen antes de enfocar,
  // el mapa ya está fuera del layout (display:none, ver MapPanel) y el
  // overlay ya está pintado cuando el teclado empieza a animar. Si el
  // usuario toca el input antes, el foco nativo del navegador funciona igual.
  useEffect(() => {
    if (!open) return
    let raf2 = 0
    let timeoutId = 0
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        timeoutId = window.setTimeout(() => { inputRef.current?.focus() }, 300)
      })
    })
    return () => { cancelAnimationFrame(raf1); cancelAnimationFrame(raf2); clearTimeout(timeoutId) }
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const handleSelect = async (s: Suggestion) => {
    const ok = await selectSuggestion(s)
    if (ok) onClose()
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
            type="text"
            value={value}
            onChange={e => onChange(e.target.value)}
            placeholder="Buscar restaurante, atracción, hotel…"
            className="w-full pl-9 pr-9 py-2.5 bg-surface-subtle border border-ink/10 rounded-xl text-sm text-ink placeholder:text-ink-faint focus:outline-none focus:ring-2 focus:ring-brand-400/30 focus:border-brand-400 transition-colors"
          />
          {value && (
            <button
              onClick={() => onChange('')}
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
          <SuggestionRow
            key={s.placeId}
            s={s}
            selecting={selectingId === s.placeId}
            onPick={() => handleSelect(s)}
          />
        ))}
      </div>
    </div>
  )
}

interface DesktopSearchBarProps {
  onSelect: (place: SelectedPlace) => void
  className?: string
}

/**
 * Búsqueda inline estilo Wanderlog — SOLO escritorio (md+). El input se
 * queda donde está la barra, sobre el mapa, sin ocultarlo; las sugerencias
 * caen en un dropdown propio anclado debajo. Se cierra con Escape o clic
 * fuera; flechas ↑/↓ + Enter navegan la lista.
 */
export function DesktopSearchBar({ onSelect, className }: DesktopSearchBarProps) {
  const { value, suggestions, loading, selectingId, onChange, selectSuggestion, reset } = usePlaceSearch(onSelect)
  const [focused, setFocused] = useState(false)
  const [activeIdx, setActiveIdx] = useState(-1)
  const wrapRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const showDropdown = focused && value.trim().length > 0

  useEffect(() => {
    if (!showDropdown) return
    const onOutside = (e: MouseEvent) => { if (!wrapRef.current?.contains(e.target as Node)) setFocused(false) }
    document.addEventListener('mousedown', onOutside)
    return () => document.removeEventListener('mousedown', onOutside)
  }, [showDropdown])

  useEffect(() => { setActiveIdx(-1) }, [suggestions])

  const handlePick = async (s: Suggestion) => {
    const ok = await selectSuggestion(s)
    if (ok) { setFocused(false); reset(); inputRef.current?.blur() }
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') { setFocused(false); inputRef.current?.blur(); return }
    if (!suggestions.length) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setActiveIdx(i => Math.min(i + 1, suggestions.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActiveIdx(i => Math.max(i - 1, 0)) }
    else if (e.key === 'Enter' && activeIdx >= 0) { e.preventDefault(); void handlePick(suggestions[activeIdx]) }
  }

  return (
    <div ref={wrapRef} className={cn('relative', className)}>
      <div className="relative">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={e => onChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onKeyDown={onKeyDown}
          placeholder="Buscar restaurante, atracción, hotel…"
          className="w-full pl-9 pr-9 py-3 bg-surface/95 backdrop-blur-sm border border-ink/10 rounded-xl text-sm text-ink placeholder:text-ink-faint shadow-card focus:outline-none focus:ring-2 focus:ring-brand-400/30 focus:border-brand-400 transition-colors"
        />
        {value && (
          <button
            onClick={() => { onChange(''); inputRef.current?.focus() }}
            aria-label="Borrar búsqueda"
            className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {showDropdown && (
        <div className="absolute left-0 right-0 top-full mt-1.5 z-20 bg-surface rounded-xl border border-ink/[0.08] shadow-modal max-h-80 overflow-y-auto py-1">
          {loading && suggestions.length === 0 && (
            <p className="px-3 py-3 text-xs text-ink-faint">Buscando…</p>
          )}
          {!loading && suggestions.length === 0 && (
            <p className="px-3 py-3 text-xs text-ink-faint">Sin resultados</p>
          )}
          {suggestions.map((s, i) => (
            <SuggestionRow
              key={s.placeId}
              s={s}
              dense
              active={i === activeIdx}
              selecting={selectingId === s.placeId}
              onPick={() => handlePick(s)}
            />
          ))}
        </div>
      )}
    </div>
  )
}
