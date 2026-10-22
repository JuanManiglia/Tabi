'use client'
import { APIProvider } from '@vis.gl/react-google-maps'

const API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY!
// Constante de módulo: una identidad nueva en cada render haría que APIProvider
// re-ejecute su efecto de carga (sus deps incluyen `libraries`).
const LIBRARIES = ['places']

/**
 * ÚNICO APIProvider de la ficha del viaje (Ronda S6). Antes cada MapPanel
 * (escritorio y hoja móvil) montaba el suyo, así que el itinerario móvil no
 * tenía Places JS hasta abrir la pestaña Mapa. Ahora envuelve toda la ficha:
 * el autocompletado directo de "+ agregar aquí", el mapa y el buscador del
 * mapa comparten el mismo SDK. Props estáticas a propósito (D17).
 *
 * language="es": todo lo que venga de Places (New) — resúmenes, horarios,
 * autocompletado, nombres y direcciones — llega en español sin tocar cada
 * fetchFields. El estado de fallo lo lee MapPanel con useApiLoadingStatus.
 */
export function TripMapsProvider({ children }: { children: React.ReactNode }) {
  return (
    <APIProvider apiKey={API_KEY} libraries={LIBRARIES} language="es">
      {children}
    </APIProvider>
  )
}
