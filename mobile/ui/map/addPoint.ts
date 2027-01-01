import { distanceM, insertionIndex } from '@/lib/places/nearby'
import type { LatLng, Poi } from '@/lib/places/nearby'
import { newId, newStopRow } from '@/lib/places/search'
import { DEMO_TRIP_ID } from '../../data/demo'
import { notifyGroup } from '../../data/live'
import type { Stop } from '../../data/places'
import { PHOTO_BASE, searchPlaces } from '../../data/search'
import { mutate } from '../../data/tripStore'

// Margen para dar por bueno el lugar de Google al buscarlo por su nombre.
const SAME_PLACE_M = 150

export const pointOf = (s: { lat: number | null; lng: number | null }): LatLng | null =>
  s.lat != null && s.lng != null ? { lat: s.lat, lng: s.lng } : null

// Añade un punto del mapa al día, «de camino»: como parada o como punto de guía.
// El alta es inmediata; devuelve el id de la fila nueva.
export function addPoint(input: {
  tripId: string
  dayId: string
  poi: Poi
  kind: 'stop' | 'via'
  route: Stop[]
  ends: { start: LatLng | null; end: LatLng | null }
  userId: string | null
}): string {
  const { tripId, dayId, poi, kind, route } = input
  const isDemo = tripId === DEMO_TRIP_ID
  const at = insertionIndex(poi, route.map(pointOf), input.ends)
  const base = newStopRow({ id: newId(), tripId, dayId, sortOrder: at, title: poi.name, photoBase: PHOTO_BASE, via: kind === 'via' })
  const row = { ...base, category: poi.category, lat: poi.lat, lng: poi.lng, ...(!isDemo && input.userId ? { added_by: input.userId } : {}) }
  // Se hace sitio antes de insertar: el resto del día se renumera alrededor.
  route.forEach((s, k) => {
    const order = k < at ? k : k + 1
    if (s.sortOrder !== order) mutate(tripId, { table: 'places', rowId: s.id, kind: 'update', patch: { sort_order: order } })
  })
  mutate(tripId, { table: 'places', rowId: row.id, kind: 'insert', row })
  if (!isDemo) notifyGroup(tripId, 'plan')
  return row.id
}

// Completa una parada recién añadida con la ficha de Google (dirección, foto…)
// si la búsqueda por nombre da con el mismo sitio. Sin red o sin sesión se queda
// como está. `stillThere` evita escribir sobre algo que ya se ha quitado.
export async function enrichStop(tripId: string, rowId: string, poi: Poi, stillThere: () => boolean): Promise<void> {
  if (tripId === DEMO_TRIP_ID) return
  const res = await searchPlaces(poi.name, { lat: poi.lat, lng: poi.lng })
  if (!res.ok || !stillThere()) return
  const hit = res.hits.find(h => h.lat != null && h.lng != null && distanceM(poi, { lat: h.lat, lng: h.lng }) <= SAME_PLACE_M)
  if (!hit) return
  const full = newStopRow({ id: rowId, tripId, dayId: '', sortOrder: 0, hit, photoBase: PHOTO_BASE })
  const patch: Record<string, unknown> = {}
  for (const key of ['title', 'category', 'address', 'lat', 'lng', 'google_place_id', 'photo_url']) patch[key] = full[key]
  // Sin tipo reconocido en Google se conserva el de OpenStreetMap.
  if (patch.category === 'custom') delete patch.category
  mutate(tripId, { table: 'places', rowId, kind: 'update', patch })
}
