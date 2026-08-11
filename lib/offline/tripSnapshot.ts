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
  /** Ronda R (R3) — lista de documentos (DocumentsSection los guarda con su
   *  propio hook, ver saveDocumentsSnapshot: fetchea aparte, no le llega vía
   *  props a TripDetailView, mismo motivo que bookings quedó fuera de v1).
   *  undefined = todavía no se ha abierto Documentos con red en este
   *  dispositivo — la sección se lo trata igual que "sin caché". */
  documents?: import('@/app/actions/attachments').TripAttachment[]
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

/** Ronda R (R3) — actualiza SOLO `documents` sin pisar el resto de la
 *  snapshot (trip/itinerario/etc. los guarda TripDetailView por su lado,
 *  con su propio ciclo de vida). Lee-modifica-escribe porque `put` en
 *  IndexedDB reemplaza el registro entero, no hace merge. Si todavía no
 *  existe snapshot para este viaje (p. ej. se abrió Documentos antes que la
 *  ficha, caso raro pero posible) no crea una a medias — mejor esperar a
 *  que TripDetailView siembre la base. */
export async function saveDocumentsSnapshot(tripId: string, documents: TripSnapshot['documents']): Promise<void> {
  try {
    const existing = await getTripSnapshot(tripId)
    if (!existing) return
    await saveTripSnapshot({ ...existing, documents })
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
