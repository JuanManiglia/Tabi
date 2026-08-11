'use client'
import { useEffect, useState } from 'react'
import { listAllTripAttachments } from '@/app/actions/attachments'

// Ronda R (R3) — chip de documentos en la cabecera de cada día (DayColumn).
// Varias instancias de DayColumn montan a la vez (una por día del viaje) —
// sin dedupe, cada una pediría la lista COMPLETA de documentos por separado
// (N fetches idénticos para un viaje de N días). Caché en memoria por
// tripId con la promesa COMPARTIDA: la primera instancia que la pide
// dispara el fetch, el resto reusa la misma promesa en vuelo.
const cache = new Map<string, Promise<Record<string, number>>>()

async function fetchCounts(tripId: string): Promise<Record<string, number>> {
  const res = await listAllTripAttachments(tripId)
  if (!res.available) return {}
  const counts: Record<string, number> = {}
  for (const a of res.attachments) {
    if (!a.trip_day_id) continue
    counts[a.trip_day_id] = (counts[a.trip_day_id] ?? 0) + 1
  }
  return counts
}

/** 0 si no hay documentos vinculados a este día, la migración 038 no está
 *  aplicada, o no hay red y nada en caché — el chip simplemente no se pinta. */
export function useDocumentDayCount(tripId: string, dayId: string): number {
  const [count, setCount] = useState(0)
  useEffect(() => {
    let cancelled = false
    let p = cache.get(tripId)
    if (!p) { p = fetchCounts(tripId); cache.set(tripId, p) }
    p.then(counts => { if (!cancelled) setCount(counts[dayId] ?? 0) }).catch(() => {})
    return () => { cancelled = true }
  }, [tripId, dayId])
  return count
}
