'use client'

// Ronda R (R1b) — snapshot de SOLO LECTURA del viaje en IndexedDB, para que
// la ficha del viaje pueda abrir sin red. localStorage se queda corto para
// un viaje con itinerario completo (cuota ~5MB, solo strings, síncrono y
// bloqueante) — IndexedDB es async, sin ese techo, y guarda objetos tal
// cual sin serializar a mano.
//
// FUERA DE ALCANCE v1 (documentado, no una omisión accidental):
//   - Wishlist/diario: secundarios, no bloquean "ver mi plan sin red".
//   - ESCRITURAS offline: fuera de alcance a propósito (v1 es lectura pura,
//     sin colas ni sync — ver mensaje de Ronda R).

import { openOfflineDb, TRIP_SNAPSHOT_STORE as STORE } from './db'

export interface TripSnapshot {
  tripId: string
  savedAt: number
  trip: import('@/lib/trips/queries').TripWithStatus
  itinerary: import('@/lib/trips/places').DayWithPlaces[]
  stays: import('@/lib/trips/accommodations').Accommodation[]
  flights: import('@/lib/trips/flights').Flight[]
  collaborators: import('@/lib/trips/collaborators').Collaborator[]
  ownerProfile: { name: string | null; email: string | null; avatar_url: string | null } | null
  viewerId: string | null
  myRole: 'owner' | import('@/lib/trips/collaborators').CollaboratorRole
  placesLimit: number
  /** Ronda S3 — reservas (coche, tour, entrada, restaurante…), fuente única
   *  en TripDetailView igual que stays/flights desde esta ronda. undefined =
   *  todavía no se guardó ninguna snapshot con este campo (dispositivo que
   *  solo vio versiones anteriores a la S3). */
  bookings?: import('@/app/actions/bookings').TripBooking[]
  /** Ronda R (R3) — lista de documentos del viaje; desde la S3 la escribe
   *  TripDetailView junto al resto (antes DocumentsSection la guardaba con su
   *  propio hook, fetcheando aparte). undefined = todavía no se abrió
   *  Documentos/la ficha con red en este dispositivo — se trata igual que
   *  "sin caché". */
  documents?: import('@/app/actions/attachments').TripAttachment[]
}

/** Best-effort — un dispositivo sin IndexedDB (raro) o una cuota agotada no
 *  debe romper nada en el camino ONLINE normal, así que nunca lanza. */
export async function saveTripSnapshot(snapshot: Omit<TripSnapshot, 'savedAt'>): Promise<void> {
  try {
    const db = await openOfflineDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).put({ ...snapshot, savedAt: Date.now() } satisfies TripSnapshot)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  } catch {
    // best-effort
  }
}

export async function getTripSnapshot(tripId: string): Promise<TripSnapshot | null> {
  try {
    const db = await openOfflineDb()
    const snapshot = await new Promise<TripSnapshot | null>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly')
      const req = tx.objectStore(STORE).get(tripId)
      req.onsuccess = () => resolve((req.result as TripSnapshot | undefined) ?? null)
      req.onerror = () => reject(req.error)
    })
    db.close()
    return snapshot
  } catch {
    return null
  }
}
