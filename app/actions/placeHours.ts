'use server'
import { createClient } from '@/lib/supabase/server'
import { createMemo } from '@/lib/cache/serverMemo'
import { enforceQuota } from '@/lib/subscriptions/server'
import { type OpeningPeriod } from '@/lib/trips/conflicts'

// Horarios de apertura con caché en 3 niveles: memo en proceso (24h) →
// tabla compartida place_hours (30 días, global) → Google Places New.
// Cada consulta real a Google pasa por la cuota del usuario.

const MAPS_KEY  = process.env.GOOGLE_MAPS_SERVER_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY!
const TTL_DAYS  = 30
const MAX_BATCH = 60

export type PlaceHours = { periods?: OpeningPeriod[]; weekdayDescriptions?: string[]; businessStatus?: string } | null

const hoursMemo = createMemo<PlaceHours>(24 * 60 * 60 * 1000)

export async function getOpeningHours(placeIds: string[]): Promise<Record<string, PlaceHours>> {
  const ids = Array.from(new Set(placeIds.filter(Boolean))).slice(0, MAX_BATCH)
  const out: Record<string, PlaceHours> = {}
  if (ids.length === 0) return out

  const missing: string[] = []
  for (const id of ids) {
    const m = hoursMemo.get(id)
    if (m !== undefined) out[id] = m
    else missing.push(id)
  }
  if (missing.length === 0) return out

  const supabase = await createClient()
  const sb = supabase as any

  // L2: caché compartida en Postgres (falla suave pre-migración → todo a fetch).
  const cutoff = Date.now() - TTL_DAYS * 86_400_000
  const toFetch = new Set(missing)
  try {
    const { data: rows } = await sb
      .from('place_hours')
      .select('place_id, hours, fetched_at')
      .in('place_id', missing)
    for (const r of (rows ?? []) as Array<{ place_id: string; hours: PlaceHours; fetched_at: string }>) {
      if (new Date(r.fetched_at).getTime() >= cutoff) {
        out[r.place_id] = r.hours
        hoursMemo.set(r.place_id, r.hours)
        toFetch.delete(r.place_id)
      }
    }
  } catch { /* tabla ausente — seguimos con fetch directo, sin persistir */ }

  await Promise.all(Array.from(toFetch).map(async id => {
    if (!(await enforceQuota('maps', 1))) return
    try {
      // Ronda P (P6) — languageCode=es para que weekdayDescriptions ("Lunes:
      // 9:00–18:00") venga en español. OJO: place_hours es caché COMPARTIDA
      // en Postgres entre todos los usuarios (30 días) — a diferencia de los
      // demás cachés de esta ronda (en memoria o localStorage por
      // dispositivo), una fila ya escrita en inglés antes de este cambio NO
      // se purga aquí (tocar el esquema/migración quedaba fuera de una
      // corrección de idioma) — se queda en inglés hasta que expire sola o
      // se sobreescriba en su próximo fetch. Gap conocido, anotado para quien
      // decida si vale la pena una purga activa.
      const res = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(id)}?languageCode=es`, {
        headers: { 'X-Goog-Api-Key': MAPS_KEY, 'X-Goog-FieldMask': 'regularOpeningHours,businessStatus' },
        cache: 'no-store',
      })
      if (!res.ok) return // id inválido o error transitorio — no se cachea
      const data = await res.json()
      const roh = data?.regularOpeningHours
      const businessStatus: string | undefined = data?.businessStatus
      // Guardamos si hay horarios O un estado de negocio (p. ej. CLOSED_PERMANENTLY,
      // que a menudo viene sin horarios). Respuesta vacía también se cachea para
      // no re-facturar la misma pregunta.
      const hours: PlaceHours = (roh || businessStatus)
        ? {
            periods:             roh?.periods ?? [],
            weekdayDescriptions: roh?.weekdayDescriptions ?? [],
            ...(businessStatus ? { businessStatus } : {}),
          }
        : null
      out[id] = hours
      hoursMemo.set(id, hours)
      try {
        await sb.from('place_hours').upsert({ place_id: id, hours, fetched_at: new Date().toISOString() })
      } catch { /* caché compartida best-effort */ }
    } catch { /* best-effort */ }
  }))

  return out
}
