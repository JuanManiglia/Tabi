// Plan tiers and limits — single source of truth for pricing logic.
// Numbers locked in via the pricing/quota grill on 2026-05-31.

export type Tier = 'free' | 'pro' | 'agency'

export interface TierLimits {
  /** -1 = unlimited */
  activeTrips:        number
  /** -1 = unlimited */
  placesPerTrip:      number
  /** -1 = unlimited */
  collaborators:      number
  aiSuggestions:      boolean
  directions:         boolean   // "Cómo llegar"
  publishTemplates:   boolean
  customBranding:     boolean
  /** -1 = unlimited; soft cap, shown to user */
  mapsCallsPerMonth:  number
}

export const TIERS: Record<Tier, TierLimits> = {
  free: {
    activeTrips:       2,
    placesPerTrip:     15,
    collaborators:     0,
    aiSuggestions:     false,
    directions:        false,
    publishTemplates:  false,
    customBranding:    false,
    mapsCallsPerMonth: 100,
  },
  pro: {
    activeTrips:       -1,
    placesPerTrip:     -1,
    collaborators:     -1,
    aiSuggestions:     true,
    directions:        true,
    publishTemplates:  false,
    customBranding:    false,
    mapsCallsPerMonth: 5000,
  },
  agency: {
    activeTrips:       -1,
    placesPerTrip:     -1,
    collaborators:     -1,
    aiSuggestions:     true,
    directions:        true,
    publishTemplates:  true,
    customBranding:    true,
    mapsCallsPerMonth: 50000,
  },
}

export interface TierMeta {
  id: Tier
  name: string
  priceMonthly: number        // EUR
  priceYearly: number | null  // EUR; null = same as monthly × 12 or N/A
  blurb: string
  cta: string
  highlight?: boolean
}

export const TIER_META: Record<Tier, TierMeta> = {
  free: {
    id: 'free',
    name: 'Free',
    priceMonthly: 0,
    priceYearly: 0,
    blurb: 'Para probar Tabi y planear tus primeros viajes.',
    cta: 'Empezar gratis',
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    priceMonthly: 4.99,
    priceYearly: 49,
    blurb: 'Para viajeros frecuentes que planean en serio.',
    cta: 'Hacerme Pro',
    highlight: true,
  },
  agency: {
    id: 'agency',
    name: 'Agencias',
    priceMonthly: 29,
    priceYearly: null,
    blurb: 'Para agencias que publican rutas con su marca.',
    cta: 'Contactar',
  },
}

/** Free trips opt-in to template publishing gets a higher places quota. */
export const OPT_IN_PLACES_PER_TRIP = 50

/** Resolves the effective places-per-trip limit for a given trip. */
export function placesPerTripFor(tier: Tier, tripOptedIn: boolean): number {
  if (tier !== 'free') return TIERS[tier].placesPerTrip
  return tripOptedIn ? OPT_IN_PLACES_PER_TRIP : TIERS.free.placesPerTrip
}

export function hasFeature(tier: Tier, feature: keyof TierLimits): boolean {
  const v = TIERS[tier][feature]
  return typeof v === 'boolean' ? v : v !== 0
}

export function isUnlimited(value: number): boolean {
  return value === -1
}
