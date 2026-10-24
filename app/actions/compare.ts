'use server'
// Comparar versiones (Ronda S7). Sin revalidatePath (regla de places.ts): la
// pantalla es la fuente optimista y se actualiza con lo que devuelve cada acción.

import { createClient } from '@/lib/supabase/server'
import { actionResult, type ActionResult } from '@/lib/actions/result'
import { geocodePlace } from '@/lib/maps/geocode'
import { MAX_GEOCODE_PER_CALL } from '@/lib/trips/compare'

export type GeocodeRequest = { d: number; p: number; query: string }
export type GeocodeHit = { d: number; p: number; lat: number; lng: number; placeId: string | null; address: string | null }

/**
 * Localiza paradas del JSON que vienen sin coordenadas. Usa el mismo geocodificador
 * del asistente (cuota de mapas); lo que no se encuentre simplemente no aparece
 * en `found`. Devuelve también cuántas quedaron sin procesar por el tope.
 */
export async function geocodeProposalPlaces(
  tripId: string,
  requests: GeocodeRequest[],
): Promise<ActionResult<{ found: GeocodeHit[]; skipped: number }>> {
  return actionResult(async () => {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('No autenticado')
    // Hay que poder ver el viaje (RLS); el gasto va a la cuota de mapas de quien pide.
    const { data: trip } = await supabase.from('trips').select('id').eq('id', tripId).maybeSingle()
    if (!trip) throw new Error('Viaje no encontrado')

    const batch = requests.slice(0, MAX_GEOCODE_PER_CALL)
    const results = await Promise.all(batch.map(async (r) => {
      const q = r.query.trim()
      if (!q) return null
      const hit = await geocodePlace(q)
      return hit ? { d: r.d, p: r.p, lat: hit.lat, lng: hit.lng, placeId: hit.placeId, address: hit.address } : null
    }))
    return {
      found: results.filter((x): x is GeocodeHit => x !== null),
      skipped: Math.max(0, requests.length - batch.length),
    }
  })
}
