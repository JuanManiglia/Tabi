'use client'

// Ronda S7 — el JSON que se sube en "Comparar versiones" se recuerda en el
// navegador, por viaje (IndexedDB compartida, store `compare-proposals`).
// NO va a Supabase: es una propuesta de trabajo, no un dato del viaje. Todo
// best-effort: sin IndexedDB (modo privado, bloqueado) la pantalla funciona
// igual, solo hay que volver a subir el archivo.

import { type TripExportData } from '@/lib/trips/export'
import { openOfflineDb, COMPARE_PROPOSAL_STORE as STORE } from './db'

export interface StoredProposal {
  tripId: string
  savedAt: number
  fileName: string
  data: TripExportData
}

export async function loadProposal(tripId: string): Promise<StoredProposal | null> {
  try {
    const db = await openOfflineDb()
    return await new Promise<StoredProposal | null>((resolve) => {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(tripId)
      req.onsuccess = () => resolve((req.result as StoredProposal | undefined) ?? null)
      req.onerror = () => resolve(null)
    })
  } catch {
    return null
  }
}

export async function saveProposal(tripId: string, fileName: string, data: TripExportData): Promise<boolean> {
  try {
    const db = await openOfflineDb()
    return await new Promise<boolean>((resolve) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).put({ tripId, savedAt: Date.now(), fileName, data } satisfies StoredProposal)
      tx.oncomplete = () => resolve(true)
      tx.onerror = () => resolve(false)
      tx.onabort = () => resolve(false)
    })
  } catch {
    return false
  }
}

export async function clearProposal(tripId: string): Promise<void> {
  try {
    const db = await openOfflineDb()
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).delete(tripId)
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
      tx.onabort = () => resolve()
    })
  } catch { /* best-effort */ }
}
