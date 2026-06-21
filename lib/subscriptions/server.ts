import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { TIERS, type Tier } from './tiers'

export interface Subscription {
  user_id: string
  tier:    Tier
  status:  'active' | 'trialing' | 'past_due' | 'canceled' | 'incomplete'
  stripe_customer_id: string | null
  stripe_subscription_id: string | null
  current_period_end: string | null
}

export interface EffectiveSubscription {
  /** The tier the user effectively has access to — accounts for gamification Pro unlocks */
  tier: Tier
  /** The raw tier from billing (without gamification override) */
  baseTier: Tier
  /** True when the user is on a "real" paid plan vs a temporary unlock */
  isPaid: boolean
  /** Unlock window end if currently active, else null */
  proUnlockUntil: string | null
}

export async function getSubscription(userId: string): Promise<Subscription | null> {
  const sb = await createClient()
  const { data } = await sb
    .from('subscriptions')
    .select('user_id, tier, status, stripe_customer_id, stripe_subscription_id, current_period_end')
    .eq('user_id', userId)
    .maybeSingle()
  if (!data) return null
  return data as Subscription
}

/**
 * Resolves the effective tier for the user:
 * 1. If billing tier is paid (pro/agency) AND status is active/trialing → that tier.
 * 2. Else if `user_progress.pro_unlock_until` is in the future → 'pro'.
 * 3. Else 'free'.
 */
export async function getEffectiveSubscription(userId: string): Promise<EffectiveSubscription> {
  const sb = await createClient()
  const [{ data: sub }, { data: prog }] = await Promise.all([
    sb.from('subscriptions').select('tier, status').eq('user_id', userId).maybeSingle(),
    sb.from('user_progress').select('pro_unlock_until').eq('user_id', userId).maybeSingle(),
  ])

  const baseTier: Tier = ((sub?.tier as Tier | undefined) ?? 'free')
  const status            = sub?.status ?? 'active'
  const proUnlockUntilIso = prog?.pro_unlock_until ?? null
  const unlockActive      = !!proUnlockUntilIso && new Date(proUnlockUntilIso) > new Date()

  const billingActive = status === 'active' || status === 'trialing'
  let effective: Tier = 'free'
  if (billingActive && baseTier !== 'free') effective = baseTier
  else if (unlockActive)                    effective = 'pro'

  return {
    tier:    effective,
    baseTier,
    isPaid:  billingActive && baseTier !== 'free',
    proUnlockUntil: unlockActive ? proUnlockUntilIso : null,
  }
}

/** Throws if the user does not have at least the requested tier. Use in server actions. */
export async function requireTier(userId: string, minTier: Tier): Promise<EffectiveSubscription> {
  const order: Tier[] = ['free', 'pro', 'agency']
  const eff = await getEffectiveSubscription(userId)
  if (order.indexOf(eff.tier) >= order.indexOf(minTier)) return eff
  throw new Error(`UPGRADE_REQUIRED:${minTier}`)
}

/**
 * Atomically increments a quota counter and returns the new total.
 * Returns null when the user has no quota row (shouldn't happen post-bootstrap).
 */
export async function consumeQuota(userId: string, kind: 'maps' | 'ai', delta = 1): Promise<number | null> {
  const sb = await createClient()
  const { data, error } = await sb.rpc('consume_quota', { p_user: userId, p_kind: kind, p_delta: delta })
  if (error || data == null) return null
  return data as number
}

/** Returns true if the user can still call this resource given their tier's limit. */
export async function checkQuota(userId: string, kind: 'maps' | 'ai'): Promise<{ allowed: boolean; used: number; limit: number; tier: Tier }> {
  const sb = await createClient()
  const [{ data: quota }, eff] = await Promise.all([
    sb.from('user_quota').select('maps_calls, ai_calls').eq('user_id', userId).maybeSingle(),
    getEffectiveSubscription(userId),
  ])
  const used  = kind === 'maps' ? (quota?.maps_calls ?? 0) : (quota?.ai_calls ?? 0)
  const limit = kind === 'maps' ? TIERS[eff.tier].mapsCallsPerMonth : (eff.tier === 'free' ? 0 : -1)
  const allowed = limit === -1 || used < limit
  return { allowed, used, limit, tier: eff.tier }
}

/**
 * Gate for a single paid third-party call (Google Places/Directions = 'maps',
 * Anthropic = 'ai'). Atomically consumes one unit and returns whether the call
 * may proceed. Call this ONLY on the real-request path (i.e. inside the cache
 * producer), so cache hits stay free.
 *
 * Limits come straight from the tier system (lib/subscriptions/tiers.ts):
 *   maps → TIERS[tier].mapsCallsPerMonth (free = 100/mo)
 *   ai   → free = 0 (Pro-only, matches aiSuggestions:false), pro/agency = unlimited
 * Adjust those numbers to change the policy.
 *
 * Fail-safe: if the user can't be resolved, the call is BLOCKED (returns false).
 * If the atomic counter RPC is unavailable, we allow the call rather than break
 * the product (the cap is a cost guardrail, not an auth boundary).
 */
export async function enforceQuota(kind: 'maps' | 'ai'): Promise<boolean> {
  const sb = await createClient()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return false

  const eff   = await getEffectiveSubscription(user.id)
  const limit = kind === 'maps' ? TIERS[eff.tier].mapsCallsPerMonth : (eff.tier === 'free' ? 0 : -1)
  if (limit === 0)  return false   // feature not included in this tier — don't even consume
  if (limit === -1) { await consumeQuota(user.id, kind); return true } // unlimited, still track usage

  const used = await consumeQuota(user.id, kind) // atomic increment, returns new total
  if (used == null) return true    // counter row missing — don't hard-block on infra hiccup
  return used <= limit
}
