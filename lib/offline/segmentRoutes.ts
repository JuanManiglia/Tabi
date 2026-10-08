'use client'

// F5 — trayectos del viaje guardados en el dispositivo para que el metro de
// Tokio sin datos siga sabiendo línea, sentido, paradas y tarifa. Misma BD
// que tripSnapshot.ts (`tabi-offline`, ver lib/offline/db.ts), store propio
// `segment-routes` con índice por tripId. Un registro NUNCA se borra solo:
// "lo guardado se muestra siempre" — la frescura es una ETIQUETA
// (lib/trips/segments.ts, segmentFreshness), no un TTL que vacíe el store.

import { openOfflineDb, SEGMENT_ROUTES_STORE as STORE, SEGMENT_ROUTES_TRIP_INDEX as TRIP_INDEX } from './db'
import { decimate } from '@/lib/maps/routeClientCache'
import { type RouteResult } from '@/app/actions/routes'

export interface SegmentRouteRecord {
  key: string
  tripId: string
  fromId: string
  toId: string
  mode: string
  result: RouteResult
  savedAt: number
}

/** Forma que consume la UI (sin tripId/fromId/toId/key — esos ya son la
 *  clave del Record en TripDetailView). Reemplaza al antiguo `segmentTransit`
 *  (solo `DirectionStep[]`): ahora lleva también la tarifa y cuándo se guardó. */
export interface SegmentRoute {
  steps: import('@/app/actions/routes').DirectionStep[]
  fare: import('@/app/actions/routes').Fare | null
  savedAt: number | null
}

function segmentRouteKey(tripId: string, fromId: string, toId: string, mode: string): string {
  return `${tripId}|${fromId}|${toId}|${mode}`
}

/** Best-effort — nunca lanza. Llamada desde DayRouteLayer (tras cada ruta
 *  calculada), DirectionsPanel (origen = parada anterior) y "Guardar los que
 *  faltan" (TripSegmentsOfflineCard). El path se decima igual que la caché de
 *  localStorage para no inflar IndexedDB con geometría redundante. */
export async function saveSegmentRoute(
  tripId: string,
  fromId: string,
  toId: string,
  mode: string,
  result: RouteResult,
): Promise<void> {
  try {
    const db = await openOfflineDb()
    const record: SegmentRouteRecord = {
      key: segmentRouteKey(tripId, fromId, toId, mode),
      tripId, fromId, toId, mode,
      result: { ...result, path: decimate(result.path) },
      savedAt: Date.now(),
    }
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).put(record)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  } catch {
    // best-effort
  }
}

/** Todos los trayectos guardados de un viaje, vía el índice por tripId.
 *  Nunca lanza — un dispositivo sin IndexedDB o una BD aún no migrada
 *  simplemente no tiene nada que hidratar. */
export async function loadTripSegmentRoutes(tripId: string): Promise<SegmentRouteRecord[]> {
  try {
    const db = await openOfflineDb()
    const records = await new Promise<SegmentRouteRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly')
      const req = tx.objectStore(STORE).index(TRIP_INDEX).getAll(tripId)
      req.onsuccess = () => resolve((req.result as SegmentRouteRecord[]) ?? [])
      req.onerror = () => reject(req.error)
    })
    db.close()
    return records
  } catch {
    return []
  }
}

/** Cuántos trayectos de este viaje ya están guardados — usado por
 *  TripSegmentsOfflineCard para la barra "{guardados} de {total}" sin tener
 *  que cargar los registros completos. */
export async function countTripSegmentRoutes(tripId: string): Promise<number> {
  try {
    const db = await openOfflineDb()
    const count = await new Promise<number>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly')
      const req = tx.objectStore(STORE).index(TRIP_INDEX).count(tripId)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    db.close()
    return count
  } catch {
    return 0
  }
}
