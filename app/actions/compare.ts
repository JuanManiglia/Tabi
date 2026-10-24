'use server'
// Comparar versiones (Ronda S7). Sin revalidatePath (regla de places.ts): la
// pantalla es la fuente optimista y se actualiza con lo que devuelve cada acción.

import { createClient } from '@/lib/supabase/server'
import { actionResult, dbError, type ActionResult } from '@/lib/actions/result'
import { writeAmountOriginal } from '@/lib/actions/amountOriginal'
import { geocodePlace } from '@/lib/maps/geocode'
import { getEffectiveSubscription } from '@/lib/subscriptions/server'
import { placesPerTripFor } from '@/lib/subscriptions/tiers'
import { type Place } from '@/lib/trips/places'
import { pickKeys, exportRowForInsert, PLACE_EXPORT_KEYS } from '@/lib/trips/export'
import { MAX_GEOCODE_PER_CALL, matchWishlist, buildRestorePlan, type DayPlan, type SnapshotRow } from '@/lib/trips/compare'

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

// ─── Aplicar un día e historial (migración 043) ───────────────────────────────

export type ApplyResult = {
  /** Paradas del día tras aplicar, en orden — la pantalla las usa para parchear. */
  places: Place[]
  /** Foto guardada antes de tocar nada; null si el historial no está disponible. */
  snapshotId: string | null
  /** false = falta aplicar la migración 043: se aplicó, pero sin historial. */
  historyAvailable: boolean
  /** Paradas que salieron del día y están ahora en la Lista de deseos. */
  movedToWishlist: Array<{ id: string; title: string }>
  /** Paradas nuevas creadas (las que no estaban ya en deseos). */
  created: number
}

export type SnapshotInfo = {
  id: string
  label: string
  source: 'compare' | 'restore' | 'optimize' | 'manual'
  createdAt: string
  count: number
}

export type SnapshotList = { available: boolean; snapshots: SnapshotInfo[] }

export type RestoreResult = {
  places: Place[]
  /** Paradas que pasaron a la Lista de deseos al restaurar. */
  wishlist: Place[]
  snapshotId: string | null
  historyAvailable: boolean
}

/** La tabla de historial no existe todavía (043 sin aplicar en Supabase). */
function isMissingTable(error: { code?: string; message?: string }): boolean {
  const msg = error.message ?? ''
  return error.code === '42P01' || error.code === 'PGRST205' || (/trip_day_snapshots/.test(msg) && /exist|schema cache/.test(msg))
}

// Tablas nuevas fuera de los tipos generados, como el resto de acciones.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Sb = any

async function dayRows(sb: Sb, tripId: string, dayId: string): Promise<Place[]> {
  const { data, error } = await sb.from('places').select('*').eq('trip_id', tripId).eq('trip_day_id', dayId).order('sort_order')
  if (error) throw dbError(error)
  return (data ?? []) as Place[]
}

/** Usuario + comprobación de que el día es de este viaje. */
async function authedDay(tripId: string, dayId: string) {
  const supabase = await createClient()
  const sb = supabase as Sb
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('No autenticado')
  const { data: day } = await sb.from('trip_days').select('id').eq('id', dayId).eq('trip_id', tripId).maybeSingle()
  if (!day) throw new Error('Día no encontrado')
  return { sb, user }
}

/** Guarda la foto del día; devuelve su id, o null si falta la migración 043. */
async function saveSnapshot(
  sb: Sb, userId: string, tripId: string, dayId: string, label: string,
  source: SnapshotInfo['source'], rows: Place[],
): Promise<string | null> {
  const { data, error } = await sb
    .from('trip_day_snapshots')
    .insert({ trip_id: tripId, trip_day_id: dayId, label, source, places: rows, created_by: userId })
    .select('id')
    .single()
  if (error) {
    if (isMissingTable(error)) return null
    throw dbError(error) // p. ej. permisos: mejor no tocar nada que tocar sin red de seguridad
  }
  return data.id as string
}

type WriteResult = PromiseLike<{ data: unknown[] | null; error: { message: string; code?: string } | null }>

/** Una UPDATE que no afecta a ninguna fila es un permiso denegado (RLS no da error). */
async function updateRows(query: WriteResult, expected: number) {
  const { data, error } = await query
  if (error) throw dbError(error)
  if ((data?.length ?? 0) < expected) throw new Error('No se pudo escribir en todas las paradas (¿tienes permiso para editar este viaje?)')
}

const FAIL_HINT = ' Si el día quedó a medias, restáuralo desde el historial.'

/**
 * Aplica un plan (de lib/trips/compare.ts → buildDayPlan) a un día. Nunca borra:
 * lo que sale va a la Lista de deseos y lo que entra y ya estaba en deseos se
 * mueve en vez de duplicarse. Antes de tocar nada guarda la foto del día.
 */
export async function applyDayPlan(
  tripId: string,
  dayId: string,
  plan: DayPlan,
  label: string,
): Promise<ActionResult<ApplyResult>> {
  return actionResult(async () => {
    if (!plan || !Array.isArray(plan.keep) || !Array.isArray(plan.add) || !Array.isArray(plan.toWishlist)) {
      throw new Error('Plan inválido')
    }
    if (plan.keep.length + plan.add.length + plan.toWishlist.length > 300) throw new Error('El plan es demasiado grande')
    const { sb, user } = await authedDay(tripId, dayId)

    const rows = await dayRows(sb, tripId, dayId)
    const inDay = new Set(rows.map(r => r.id))
    const keep = plan.keep.filter(k => inDay.has(k.id) && Number.isFinite(k.sortOrder))
    const toWishlist = Array.from(new Set(plan.toWishlist.filter(id => inDay.has(id))))
    const add = plan.add.filter(a => a?.proposed && typeof a.proposed.title === 'string' && Number.isFinite(a.sortOrder))

    // Deseos que ya existen: lo que entra y coincide se MUEVE al día, no se duplica.
    // Se leen antes de mandar nada a deseos para no confundir lo que acaba de salir.
    const { data: wl } = add.length > 0
      ? await sb.from('places').select('*').eq('trip_id', tripId).is('trip_day_id', null)
      : { data: [] }
    const wishMatches = matchWishlist(add, (wl ?? []) as Place[])
    const toCreate = add.filter(a => !wishMatches.has(a.proposedIndex))

    // Tope de lugares del plan (mismo criterio que createPlace).
    if (toCreate.length > 0) {
      const [{ data: trip }, { count }, eff] = await Promise.all([
        sb.from('trips').select('opt_in_explore').eq('id', tripId).maybeSingle(),
        sb.from('places').select('id', { count: 'exact', head: true }).eq('trip_id', tripId),
        getEffectiveSubscription(user.id),
      ])
      const limit = placesPerTripFor(eff.tier, !!trip?.opt_in_explore)
      if (limit !== -1 && (count ?? 0) + toCreate.length > limit) {
        throw new Error(`Aplicar esto crearía ${toCreate.length} lugares nuevos y superarías el límite de tu plan (${limit}).`)
      }
    }

    const snapshotId = await saveSnapshot(sb, user.id, tripId, dayId, label, 'compare', rows)

    try {
      if (toWishlist.length > 0) {
        await updateRows(sb.from('places').update({ trip_day_id: null }).in('id', toWishlist).eq('trip_id', tripId).select('id'), toWishlist.length)
      }
      await Promise.all(keep.map(k =>
        updateRows(sb.from('places').update({ sort_order: k.sortOrder }).eq('id', k.id).eq('trip_id', tripId).select('id'), 1),
      ))
      await Promise.all(add.filter(a => wishMatches.has(a.proposedIndex)).map(a =>
        updateRows(sb.from('places').update({ trip_day_id: dayId, sort_order: a.sortOrder }).eq('id', wishMatches.get(a.proposedIndex)!).eq('trip_id', tripId).select('id'), 1),
      ))
      if (toCreate.length > 0) {
        const entries = toCreate.map(a => {
          const { row, original } = exportRowForInsert(a.proposed, PLACE_EXPORT_KEYS, user.id)
          return { row: { ...row, trip_id: tripId, trip_day_id: dayId, sort_order: a.sortOrder, added_by: user.id }, original }
        })
        const { data: inserted, error } = await sb.from('places').insert(entries.map(e => e.row)).select('id')
        if (error) throw dbError(error)
        // Importe original (042): aparte y best-effort, como en todas las altas.
        await Promise.all(entries.map((e, i) =>
          e.original && inserted?.[i] ? writeAmountOriginal(sb, 'places', inserted[i].id, tripId, e.original) : Promise.resolve(false),
        ))
      }
    } catch (e) {
      throw new Error((e instanceof Error ? e.message : 'Error al aplicar') + (snapshotId ? FAIL_HINT : ''))
    }

    const places = await dayRows(sb, tripId, dayId)
    const titleOf = new Map(rows.map(r => [r.id, r.title]))
    return {
      places,
      snapshotId,
      historyAvailable: snapshotId !== null,
      movedToWishlist: toWishlist.map(id => ({ id, title: titleOf.get(id) ?? '' })),
      created: toCreate.length,
    }
  })
}

/** Versiones guardadas del día, de la más reciente a la más antigua. */
export async function listDaySnapshots(tripId: string, dayId: string): Promise<ActionResult<SnapshotList>> {
  return actionResult(async () => {
    const { sb } = await authedDay(tripId, dayId)
    const { data, error } = await sb
      .from('trip_day_snapshots')
      .select('id, label, source, created_at, places')
      .eq('trip_id', tripId)
      .eq('trip_day_id', dayId)
      .order('created_at', { ascending: false })
      .limit(30)
    if (error) {
      if (isMissingTable(error)) return { available: false, snapshots: [] }
      throw dbError(error)
    }
    type Row = { id: string; label: string; source: SnapshotInfo['source']; created_at: string; places: unknown }
    return {
      available: true,
      snapshots: ((data ?? []) as Row[]).map(r => ({
        id: r.id, label: r.label, source: r.source, createdAt: r.created_at,
        count: Array.isArray(r.places) ? r.places.length : 0,
      })),
    }
  })
}

/**
 * Vuelve a una versión del día. Guarda primero la actual (así restaurar también
 * se puede deshacer); las paradas de la foto que siguen existiendo vuelven al día
 * con su orden, las borradas se reinsertan y las que sobran van a deseos.
 */
export async function restoreDaySnapshot(
  tripId: string,
  dayId: string,
  snapshotId: string,
): Promise<ActionResult<RestoreResult>> {
  return actionResult(async () => {
    const { sb, user } = await authedDay(tripId, dayId)

    const { data: snap, error: snapErr } = await sb
      .from('trip_day_snapshots')
      .select('id, places')
      .eq('id', snapshotId)
      .eq('trip_id', tripId)
      .eq('trip_day_id', dayId)
      .maybeSingle()
    if (snapErr) throw dbError(snapErr)
    if (!snap || !Array.isArray(snap.places)) throw new Error('Esa versión ya no existe')
    const snapRows = snap.places as SnapshotRow[]

    const current = await dayRows(sb, tripId, dayId)
    const { data: existing, error: exErr } = await sb.from('places').select('id').eq('trip_id', tripId).in('id', snapRows.map(r => r.id))
    if (exErr) throw dbError(exErr)
    const plan = buildRestorePlan(snapRows, current, new Set(((existing ?? []) as Array<{ id: string }>).map(r => r.id)))

    const newSnapshotId = await saveSnapshot(sb, user.id, tripId, dayId, 'antes de restaurar', 'restore', current)

    try {
      if (plan.toWishlist.length > 0) {
        await updateRows(sb.from('places').update({ trip_day_id: null }).in('id', plan.toWishlist).eq('trip_id', tripId).select('id'), plan.toWishlist.length)
      }
      await Promise.all(plan.relink.map(r =>
        updateRows(sb.from('places').update({ trip_day_id: dayId, sort_order: r.sortOrder }).eq('id', r.id).eq('trip_id', tripId).select('id'), 1),
      ))
      if (plan.reinsert.length > 0) {
        const entries = plan.reinsert.map(r => {
          const row = pickKeys<Record<string, unknown>>(r, PLACE_EXPORT_KEYS)
          const amount = row.amount_original
          const currency = row.currency_original
          delete row.amount_original
          delete row.currency_original
          const original = typeof amount === 'number' && typeof currency === 'string' && currency ? { amount, currency } : null
          return { id: r.id, row: { ...row, id: r.id, trip_id: tripId, trip_day_id: dayId, sort_order: r.sort_order }, original }
        })
        const { error } = await sb.from('places').insert(entries.map(e => e.row))
        if (error) throw dbError(error)
        await Promise.all(entries.map(e =>
          e.original ? writeAmountOriginal(sb, 'places', e.id, tripId, e.original) : Promise.resolve(false),
        ))
      }
    } catch (e) {
      throw new Error((e instanceof Error ? e.message : 'Error al restaurar') + (newSnapshotId ? FAIL_HINT : ''))
    }

    const places = await dayRows(sb, tripId, dayId)
    let wishlist: Place[] = []
    if (plan.toWishlist.length > 0) {
      const { data } = await sb.from('places').select('*').eq('trip_id', tripId).in('id', plan.toWishlist)
      wishlist = (data ?? []) as Place[]
    }
    return { places, wishlist, snapshotId: newSnapshotId, historyAvailable: newSnapshotId !== null }
  })
}
