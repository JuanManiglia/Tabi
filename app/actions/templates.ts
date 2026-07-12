'use server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { awardXp, reevaluateBadges } from '@/lib/gamification/server'

const PUBLISH_BONUS_DAYS = 30

interface TripWithCounts {
  id: string
  title: string
  owner_id: string
  start_date: string | null
  end_date: string | null
  is_template: boolean | null
  opt_in_explore: boolean | null
  template_published_at: string | null
  place_count: number
  photo_count: number
  day_count: number
}

/** Sets/clears the opt-in flag on a trip. Trip owner only. */
export async function setTripOptInExplore(tripId: string, optIn: boolean): Promise<void> {
  const sb = await createClient()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  const { data: trip } = await sb.from('trips').select('owner_id').eq('id', tripId).maybeSingle()
  if (!trip || trip.owner_id !== user.id) throw new Error('Forbidden')

  await sb.from('trips').update({
    opt_in_explore:    optIn,
    opt_in_explore_at: optIn ? new Date().toISOString() : null,
  }).eq('id', tripId)

  revalidatePath(`/trips/${tripId}`)
  if (optIn) {
    // Eligible right now? Publish immediately.
    await maybePublishTemplate(tripId).catch(() => {})
  }
}

/**
 * Evaluates a trip against the template-publication threshold and, if it
 * passes, marks it as a public template, awards XP + bonus Pro days.
 * No-op when not opted-in, already published, or below threshold.
 */
export async function maybePublishTemplate(tripId: string): Promise<{ published: boolean; reason?: string }> {
  const sb = await createClient()
  const trip = await fetchTripWithCounts(sb, tripId)
  if (!trip) return { published: false, reason: 'not_found' }
  if (!trip.opt_in_explore) return { published: false, reason: 'not_opted_in' }
  if (trip.template_published_at) return { published: false, reason: 'already_published' }

  // Scoring criteria — from the pricing/templates grill (2026-05-31)
  if (trip.day_count   < 5)  return { published: false, reason: 'too_short' }
  if (trip.place_count < 15) return { published: false, reason: 'too_few_places' }
  const photoRatio = trip.place_count === 0 ? 0 : trip.photo_count / trip.place_count
  if (photoRatio < 0.8)      return { published: false, reason: 'too_few_photos' }

  // Generate a generic template description without exposing private info
  const description = buildTemplateDescription(trip)

  await sb.from('trips').update({
    is_template:           true,
    is_public:             true,
    template_description:  description,
    template_published_at: new Date().toISOString(),
  }).eq('id', tripId)

  // Reward: 30 days of Pro stacked on top of any existing unlock window
  await extendProUnlock(sb, trip.owner_id, PUBLISH_BONUS_DAYS)

  // Gamification: XP + re-evaluate badges (template_published, social, etc.)
  try {
    await awardXp(trip.owner_id, 'template_published')
    await reevaluateBadges(trip.owner_id)
  } catch { /* best-effort */ }

  revalidatePath('/explore')
  revalidatePath('/templates')
  revalidatePath(`/trips/${tripId}`)
  return { published: true }
}

async function fetchTripWithCounts(sb: Awaited<ReturnType<typeof createClient>>, tripId: string): Promise<TripWithCounts | null> {
  const [{ data: trip }, { data: places }, { data: days }] = await Promise.all([
    sb.from('trips').select('id, title, owner_id, start_date, end_date, is_template, opt_in_explore, template_published_at').eq('id', tripId).maybeSingle(),
    sb.from('places').select('photo_url').eq('trip_id', tripId),
    sb.from('trip_days').select('id').eq('trip_id', tripId),
  ])
  if (!trip) return null
  return {
    id:                    trip.id,
    title:                 trip.title,
    owner_id:              trip.owner_id,
    start_date:            trip.start_date,
    end_date:              trip.end_date,
    is_template:           trip.is_template,
    opt_in_explore:        trip.opt_in_explore,
    template_published_at: trip.template_published_at,
    place_count:           places?.length ?? 0,
    photo_count:           places?.filter(p => p.photo_url).length ?? 0,
    day_count:             days?.length ?? 0,
  }
}

function buildTemplateDescription(trip: { day_count: number; place_count: number }): string {
  return `Ruta de ${trip.day_count} días con ${trip.place_count} lugares. Compartida por la comunidad Tabi.`
}

/** Da/quita like a una plantilla pública. null = sin sesión (la UI pide login). */
export async function toggleTemplateLike(tripId: string): Promise<{ liked: boolean; count: number } | null> {
  const sb = await createClient()
  const sbAny = sb as any
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return null

  const { data: existing, error: readErr } = await sbAny
    .from('template_likes').select('trip_id').eq('trip_id', tripId).eq('user_id', user.id).maybeSingle()
  if (readErr) return { liked: false, count: 0 } // pre-migración

  if (existing) {
    await sbAny.from('template_likes').delete().eq('trip_id', tripId).eq('user_id', user.id)
  } else {
    const { error } = await sbAny.from('template_likes').insert({ trip_id: tripId, user_id: user.id })
    if (error) return { liked: false, count: 0 }
  }

  const { count } = await sbAny
    .from('template_likes').select('*', { count: 'exact', head: true }).eq('trip_id', tripId)
  return { liked: !existing, count: count ?? 0 }
}

async function extendProUnlock(sb: Awaited<ReturnType<typeof createClient>>, userId: string, days: number) {
  const { data: prog } = await sb.from('user_progress').select('pro_unlock_until').eq('user_id', userId).maybeSingle()
  const now    = Date.now()
  const start  = prog?.pro_unlock_until ? Math.max(new Date(prog.pro_unlock_until).getTime(), now) : now
  const until  = new Date(start + days * 86400000).toISOString()
  await sb.from('user_progress').update({ pro_unlock_until: until, updated_at: new Date().toISOString() }).eq('user_id', userId)
}
