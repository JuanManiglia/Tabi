// Buscador de lugares para añadir paradas desde la app nativa.
// Módulo PURO: sin next/*, sin supabase, sin DOM. Lo importan el servidor y el móvil.

import { photoUrl } from '@/lib/places/card'
import { categoryFromGoogleTypes } from '@/lib/trips/placeCategories'

export type PlaceHit = {
  placeId: string
  name: string
  address: string | null
  lat: number | null
  lng: number | null
  types: string[]
  category: string          // una categoría válida de la tabla places
  photoName: string | null  // primer recurso de foto de Google 'places/X/photos/Y' o null
}

export const SEARCH_FIELD_MASK = 'places.id,places.displayName,places.formattedAddress,places.location,places.types,places.photos'

const MAX_HITS = 8
const PHOTO_WIDTH = 400

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

// Respuesta de places:searchText → resultados. Tolerante: descarta los que no tengan id o nombre.
export function toPlaceHits(google: unknown): PlaceHit[] {
  const places = isObj(google) && Array.isArray(google.places) ? google.places : []
  const hits: PlaceHit[] = []
  for (const p of places) {
    if (!isObj(p)) continue
    const placeId = str(p.id)
    const name = isObj(p.displayName) ? str(p.displayName.text) : null
    if (!placeId || !name) continue
    const types = (Array.isArray(p.types) ? p.types : []).filter((s): s is string => typeof s === 'string')
    const firstPhoto = (Array.isArray(p.photos) ? p.photos : []).map(ph => (isObj(ph) ? str(ph.name) : null)).find(n => n !== null) ?? null
    hits.push({
      placeId,
      name,
      address: str(p.formattedAddress),
      lat: isObj(p.location) ? num(p.location.latitude) : null,
      lng: isObj(p.location) ? num(p.location.longitude) : null,
      types,
      category: categoryFromGoogleTypes(types),
      photoName: firstPhoto,
    })
    if (hits.length >= MAX_HITS) break
  }
  return hits
}

// Fila lista para insertar en `places` desde la app. Solo columnas que existen en la tabla.
export function newStopRow(input: {
  id: string
  tripId: string
  dayId: string
  sortOrder: number
  hit?: PlaceHit | null
  title?: string
  photoBase: string
  via?: boolean // punto de guía: 0 minutos, la ruta solo pasa
}): Record<string, unknown> & { id: string } {
  const { hit } = input
  // `is_via` solo se envía cuando es true: la columna puede no existir aún (065).
  const base = { id: input.id, trip_id: input.tripId, trip_day_id: input.dayId, sort_order: input.sortOrder, ...(input.via ? { is_via: true, duration_min: 0 } : {}) }
  if (hit) {
    return {
      ...base,
      title: hit.name,
      category: hit.category,
      address: hit.address,
      lat: hit.lat,
      lng: hit.lng,
      google_place_id: hit.placeId,
      photo_url: hit.photoName ? photoUrl(input.photoBase, hit.photoName, PHOTO_WIDTH) : null,
    }
  }
  return {
    ...base,
    title: (input.title ?? '').trim(),
    category: 'custom',
    address: null,
    lat: null,
    lng: null,
    google_place_id: null,
    photo_url: null,
  }
}

// uuid v4 sin dependencias nativas (Math.random): suficiente para ids de filas creadas en el móvil.
export function newId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.floor(Math.random() * 16)
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
  })
}
