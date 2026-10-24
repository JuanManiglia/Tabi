'use client'

// F5 — apertura COMPARTIDA de la BD `tabi-offline` para tripSnapshot.ts
// (store `trip-snapshots`, desde Ronda R) y segmentRoutes.ts (store nuevo
// `segment-routes`). Antes cada módulo abría su propia conexión con su
// propio DB_VERSION — dos `indexedDB.open('tabi-offline', N)` con N distinto
// desde pestañas/módulos distintos dispara `onupgradeneeded` de forma
// impredecible (el navegador solo garantiza una migración ya en curso por
// nombre de BD). Un único punto de apertura + migración evita eso.

const DB_NAME = 'tabi-offline'
const DB_VERSION = 3

export const TRIP_SNAPSHOT_STORE = 'trip-snapshots'
export const SEGMENT_ROUTES_STORE = 'segment-routes'
/** Ronda S7: el JSON subido en "Comparar versiones", uno por viaje (clave tripId). */
export const COMPARE_PROPOSAL_STORE = 'compare-proposals'
/** Índice por `tripId` en `segment-routes` — permite leer todos los
 *  trayectos guardados de un viaje sin recorrer toda la BD. */
export const SEGMENT_ROUTES_TRIP_INDEX = 'tripId'

export function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB no disponible')); return }
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(TRIP_SNAPSHOT_STORE)) {
        db.createObjectStore(TRIP_SNAPSHOT_STORE, { keyPath: 'tripId' })
      }
      if (!db.objectStoreNames.contains(SEGMENT_ROUTES_STORE)) {
        const store = db.createObjectStore(SEGMENT_ROUTES_STORE, { keyPath: 'key' })
        store.createIndex(SEGMENT_ROUTES_TRIP_INDEX, 'tripId', { unique: false })
      }
      if (!db.objectStoreNames.contains(COMPARE_PROPOSAL_STORE)) {
        db.createObjectStore(COMPARE_PROPOSAL_STORE, { keyPath: 'tripId' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}
