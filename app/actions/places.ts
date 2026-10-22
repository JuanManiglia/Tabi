'use server'
// Regla de este archivo (y de flights/accommodations/wishlist y los overrides de
// día en trips.ts): las actions del viaje NO llaman a `revalidatePath`. La UI de
// TripDetailView es la fuente optimista (items/stays/flights viven allí) y
// revalidar hace que la respuesta de la action incluya el re-render COMPLETO de
// la página en el servidor (~12 consultas + firma de URLs), que es justo lo que
// hacía lentos reordenar, el corazón, la estancia o añadir. Solo se revalida
// donde hay redirect o la pantalla se recarga desde el servidor (crear/clonar/
// borrar viaje, ajustes, plantillas).
import { createClient } from '@/lib/supabase/server'
import { type PlaceCategory } from '@/lib/trips/places'
import { type TravelMode } from '@/lib/trips/routes'
import { type SplitMode } from '@/lib/trips/budget'
import { actionResult, dbError, type ActionResult } from '@/lib/actions/result'
import { writeAmountOriginal } from '@/lib/actions/amountOriginal'
import { type AmountOriginal } from '@/lib/currency/convert'
import { awardXp, reevaluateBadges } from '@/lib/gamification/server'
import { getEffectiveSubscription } from '@/lib/subscriptions/server'
import { placesPerTripFor } from '@/lib/subscriptions/tiers'
import { geocodePlace } from '@/lib/maps/geocode'
import { fetchPlacePhotoUrl } from '@/lib/maps/placePhoto'
import { maybePublishTemplate } from './templates'
import { generateDurationEstimates } from './ai'
import { placesNeedingDuration, splitDwellCacheHits } from '@/lib/trips/aiDurations'

export async function createPlace(payload: {
  tripId: string
  dayId: string
  title: string
  category: PlaceCategory
  maxSortOrder: number
  /** Posición explícita (sort_order es FLOAT8: media entre vecinos, primero - 1,
   *  último + 1). Si no viene, se usa maxSortOrder + 1 como siempre. */
  sortOrder?: number
  address?: string
  lat?: number
  lng?: number
  googlePlaceId?: string
  photoUrl?: string
}): Promise<{ id: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  // Enforce per-tier places-per-trip cap. Opt-in trips get a higher cap on free.
  const [{ data: trip }, { count: existing }, eff] = await Promise.all([
    supabase.from('trips').select('opt_in_explore').eq('id', payload.tripId).maybeSingle(),
    supabase.from('places').select('id', { count: 'exact', head: true }).eq('trip_id', payload.tripId),
    getEffectiveSubscription(user.id),
  ])
  const limit = placesPerTripFor(eff.tier, !!trip?.opt_in_explore)
  if (limit !== -1 && (existing ?? 0) >= limit) {
    throw new Error(`UPGRADE_REQUIRED:places_per_trip:${limit}`)
  }

  const row = {
    trip_id:         payload.tripId,
    trip_day_id:     payload.dayId,
    title:           payload.title,
    category:        payload.category,
    sort_order:      payload.sortOrder ?? payload.maxSortOrder + 1,
    address:         payload.address ?? null,
    lat:             payload.lat ?? null,
    lng:             payload.lng ?? null,
    google_place_id: payload.googlePlaceId ?? null,
    photo_url:       payload.photoUrl ?? null,
  }

  // Ronda R (R6) — autor del lugar (migración 039). Se intenta en el MISMO
  // insert (una sola ida a la base); si added_by todavía no existe (039 sin
  // aplicar: 42703 / PGRST204) se reintenta sin él — degradación real, el
  // lugar se crea igual.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = supabase as any
  let { data, error } = await sb.from('places').insert({ ...row, added_by: user.id }).select('id').single()
  if (error && (error.code === '42703' || error.code === 'PGRST204')) {
    ;({ data, error } = await sb.from('places').insert(row).select('id').single())
  }
  if (error) throw error

  // XP, insignias y publicación de plantilla ya NO van aquí: el cliente llama
  // a afterPlaceCreated(tripId) sin esperar (ver más abajo).
  return { id: data.id as string }
}

/**
 * Trabajo secundario tras añadir una parada: XP + insignias + plantilla.
 * El cliente lo lanza SIN esperar (`void afterPlaceCreated(tripId)`) después de
 * pintar la parada, para que añadir no pague ese encadenado de consultas.
 * Todo best-effort; devuelve ActionResult por la regla D19.
 */
export async function afterPlaceCreated(tripId: string): Promise<ActionResult> {
  return actionResult(async () => {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    try {
      await awardXp(user.id, 'place_added')
      await reevaluateBadges(user.id)
    } catch { /* gamification is best-effort */ }
    // Templates mining: if the trip just crossed the publication threshold, publish it.
    try { await maybePublishTemplate(tripId) } catch { /* best-effort */ }
  })
}

async function updatePlaceExpenseImpl(
  placeId: string,
  cost: number | null,
  isShared: boolean,
  splitCount: number,
  tripId: string,
  /** Ronda O — de quién es el gasto (null = del dueño del viaje). Solo tiene
   *  sentido cuando no es compartido; se guarda igual aunque isShared sea
   *  true (el reparto ÷splitCount manda para el cálculo, no se pierde el dato). */
  paidBy?: string | null,
  /** Ronda R (R7, migración 039) — quiénes participan en el reparto, si se
   *  usó el picker de checkboxes (ExpenseSheet, 2+ miembros). undefined = no
   *  se tocó (deja las filas existentes tal cual); [] o null = "sin
   *  participantes concretos", vuelve al reparto de siempre (÷splitCount
   *  entre todos) borrando cualquier fila previa. */
  splitMemberIds?: string[] | null,
  /** Ronda S2 (migración 040) — modo de reparto explícito ('personal'|
   *  'group'|'per_person'). undefined = no se tocó (llamadas sin el
   *  selector nuevo); se escribe en el MISMO update que cost/is_shared (la
   *  040 se aplica antes del deploy, como 036 con paid_by) y, si viene, MANDA
   *  sobre el isShared recibido (is_shared = splitMode !== 'personal') —
   *  single source of truth para el modo. */
  splitMode?: SplitMode | null,
  /** Ronda S4 (migración 042) — importe original si se tecleó en otra moneda
   *  que la del viaje. undefined = no tocar; null = borrarlo. UPDATE APARTE y
   *  best-effort: sin la 042 el coste se guarda igual. */
  original?: AmountOriginal | null,
): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase
    .from('places')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .update({
      cost,
      is_shared: splitMode !== undefined ? splitMode !== 'personal' : isShared,
      split_count: splitCount,
      ...(paidBy !== undefined && { paid_by: paidBy }),
      ...(splitMode !== undefined && { split_mode: splitMode }),
    } as any)
    .eq('id', placeId)
    .eq('trip_id', tripId)
  // Error PLANO con solo el mensaje (lección Bug D / updatePlaceDuration) —
  // el PostgrestError crudo no sobrevive limpio el límite de la server action.
  if (error) throw dbError(error)

  // Ronda S4 — importe original (migración 042), APARTE y best-effort.
  await writeAmountOriginal(supabase, 'places', placeId, tripId, original)

  // Ronda R (R7) — participantes del reparto (migración 039), APARTE de la
  // escritura principal de arriba (que ya tuvo éxito): si expense_split_members
  // no existe todavía (039 sin aplicar), esto falla solo — el coste/reparto
  // por defecto ya quedó guardado, solo se pierde QUIÉN participa exactamente.
  if (splitMemberIds !== undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const sb = supabase as any
      await sb.from('expense_split_members').delete().eq('parent_type', 'place').eq('parent_id', placeId)
      if (isShared && splitMemberIds && splitMemberIds.length > 0) {
        await sb.from('expense_split_members').insert(
          splitMemberIds.map(userId => ({ parent_type: 'place', parent_id: placeId, trip_id: tripId, user_id: userId })),
        )
      }
    } catch { /* pre-migración 039 — el reparto sigue siendo ÷splitCount entre todos, como hoy */ }
  }
}

/** Devuelve el resultado en vez de lanzar: en producción Next sanitiza los
 *  errores lanzados y el cliente no vería el mensaje real (ver lib/actions/result.ts). */
export async function updatePlaceExpense(...args: Parameters<typeof updatePlaceExpenseImpl>): Promise<ActionResult> {
  return actionResult(() => updatePlaceExpenseImpl(...args))
}

export async function updateSegmentNote(placeId: string, note: string, tripId: string): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase
    .from('places')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .update({ segment_note: note || null } as any)
    .eq('id', placeId)
    .eq('trip_id', tripId)
  if (error) throw error
}

/** ⭐ imprescindible — binaria, compartida con colaboradores (update optimista en el cliente). */
export async function togglePlaceStarred(placeId: string, starred: boolean): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase.from('places').update({ starred }).eq('id', placeId)
  // Error plano (mismo motivo que updatePlaceDuration): el PostgrestError
  // crudo no sobrevive limpio el límite de la server action.
  if (error) throw new Error(error.message)
}

/**
 * Modo de trayecto persistente para el tramo que SALE de `fromPlaceId` (a
 * pie / tren / bus / coche / bici) — sobrevive a recargas y se comparte con
 * colaboradores, en vez de vivir solo en estado de cliente. `mode: null`
 * vuelve al modo por defecto (a pie). Update optimista en el cliente.
 */
export async function updateSegmentMode(fromPlaceId: string, tripId: string, mode: TravelMode | null): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase
    .from('places')
    .update({ next_mode: mode })
    .eq('id', fromPlaceId)
    .eq('trip_id', tripId)
  if (error) throw error
}

/**
 * Estancia manual del usuario para una parada — pisa el default de categoría
 * y cualquier imputación de la IA. `minutes: null` vuelve al default de
 * categoría (botón "Quitar (usar default)" del editor): limpia duration_min
 * Y duration_source, no solo el primero, para no dejar un source='manual'
 * huérfano sin valor. Update optimista en el cliente, con revert si falla.
 */
export async function updatePlaceDuration(placeId: string, tripId: string, minutes: number | null): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase
    .from('places')
    .update({ duration_min: minutes, duration_source: minutes == null ? null : 'manual' })
    .eq('id', placeId)
    .eq('trip_id', tripId)
  // Error PLANO con solo el mensaje — el objeto PostgrestError original no
  // sobrevive limpio el límite de la server action (el cliente acaba viendo
  // el objeto entero volcado como string). Así el toast muestra el mensaje
  // real de Supabase en vez de un dump ilegible.
  if (error) throw new Error(error.message)
}

/**
 * "Ajustar duraciones con IA": rellena duration_min con IA (Haiku) SOLO donde
 * está NULL — nunca pisa una duración puesta a mano. Sin `dayId` corre sobre
 * todo el viaje (paradas ya asignadas a un día; la lista de deseos no tiene
 * cronograma, así que no aplica). Cuota vía generateDurationEstimates.
 *
 * Antes de gastar IA, consulta place_dwell (caché compartida entre viajes,
 * ver migración 032) por google_place_id — un lugar que YA imputó otro
 * viaje/usuario se copia gratis. Escribe siempre duration_source='ai' (nunca
 * 'manual', eso solo lo pone updatePlaceDuration).
 */
export type AdjustedDuration = { id: string; duration_min: number }

/** Lee place_dwell para los google_place_id dados — falla suave (mapa vacío,
 *  todo a IA) si la tabla todavía no existe (pre-migración 032). */
async function dwellCacheLookup(sb: any, googlePlaceIds: string[]): Promise<Map<string, number>> {
  const cache = new Map<string, number>()
  if (!googlePlaceIds.length) return cache
  try {
    const { data } = await sb.from('place_dwell').select('place_id, minutes').in('place_id', googlePlaceIds)
    for (const row of (data ?? []) as Array<{ place_id: string; minutes: number }>) cache.set(row.place_id, row.minutes)
  } catch { /* tabla ausente — todo a IA */ }
  return cache
}

/** Escribe duration_min+source='ai' y, si viene de un google_place_id nuevo
 *  (no de un hit de caché ya existente), alimenta place_dwell — best-effort,
 *  no bloquea la escritura principal si la tabla aún no existe. */
async function applyAiDuration(sb: any, placeId: string, googlePlaceIdToCache: string | null, minutes: number): Promise<boolean> {
  const { error } = await sb.from('places').update({ duration_min: minutes, duration_source: 'ai' }).eq('id', placeId)
  if (error) return false
  if (googlePlaceIdToCache) {
    try { await sb.from('place_dwell').upsert({ place_id: googlePlaceIdToCache, minutes, fetched_at: new Date().toISOString() }) }
    catch { /* caché compartida best-effort */ }
  }
  return true
}

export async function estimateDurationsAI(tripId: string, dayId?: string): Promise<{ adjusted: number; updated: AdjustedDuration[] }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { adjusted: 0, updated: [] }

  const base = supabase
    .from('places')
    .select('id, title, category, address, duration_min, google_place_id')
    .eq('trip_id', tripId)
    .is('duration_min', null)
  const { data, error } = dayId
    ? await base.eq('trip_day_id', dayId)
    : await base.not('trip_day_id', 'is', null)
  if (error || !data?.length) return { adjusted: 0, updated: [] }

  const candidates = placesNeedingDuration(data)
  if (!candidates.length) return { adjusted: 0, updated: [] }

  const sb = supabase as any
  const placeIds = Array.from(new Set(candidates.map(c => c.google_place_id).filter((id): id is string => !!id)))
  const cache = await dwellCacheLookup(sb, placeIds)
  const { hits, misses } = splitDwellCacheHits(candidates, cache)

  const results: (AdjustedDuration | null)[] = []

  // 1) Hits de caché: ya en place_dwell, sin gastar IA — no hace falta re-upsert.
  if (hits.length) {
    const hitResults = await Promise.all(hits.map(async h => {
      const ok = await applyAiDuration(sb, h.id, null, h.duration_min)
      return ok ? { id: h.id, duration_min: h.duration_min } : null
    }))
    results.push(...hitResults)
  }

  // 2) Misses → Haiku (lo existente), luego alimenta la caché compartida.
  if (misses.length) {
    const missCandidates = misses.map(p => ({ id: p.id, title: p.title, category: (p.category ?? 'custom') as PlaceCategory, address: p.address }))
    const estimates = await generateDurationEstimates(missCandidates)
    const missResults = await Promise.all(Object.entries(estimates).map(async ([id, duration_min]) => {
      const src = misses.find(m => m.id === id)
      const ok = await applyAiDuration(sb, id, src?.google_place_id ?? null, duration_min)
      return ok ? { id, duration_min } : null
    }))
    results.push(...missResults)
  }

  const updated = results.filter((r): r is AdjustedDuration => r !== null)
  return { adjusted: updated.length, updated }
}

/**
 * Imputación de estancia para UNA parada recién añadida al itinerario (mapa,
 * búsqueda, wishlist→día, "agregar aquí") — mismo camino caché→IA que
 * estimateDurationsAI pero acotado a un solo lugar, en segundo plano, para no
 * lanzar un barrido del día entero cada vez que se añade un sitio.
 */
export async function estimateDurationForPlace(placeId: string, tripId: string): Promise<AdjustedDuration | null> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  const { data: place } = await supabase
    .from('places')
    .select('id, title, category, address, duration_min, google_place_id')
    .eq('id', placeId)
    .eq('trip_id', tripId)
    .maybeSingle()
  if (!place || place.duration_min != null) return null // ya tiene valor (manual u otra imputación) — intocable

  const sb = supabase as any
  if (place.google_place_id) {
    const cache = await dwellCacheLookup(sb, [place.google_place_id])
    const cached = cache.get(place.google_place_id)
    if (cached != null) {
      const ok = await applyAiDuration(sb, placeId, null, cached)
      if (ok) return { id: placeId, duration_min: cached }
    }
  }

  const estimates = await generateDurationEstimates([
    { id: place.id, title: place.title, category: (place.category ?? 'custom') as PlaceCategory, address: place.address },
  ])
  const duration_min = estimates[place.id]
  if (duration_min == null) return null
  const ok = await applyAiDuration(sb, placeId, place.google_place_id, duration_min)
  if (!ok) return null
  return { id: placeId, duration_min }
}

/**
 * Hora fija de una parada (start_time, "HH:MM"; null = quitarla). El motor de
 * cronograma (estimateArrivals) ya la usa como ancla. Devuelve ActionResult
 * (D19/S4) y no revalida: la UI patchea `items` de forma optimista.
 */
export async function updatePlaceTime(placeId: string, tripId: string, startTime: string | null): Promise<ActionResult> {
  return actionResult(async () => {
    if (startTime !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)) throw new Error('Hora no válida (usa HH:MM)')
    const supabase = await createClient()
    const { error } = await supabase
      .from('places')
      .update({ start_time: startTime })
      .eq('id', placeId)
      .eq('trip_id', tripId)
    if (error) throw dbError(error)
  })
}

export async function updatePlaceNotes(placeId: string, notes: string, tripId: string): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase
    .from('places')
    .update({ notes: notes || null })
    .eq('id', placeId)
  if (error) throw error
}

export async function deletePlace(placeId: string, tripId: string): Promise<void> {
  const supabase = await createClient()
  const { error } = await supabase.from('places').delete().eq('id', placeId)
  if (error) throw error
}

export type BackfilledPlace = {
  id: string
  lat: number
  lng: number
  address: string | null
  google_place_id: string | null
}

/**
 * Self-heal for places saved without coordinates (e.g. the AI assistant ran
 * while geocoding was down). Geocodes up to 30 coord-less places of the trip
 * (quota'd + memoized) and returns the fixed rows so the client can patch its
 * state in place. Best-effort: failures just leave the place as it was.
 */
export async function backfillPlaceCoords(tripId: string): Promise<{ fixed: BackfilledPlace[] }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { fixed: [] }

  const [{ data: trip }, { data: places }] = await Promise.all([
    supabase.from('trips').select('title, destinations:trip_destinations(city)').eq('id', tripId).maybeSingle(),
    supabase.from('places').select('id, title, address, google_place_id').eq('trip_id', tripId).is('lat', null).limit(30),
  ])
  if (!places?.length) return { fixed: [] }

  const cities  = ((trip as any)?.destinations ?? []).map((d: any) => d.city).filter(Boolean).join(', ')
  const context = cities || (trip as any)?.title || ''

  const fixed: BackfilledPlace[] = []
  await Promise.all(places.map(async p => {
    const geo = await geocodePlace(context ? `${p.title}, ${context}` : p.title)
    if (!geo) return
    const patch = {
      lat: geo.lat,
      lng: geo.lng,
      address:         p.address ?? geo.address,
      google_place_id: p.google_place_id ?? geo.placeId,
    }
    const { error } = await supabase.from('places').update(patch).eq('id', p.id)
    if (!error) fixed.push({ id: p.id, ...patch })
  }))

  return { fixed }
}

/**
 * Re-pide la foto de una parada YA guardada — para cuando photo_url apunta a
 * un photo name de Google caducado y la <img> falla al cargar en el cliente
 * (a diferencia de backfillPlacePhotos, que solo repara photo_url IS NULL y
 * por tanto se salta las rotas). Mismo fetchPlacePhotoUrl memoizado+con cuota.
 * Si Google ya no devuelve fotos para ese lugar, escribe photo_url = null
 * explícitamente — la UI cae al fallback de icono y el backfill no lo vuelve
 * a intentar (la respuesta "sin foto" ya queda cacheada en fetchPlacePhotoUrl).
 * Sin gate de ownership (mismo patrón que updateSegmentMode/togglePlaceStarred
 * — RLS decide), un solo intento por parada lo controla el cliente.
 */
export async function refreshPlacePhoto(placeId: string, tripId: string): Promise<string | null> {
  const supabase = await createClient()
  const { data: place } = await supabase
    .from('places')
    .select('google_place_id')
    .eq('id', placeId)
    .eq('trip_id', tripId)
    .maybeSingle()
  if (!place?.google_place_id) return null

  const url = await fetchPlacePhotoUrl(place.google_place_id)
  const { error } = await supabase.from('places').update({ photo_url: url }).eq('id', placeId).eq('trip_id', tripId)
  if (error) return null
  return url
}

export type BackfilledPhoto = { id: string; photo_url: string }

const PHOTO_BACKFILL_BATCH = 20

/**
 * Self-heal para lugares con google_place_id pero sin photo_url — p. ej. una
 * sugerencia guardada antes de que existiera este backfill, o un lugar cuyo
 * place_id vino sin foto en su momento (caso real: "Asakusa Underground").
 * Pide hasta PHOTO_BACKFILL_BATCH lugares sin foto del viaje (quota'd +
 * memoizado) y devuelve las filas arregladas para que el cliente parchee su
 * estado en el sitio. Best-effort: los fallos dejan el lugar como estaba (se
 * reintenta en la próxima carga, tras el guard de 2h del lado del cliente).
 */
export async function backfillPlacePhotos(tripId: string): Promise<{ fixed: BackfilledPhoto[] }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { fixed: [] }

  const { data: places } = await supabase
    .from('places')
    .select('id, google_place_id')
    .eq('trip_id', tripId)
    .is('photo_url', null)
    .not('google_place_id', 'is', null)
    .limit(PHOTO_BACKFILL_BATCH)
  if (!places?.length) return { fixed: [] }

  const fixed: BackfilledPhoto[] = []
  await Promise.all(places.map(async p => {
    if (!p.google_place_id) return
    const url = await fetchPlacePhotoUrl(p.google_place_id)
    if (!url) return
    const { error } = await supabase.from('places').update({ photo_url: url }).eq('id', p.id)
    if (!error) fixed.push({ id: p.id, photo_url: url })
  }))

  return { fixed }
}

// Se llama al soltar un arrastre o al usar "Mover a…". Recibe SOLO las filas
// cuyo día o sort_order cambiaron (el cliente calcula el diff); sort_order es
// FLOAT8, así que mover una parada es una fila con un valor fraccional.
export async function reorderPlaces(payload: {
  tripId: string
  moves: Array<{
    placeId: string
    dayId: string    // new day (may differ from current for cross-day drags)
    sortOrder: number
  }>
}): Promise<void> {
  const supabase = await createClient()
  const results = await Promise.all(
    payload.moves.map(({ placeId, dayId, sortOrder }) =>
      supabase
        .from('places')
        .update({ trip_day_id: dayId, sort_order: sortOrder })
        .eq('id', placeId)
        .eq('trip_id', payload.tripId)
    )
  )
  // Antes se ignoraban los errores y el cliente nunca veía el fallo.
  const failed = results.find(r => r.error)
  if (failed?.error) throw new Error(failed.error.message)
}
