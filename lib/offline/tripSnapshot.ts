'use client'

// Ronda R (R1b) — snapshot de SOLO LECTURA del viaje en IndexedDB, para que
// la ficha del viaje pueda abrir sin red. localStorage se queda corto para
// un viaje con itinerario completo (cuota ~5MB, solo strings, síncrono y
// bloqueante) — IndexedDB es async, sin ese techo, y guarda objetos tal
// cual sin serializar a mano.
//
// FUERA DE ALCANCE v1 (documentado, no una omisión accidental):
//   - Bookings: BookingsSection pide sus propios datos client-side (solo
//     recibe tripId, no le llega nada por props a TripDetailView) — habría
//     que darle su propio hook de snapshot aparte. Se deja para una ronda
//     futura si hace falta ver reservas sin red.
//   - Wishlist/diario: secundarios, no bloquean "ver mi plan sin red".
//   - ESCRITURAS offline: fuera de alcance a propósito (v1 es lectura pura,
//     sin colas ni sync — ver mensaje de Ronda R).

const DB_NAME = 'tabi-offline'
const DB_VERSION = 1
const STORE = 'trip-snapshots'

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
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB no disponible')); return }
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'tripId' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

/** Best-effort — un dispositivo sin IndexedDB (raro) o una cuota agotada no
 *  debe romper nada en el camino ONLINE normal, así que nunca lanza. */
export async function saveTripSnapshot(snapshot: Omit<TripSnapshot, 'savedAt'>): Promise<void> {
  try {
    const db = await openDb()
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
    const db = await openDb()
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
