'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useMapsLibrary } from '@vis.gl/react-google-maps'
import { type PlaceSuggestion } from '@/app/actions/ai'

// Autocompletado headless de Google Places (sin el widget `places.Autocomplete`,
// deprecado y responsable del congelado del teclado en móvil). Compartido por el
// overlay de búsqueda del mapa (móvil), la barra inline de escritorio y el
// "+ agregar aquí" del itinerario: Places (New) JS con sessionToken y, si el
// runtime no lo trae, fallback a AutocompleteService.
//
// Es seguro fuera de un APIProvider (useMapsLibrary devuelve null): `ready` solo
// pasa a true cuando el SDK de Maps está cargado. Sin SDK (sin red, aún cargando)
// el llamador cae a su camino de servidor.

/** Sugerencia normalizada: cubre la API nueva (AutocompleteSuggestion) y el fallback. */
export interface AutocompleteItem {
  placeId: string
  mainText: string
  secondaryText: string
}

/** Lugar resuelto al elegir una sugerencia: PlaceSuggestion + tipos de Google. */
export type ResolvedPlace = PlaceSuggestion & { types: string[] }

interface Options {
  query: string
  /** Sesga los resultados hacia un punto (radio ~30 km). */
  bias?: { lat: number; lng: number } | null
  /** false = no lanza consultas NI limpia la lista (se conserva mientras está cerrado). */
  enabled?: boolean
  debounceMs?: number
}

const BIAS_RADIUS_M = 30_000

export function usePlaceAutocomplete({ query, bias, enabled = true, debounceMs = 250 }: Options) {
  const placesLib = useMapsLibrary('places')
  const [suggestions, setSuggestions] = useState<AutocompleteItem[]>([])
  const [loading, setLoading] = useState(false)
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null)
  // PlacePrediction de la API nueva: se reusa `toPlace()` al elegir (evita una
  // segunda búsqueda por texto).
  const predictionsRef = useRef<Map<string, google.maps.places.PlacePrediction>>(new Map())
  const reqIdRef = useRef(0)
  const biasLat = bias?.lat ?? null
  const biasLng = bias?.lng ?? null

  useEffect(() => {
    if (!enabled) return
    const q = query.trim()
    if (!q) { reqIdRef.current++; setSuggestions([]); setLoading(false); return }
    if (!placesLib) return
    const myId = ++reqIdRef.current
    setLoading(true)
    const handle = setTimeout(async () => {
      try {
        if (!sessionTokenRef.current) sessionTokenRef.current = new placesLib.AutocompleteSessionToken()
        const sessionToken = sessionTokenRef.current
        const locationBias = biasLat != null && biasLng != null
          ? { center: { lat: biasLat, lng: biasLng }, radius: BIAS_RADIUS_M }
          : undefined

        let mapped: AutocompleteItem[]
        if (typeof placesLib.AutocompleteSuggestion?.fetchAutocompleteSuggestions === 'function') {
          const { suggestions: results } = await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
            input: q, sessionToken, language: 'es', ...(locationBias && { locationBias }),
          })
          if (reqIdRef.current !== myId) return
          predictionsRef.current.clear()
          mapped = []
          for (const s of results) {
            const p = s.placePrediction
            if (!p) continue
            predictionsRef.current.set(p.placeId, p)
            mapped.push({ placeId: p.placeId, mainText: p.mainText?.text ?? p.text.text, secondaryText: p.secondaryText?.text ?? '' })
          }
        } else {
          const svc = new placesLib.AutocompleteService()
          const res = await svc.getPlacePredictions({ input: q, sessionToken, language: 'es', ...(locationBias && { locationBias }) })
          if (reqIdRef.current !== myId) return
          mapped = (res.predictions ?? []).map(p => ({
            placeId: p.place_id,
            mainText: p.structured_formatting?.main_text ?? p.description,
            secondaryText: p.structured_formatting?.secondary_text ?? '',
          }))
        }
        setSuggestions(mapped)
      } catch {
        if (reqIdRef.current === myId) setSuggestions([])
      } finally {
        if (reqIdRef.current === myId) setLoading(false)
      }
    }, debounceMs)
    return () => clearTimeout(handle)
  }, [query, enabled, placesLib, biasLat, biasLng, debounceMs])

  /** Resuelve la sugerencia a un lugar con coordenadas/dirección. null si falla. */
  const resolve = useCallback(async (s: AutocompleteItem): Promise<ResolvedPlace | null> => {
    if (!placesLib) return null
    try {
      const prediction = predictionsRef.current.get(s.placeId)
      const place = prediction ? prediction.toPlace() : new placesLib.Place({ id: s.placeId })
      await place.fetchFields({ fields: ['id', 'displayName', 'formattedAddress', 'location', 'types'] })
      if (!place.location) return null
      // La elegida cierra la sesión de billing: la siguiente búsqueda abre una nueva.
      sessionTokenRef.current = null
      return {
        placeId:  place.id ?? s.placeId,
        name:     place.displayName ?? s.mainText,
        address:  place.formattedAddress ?? s.secondaryText,
        lat:      place.location.lat(),
        lng:      place.location.lng(),
        // La foto no viaja en el autocompletado directo: el alta la rellena en
        // segundo plano (refreshPlacePhoto) y la sincronización en vivo la parchea.
        photoUrl: null,
        types:    place.types ?? [],
      }
    } catch {
      return null
    }
  }, [placesLib])

  /** Fuerza una sesión de billing nueva y olvida las predicciones (p. ej. el "×" del input). */
  const resetSession = useCallback(() => {
    sessionTokenRef.current = null
    predictionsRef.current.clear()
    reqIdRef.current++
    setSuggestions([])
    setLoading(false)
  }, [])

  return { suggestions, loading, ready: !!placesLib, resolve, resetSession }
}
