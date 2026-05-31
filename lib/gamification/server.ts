import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { BADGES, type BadgeId, levelForXp, XP_AWARDS, type XpReason } from './badges'

export interface UserProgress {
  user_id: string
  xp: number
  level: number
  pro_unlock_until: string | null
  badges: BadgeId[]
}

export async function fetchProgress(userId: string): Promise<UserProgress | null> {
  const sb = await createClient()
  const [{ data: prog }, { data: badges }] = await Promise.all([
    sb.from('user_progress').select('user_id, xp, level, pro_unlock_until').eq('user_id', userId).maybeSingle(),
    sb.from('user_badges').select('badge').eq('user_id', userId),
  ])
  if (!prog) return null
  return {
    user_id: prog.user_id,
    xp:      prog.xp,
    level:   prog.level,
    pro_unlock_until: prog.pro_unlock_until,
    badges:  (badges ?? []).map(b => b.badge as BadgeId),
  }
}

/** Adds XP, recomputes level, bumps Pro window on level up. */
export async function awardXp(userId: string, reason: XpReason): Promise<{ xpAdded: number; newXp: number; leveledUp: boolean } | null> {
  const sb       = await createClient()
  const xpAdded  = XP_AWARDS[reason]
  const { data: prog } = await sb
    .from('user_progress')
    .select('xp, pro_unlock_until')
    .eq('user_id', userId)
    .maybeSingle()
  if (!prog) return null

  const newXp     = prog.xp + xpAdded
  const prevLevel = levelForXp(prog.xp).level
  const newLevel  = levelForXp(newXp).level
  const leveledUp = newLevel > prevLevel

  const update: { xp: number; level: number; updated_at: string; pro_unlock_until?: string } = {
    xp: newXp,
    level: newLevel,
    updated_at: new Date().toISOString(),
  }
  if (leveledUp) {
    update.pro_unlock_until = extendPro(prog.pro_unlock_until, (newLevel - prevLevel) * 7)
  }

  await sb.from('user_progress').update(update).eq('user_id', userId)
  return { xpAdded, newXp, leveledUp }
}

/** Awards a single badge if not earned yet. Stacks badge XP + Pro days. */
export async function awardBadge(userId: string, badgeId: BadgeId): Promise<boolean> {
  const sb  = await createClient()
  const def = BADGES[badgeId]

  // Try to insert; UNIQUE(user_id, badge) makes this idempotent
  const { error: insertErr } = await sb.from('user_badges').insert({ user_id: userId, badge: badgeId })
  if (insertErr) return false

  const { data: prog } = await sb
    .from('user_progress')
    .select('xp, pro_unlock_until')
    .eq('user_id', userId)
    .maybeSingle()
  if (!prog) return true

  const newXp    = prog.xp + def.xpReward
  const newLevel = levelForXp(newXp).level
  await sb.from('user_progress').update({
    xp:               newXp,
    level:            newLevel,
    pro_unlock_until: extendPro(prog.pro_unlock_until, def.proDays),
    updated_at:       new Date().toISOString(),
  }).eq('user_id', userId)
  return true
}

export async function awardBadges(userId: string, ids: BadgeId[]): Promise<BadgeId[]> {
  const unlocked: BadgeId[] = []
  for (const id of ids) {
    if (await awardBadge(userId, id)) unlocked.push(id)
  }
  return unlocked
}

/** Re-evaluates all earnable badges for a user based on current data. Idempotent. */
export async function reevaluateBadges(userId: string): Promise<BadgeId[]> {
  const sb = await createClient()
  const { data: stats, error } = await sb.rpc('user_progress_stats', { p_user: userId })
  if (error || !stats || !stats[0]) return []

  const s = stats[0] as {
    place_count: number
    food_count: number
    nature_count: number
    attraction_count: number
    trip_count: number
    completed_trip_count: number
    template_count: number
    country_count: number
    city_count: number
    longest_trip_days: number
    collaborator_count: number
    photo_spots_created: number
    photo_spots_visited: number
  }

  const earn: BadgeId[] = []
  if (s.place_count   >= 1)   earn.push('first_place')
  if (s.trip_count    >= 1)   earn.push('first_trip')
  if (s.completed_trip_count >= 1) earn.push('trip_complete')
  if (s.template_count >= 1)  earn.push('template_published')
  if (s.template_count >= 3)  earn.push('social')
  if (s.place_count   >= 25)  earn.push('places_25')
  if (s.place_count   >= 100) earn.push('places_100')
  if (s.country_count >= 3)   earn.push('countries_3')
  if (s.country_count >= 10)  earn.push('countries_10')
  if (s.city_count    >= 25)  earn.push('cities_25')
  if (s.food_count    >= 10)  earn.push('foodie')
  if (s.nature_count  >= 10)  earn.push('naturalist')
  if (s.attraction_count >= 10) earn.push('culture')
  if (s.collaborator_count >= 1) earn.push('collaborator')
  if (s.longest_trip_days >= 14) earn.push('marathonner')
  if (s.photo_spots_created >= 1) earn.push('photo_spot_first')
  if (s.photo_spots_visited >= 10) earn.push('photographer_pro')

  return await awardBadges(userId, earn)
}

function extendPro(currentIso: string | null, days: number): string {
  const now    = Date.now()
  const start  = currentIso ? Math.max(new Date(currentIso).getTime(), now) : now
  return new Date(start + days * 86400000).toISOString()
}
