'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { generateDays } from '@/lib/trips/utils'
import { type TripExportData, isTripExportData } from '@/lib/trips/export'
import { awardXp, reevaluateBadges } from '@/lib/gamification/server'

interface CreateTripPayload {
  title: string
  destinations: string[]
  startDate: string | null
  endDate: string | null
  coverUrl: string | null
  coverAttribution: string | null
}

// ─── Update day title ────────────────────────────────────────────────────────

export async function updateDayTitle(dayId: string, tripId: string, title: string | null): Promise<void> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('No autenticado')

  const { data: trip } = await supabase.from('trips').select('id').eq('id', tripId).eq('owner_id', user.id).single()
  if (!trip) throw new Error('No autorizado')

  const { error } = await supabase.from('trip_days').update({ title: title || null }).eq('id', dayId)
  if (error) throw error
  revalidatePath(`/trips/${tripId}`)
}

// ─── Override del fin del día (por día) ─────────────────────────────────────

/** `dayEndMin` null = el día vuelve a heredar el fin del día del viaje. */
export async function updateDayEndOverride(dayId: string, tripId: string, dayEndMin: number | null): Promise<void> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('No autenticado')

  const { data: trip } = await supabase.from('trips').select('id').eq('id', tripId).eq('owner_id', user.id).single()
  if (!trip) throw new Error('No autorizado')

  const { error } = await supabase.from('trip_days').update({ day_end_min: dayEndMin }).eq('id', dayId)
  if (error) throw error
  revalidatePath(`/trips/${tripId}`)
}

// ─── Override del inicio del día (por día) ──────────────────────────────────

/** `dayStartMin` null = el día vuelve a heredar el inicio del día del viaje. */
export async function updateDayStartOverride(dayId: string, tripId: string, dayStartMin: number | null): Promise<void> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('No autenticado')

  const { data: trip } = await supabase.from('trips').select('id').eq('id', tripId).eq('owner_id', user.id).single()
  if (!trip) throw new Error('No autorizado')

  const { error } = await supabase.from('trip_days').update({ day_start_min: dayStartMin }).eq('id', dayId)
  if (error) throw error
  revalidatePath(`/trips/${tripId}`)
}

export async function updateTripNotes(tripId: string, notes: string): Promise<void> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')
  const { error } = await supabase
    .from('trips')
    .update({ notes: notes || null })
    .eq('id', tripId)
    .eq('owner_id', user.id)
  if (error) throw error
}

export async function updateTripBudget(tripId: string, budget: number | null, currency: string): Promise<void> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')
  const { error } = await supabase
    .from('trips')
    .update({ budget, currency })
    .eq('id', tripId)
    .eq('owner_id', user.id)
  if (error) throw error
  revalidatePath(`/trips/${tripId}`)
}

/** Ronda O — la moneda del viaje sigue siendo de nivel-viaje (una sola,
 *  compartida por todos los presupuestos personales), pero el IMPORTE ya no
 *  vive en trips.budget (ver app/actions/memberBudgets.ts, upsertMyBudget).
 *  BudgetTab llama a esta función solo para la moneda; mismo gateo
 *  owner-only que updateTripBudget tenía (comportamiento sin cambios). */
export async function updateTripCurrency(tripId: string, currency: string): Promise<void> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')
  const { error } = await supabase
    .from('trips')
    .update({ currency })
    .eq('id', tripId)
    .eq('owner_id', user.id)
  if (error) throw new Error(error.message)
  revalidatePath(`/trips/${tripId}`)
}

export async function createTripAction(payload: CreateTripPayload): Promise<{ id: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  const { data: trip, error } = await supabase
    .from('trips')
    .insert({
      owner_id:          user.id,
      title:             payload.title,
      start_date:        payload.startDate,
      end_date:          payload.endDate,
      cover_url:         payload.coverUrl,
      cover_attribution: payload.coverAttribution,
    })
    .select('id')
    .single()

  if (error) throw error

  const days = generateDays(trip.id, payload.startDate, payload.endDate)
  if (days.length > 0) {
    await supabase.from('trip_days').insert(days)
  }

  if (payload.destinations.length > 0) {
    await supabase.from('trip_destinations').insert(
      payload.destinations.map((city, i) => ({ trip_id: trip.id, city, country: '', sort_order: i }))
    )
  }

  // Gamification: award XP + re-evaluate badges (best-effort)
  try {
    await awardXp(user.id, 'trip_created')
    await reevaluateBadges(user.id)
  } catch { /* best-effort */ }

  revalidatePath('/trips')
  return { id: trip.id }
}

// ─── Clone ────────────────────────────────────────────────────────────────────

export async function cloneTrip(sourceTripId: string): Promise<void> {
  const supabase = await createClient()
  const sb = supabase as any

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('No autenticado')

  const [
    { data: src, error: srcErr },
    { data: srcDests },
    { data: srcDays },
    { data: srcPlaces },
    { data: srcStays },
    { data: srcFlights },
  ] = await Promise.all([
    sb.from('trips').select('title, cover_url, start_date, end_date, currency, budget, notes, template_description, is_template').eq('id', sourceTripId).single(),
    sb.from('trip_destinations').select('city, country, lat, lng, sort_order').eq('trip_id', sourceTripId).order('sort_order'),
    sb.from('trip_days').select('id, day_number, date, title').eq('trip_id', sourceTripId).order('day_number'),
    sb.from('places').select('trip_day_id, title, category, notes, address, lat, lng, google_place_id, photo_url, start_time, end_time, duration_min, duration_source, cost, is_shared, split_count, segment_note, sort_order, starred, next_mode, split_mode').eq('trip_id', sourceTripId).order('sort_order'),
    sb.from('accommodations').select('name, address, lat, lng, check_in_date, check_out_date, check_in_time, check_out_time, confirmation_no, cost, notes').eq('trip_id', sourceTripId),
    sb.from('flights').select('airline, flight_number, departure_airport, departure_city, departure_date, departure_time, arrival_airport, arrival_city, arrival_date, arrival_time, confirmation_no, cost, notes, sort_order').eq('trip_id', sourceTripId).order('sort_order'),
  ])

  if (srcErr || !src) throw new Error('Viaje no encontrado')

  // Don't copy dates when cloning a template — the dates would be stale
  const cloneStart = src.is_template ? null : src.start_date
  const cloneEnd   = src.is_template ? null : src.end_date

  const { data: newTrip, error: tripErr } = await sb
    .from('trips')
    .insert({ owner_id: user.id, title: `${src.title} (copia)`, cover_url: src.cover_url, start_date: cloneStart, end_date: cloneEnd, currency: src.currency, budget: src.budget, notes: src.notes, template_description: src.template_description })
    .select('id')
    .single()
  if (tripErr) throw tripErr

  await _insertClonedData(sb, newTrip.id, srcDests ?? [], srcDays ?? [], srcPlaces ?? [], srcStays ?? [], srcFlights ?? [])

  // Contador "copiada N veces" del detalle de plantilla (RPC porque RLS no
  // deja tocar trips ajenos). Best-effort y ANTES del redirect (que lanza).
  if (src.is_template) {
    try { await sb.rpc('bump_clone_count', { p_trip: sourceTripId }) } catch { /* pre-migración */ }
  }

  revalidatePath('/trips')
  redirect(`/trips/${newTrip.id}`)
}

// ─── Export ───────────────────────────────────────────────────────────────────

export async function exportTripData(tripId: string): Promise<TripExportData> {
  const supabase = await createClient()
  const sb = supabase as any

  const [
    { data: trip, error },
    { data: dests },
    { data: days },
    { data: places },
    { data: stays },
    { data: flights },
  ] = await Promise.all([
    sb.from('trips').select('title, cover_url, start_date, end_date, currency, budget, notes, template_description').eq('id', tripId).single(),
    sb.from('trip_destinations').select('city, country, lat, lng, sort_order').eq('trip_id', tripId).order('sort_order'),
    sb.from('trip_days').select('id, day_number, date, title').eq('trip_id', tripId).order('day_number'),
    sb.from('places').select('trip_day_id, title, category, notes, address, lat, lng, google_place_id, photo_url, start_time, end_time, duration_min, duration_source, cost, is_shared, split_count, segment_note, sort_order, starred, next_mode, split_mode').eq('trip_id', tripId).order('sort_order'),
    sb.from('accommodations').select('name, address, lat, lng, check_in_date, check_out_date, check_in_time, check_out_time, confirmation_no, cost, notes').eq('trip_id', tripId),
    sb.from('flights').select('airline, flight_number, departure_airport, departure_city, departure_date, departure_time, arrival_airport, arrival_city, arrival_date, arrival_time, confirmation_no, cost, notes, sort_order').eq('trip_id', tripId).order('sort_order'),
  ])

  if (error || !trip) throw new Error('Viaje no encontrado')

  const exportDays = (days ?? []).map((d: any) => ({
    day_number: d.day_number,
    date: d.date,
    title: d.title,
    places: (places ?? [])
      .filter((p: any) => p.trip_day_id === d.id)
      .map(({ trip_day_id: _id, ...p }: any) => p),
  }))

  // Wishlist = places not assigned to any day (trip_day_id = NULL)
  const wishlist = (places ?? [])
    .filter((p: any) => !p.trip_day_id)
    .map(({ trip_day_id: _id, ...p }: any) => p)

  return {
    version: 1,
    exported_at: new Date().toISOString(),
    trip: { title: trip.title, cover_url: trip.cover_url, start_date: trip.start_date, end_date: trip.end_date, currency: trip.currency, budget: trip.budget, notes: trip.notes, template_description: trip.template_description ?? null },
    destinations: dests ?? [],
    days: exportDays,
    accommodations: stays ?? [],
    flights: flights ?? [],
    wishlist,
  }
}

// ─── Import ───────────────────────────────────────────────────────────────────

export async function importTrip(raw: unknown): Promise<void> {
  if (!isTripExportData(raw)) throw new Error('Formato de fichero inválido')

  const supabase = await createClient()
  const sb = supabase as any

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('No autenticado')

  const { trip, destinations, days, accommodations, flights } = raw

  const { data: newTrip, error: tripErr } = await sb
    .from('trips')
    .insert({ owner_id: user.id, title: trip.title, cover_url: trip.cover_url, start_date: trip.start_date, end_date: trip.end_date, currency: trip.currency, budget: trip.budget, notes: trip.notes, template_description: trip.template_description })
    .select('id')
    .single()
  if (tripErr) throw tripErr

  // Fake day rows using index as stable key for mapping
  const fakeDays = days.map((d, i) => ({ id: `__import_day_${i}`, day_number: d.day_number, date: d.date, title: d.title }))
  const fakePlaces = [
    ...days.flatMap((d, i) => d.places.map(p => ({ ...p, trip_day_id: `__import_day_${i}` }))),
    // Wishlist places carry a null day so _insertClonedData stores them unassigned
    ...(raw.wishlist ?? []).map(p => ({ ...p, trip_day_id: null })),
  ]

  await _insertClonedData(sb, newTrip.id, destinations, fakeDays, fakePlaces, accommodations, flights)

  revalidatePath('/trips')
  redirect(`/trips/${newTrip.id}`)
}

// ─── Template description ─────────────────────────────────────────────────────

export async function updateTemplateDescription(tripId: string, description: string | null): Promise<void> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('No autenticado')

  const { error } = await supabase
    .from('trips')
    .update({ template_description: description || null })
    .eq('id', tripId)
    .eq('owner_id', user.id)
  if (error) throw error

  revalidatePath(`/trips/${tripId}/settings`)
  revalidatePath('/templates')
}

// ─── Toggle trip public ───────────────────────────────────────────────────────

export async function toggleTripPublic(tripId: string, isPublic: boolean): Promise<void> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('No autenticado')

  const { error } = await (supabase as any)
    .from('trips')
    .update({ is_public: isPublic })
    .eq('id', tripId)
    .eq('owner_id', user.id)
  if (error) throw error
  revalidatePath(`/trips/${tripId}/settings`)
}

// ─── Template toggle ──────────────────────────────────────────────────────────

export async function toggleIsTemplate(tripId: string, isTemplate: boolean): Promise<void> {
  const supabase = await createClient()

  const updates: Record<string, unknown> = { is_template: isTemplate }
  if (isTemplate) updates.is_public = true

  const { error } = await (supabase as any)
    .from('trips')
    .update(updates)
    .eq('id', tripId)

  if (error) throw error
  revalidatePath(`/trips/${tripId}/settings`)
  revalidatePath('/templates')
}

// ─── Internal helper ──────────────────────────────────────────────────────────

async function _insertClonedData(
  sb: any,
  newTripId: string,
  srcDests: any[],
  srcDays: any[],
  srcPlaces: any[],
  srcStays: any[],
  srcFlights: any[],
) {
  if (srcDests.length > 0) {
    await sb.from('trip_destinations').insert(
      srcDests.map((d: any) => ({ trip_id: newTripId, city: d.city, country: d.country ?? '', lat: d.lat, lng: d.lng, sort_order: d.sort_order ?? 0 })),
    )
  }

  const dayIdMap = new Map<string, string>()
  if (srcDays.length > 0) {
    const { data: newDays, error: daysErr } = await sb
      .from('trip_days')
      .insert(srcDays.map((d: any) => ({ trip_id: newTripId, day_number: d.day_number, date: d.date, title: d.title })))
      .select('id, day_number')
    if (daysErr) throw daysErr

    for (const src of srcDays) {
      const match = (newDays as any[]).find((nd: any) => nd.day_number === src.day_number)
      if (match) dayIdMap.set(src.id, match.id)
    }
  }

  const dayPlaces = (srcPlaces ?? [])
    .filter((p: any) => p.trip_day_id && dayIdMap.has(p.trip_day_id))
    .map(({ trip_day_id, id: _id, ...p }: any) => ({
      ...p,
      trip_id: newTripId,
      trip_day_id: dayIdMap.get(trip_day_id),
    }))
  // Wishlist places (trip_day_id = NULL) are carried over unassigned
  const wishlistPlaces = (srcPlaces ?? [])
    .filter((p: any) => !p.trip_day_id)
    .map(({ trip_day_id: _d, id: _id, ...p }: any) => ({
      ...p,
      trip_id: newTripId,
      trip_day_id: null,
    }))
  const placesToInsert = [...dayPlaces, ...wishlistPlaces]
  if (placesToInsert.length > 0) {
    await sb.from('places').insert(placesToInsert)
  }

  if (srcStays.length > 0) {
    await sb.from('accommodations').insert(srcStays.map((s: any) => ({ ...s, id: undefined, trip_id: newTripId })))
  }

  if (srcFlights.length > 0) {
    await sb.from('flights').insert(srcFlights.map((f: any) => ({ ...f, id: undefined, trip_id: newTripId })))
  }
}

// ─── Update trip details ──────────────────────────────────────────────────────

export async function updateTripDetails(tripId: string, payload: {
  title: string
  startDate: string | null
  endDate: string | null
  currency: string
  budget: number | null
  /** Fin del día por defecto del viaje (min desde medianoche). */
  dayEndMin: number
  /** Inicio del día por defecto del viaje (min desde medianoche). */
  dayStartMin: number
}): Promise<void> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('No autenticado')

  const { error } = await supabase
    .from('trips')
    .update({ title: payload.title, start_date: payload.startDate, end_date: payload.endDate, currency: payload.currency, budget: payload.budget, day_end_min: payload.dayEndMin, day_start_min: payload.dayStartMin })
    .eq('id', tripId)
    .eq('owner_id', user.id)
  if (error) throw error

  // Sync trip_days dates based on new start_date
  if (payload.startDate && payload.endDate) {
    const newDays = generateDays(tripId, payload.startDate, payload.endDate)
    const { data: existingDays } = await supabase
      .from('trip_days')
      .select('id, day_number')
      .eq('trip_id', tripId)
      .order('day_number')

    const existing = existingDays ?? []
    const newLen   = newDays.length
    const oldLen   = existing.length

    // Update dates for days that exist in both old and new
    const updates = existing.slice(0, Math.min(oldLen, newLen)).map((d, i) =>
      supabase.from('trip_days').update({ date: newDays[i].date }).eq('id', d.id)
    )
    await Promise.all(updates)

    // Insert new days if trip got longer
    if (newLen > oldLen) {
      await supabase.from('trip_days').insert(
        newDays.slice(oldLen).map(d => ({ ...d, trip_id: tripId }))
      )
    }

    // Delete trailing days if trip got shorter (cascade deletes places)
    if (oldLen > newLen) {
      const idsToDelete = existing.slice(newLen).map(d => d.id)
      await supabase.from('trip_days').delete().in('id', idsToDelete)
    }
  }

  revalidatePath(`/trips/${tripId}`)
  revalidatePath(`/trips/${tripId}/settings`)
  revalidatePath('/trips')
}

// ─── Update trip cover ────────────────────────────────────────────────────────

export async function updateTripCover(tripId: string, coverUrl: string | null, coverAttribution: string | null): Promise<void> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('No autenticado')

  const { error } = await supabase
    .from('trips')
    .update({ cover_url: coverUrl, cover_attribution: coverAttribution })
    .eq('id', tripId)
    .eq('owner_id', user.id)
  if (error) throw error

  revalidatePath(`/trips/${tripId}`)
  revalidatePath(`/trips/${tripId}/settings`)
  revalidatePath('/trips')
}

// ─── Set trip destinations ────────────────────────────────────────────────────

export async function setTripDestinations(tripId: string, destinations: Array<{ city: string; country: string }>): Promise<void> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('No autenticado')

  // Verify ownership
  const { data: trip } = await supabase.from('trips').select('id').eq('id', tripId).eq('owner_id', user.id).single()
  if (!trip) throw new Error('No autorizado')

  await supabase.from('trip_destinations').delete().eq('trip_id', tripId)
  if (destinations.length > 0) {
    await supabase.from('trip_destinations').insert(
      destinations.map((d, i) => ({ trip_id: tripId, city: d.city, country: d.country, sort_order: i }))
    )
  }

  revalidatePath(`/trips/${tripId}`)
  revalidatePath(`/trips/${tripId}/settings`)
  revalidatePath('/trips')
}

// ─── Delete trip ───────────────────────────────────────���──────────────────────

export async function deleteTripAction(tripId: string): Promise<void> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('No autenticado')

  const { error } = await supabase
    .from('trips')
    .delete()
    .eq('id', tripId)
    .eq('owner_id', user.id)
  if (error) throw error

  revalidatePath('/trips')
  redirect('/trips')
}
