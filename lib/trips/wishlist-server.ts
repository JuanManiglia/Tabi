import { createClient } from '@/lib/supabase/server'
import { type Place } from './places'

const PLACE_SELECT = 'id, trip_id, trip_day_id, title, category, notes, address, lat, lng, google_place_id, photo_url, start_time, end_time, duration_min, duration_source, cost, is_shared, split_count, segment_note, sort_order, starred, next_mode, split_mode'

export async function getWishlistPlaces(tripId: string): Promise<Place[]> {
  const supabase = await createClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from('places')
    .select(PLACE_SELECT)
    .eq('trip_id', tripId)
    .is('trip_day_id', null)
    .order('sort_order')
  if (error) throw error
  const places = (data ?? []) as Place[]

  // Ronda R (R6) — autor del deseo + fecha (migración 039), best-effort y en
  // una consulta APARTE del fetch principal de arriba: si falla (039 sin
  // aplicar), la lista de deseos entera sigue funcionando igual, solo se
  // queda sin "Añadido por" — la sección no depende de esto para existir
  // (page.tsx ya envuelve getWishlistPlaces entera en un .catch(() => []),
  // pero ESE catch es para fallos reales, no para degradar un dato opcional).
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: authorRows } = await (supabase as any)
      .from('places')
      .select('id, added_by, created_at')
      .eq('trip_id', tripId)
      .is('trip_day_id', null)
    const byId = new Map(
      ((authorRows ?? []) as { id: string; added_by: string | null; created_at: string | null }[])
        .map(r => [r.id, r]),
    )
    for (const p of places) {
      const row = byId.get(p.id)
      p.added_by = row?.added_by ?? null
      p.created_at = row?.created_at ?? null
    }
  } catch { /* pre-migración 039 — sin autor, como hoy */ }

  return places
}
