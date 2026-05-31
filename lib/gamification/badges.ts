import {
  Award, MapPin, Flag, Globe, Users, Camera, Sparkles, Star, Plane,
  Mountain, Utensils, Landmark, Compass, Heart, Trophy,
  type LucideIcon,
} from 'lucide-react'

export type BadgeId =
  | 'first_place' | 'first_trip' | 'trip_complete' | 'template_published'
  | 'places_25' | 'places_100'
  | 'countries_3' | 'countries_10'
  | 'cities_25'
  | 'foodie' | 'naturalist' | 'culture'
  | 'collaborator'
  | 'social' | 'marathonner'
  | 'photo_spot_first' | 'photographer_pro'

export interface BadgeDefinition {
  id: BadgeId
  name: string
  description: string
  icon: LucideIcon
  color: string         // hex (matches CATEGORY_CONFIG.dot palette)
  xpReward: number      // bonus XP awarded when unlocked
  proDays: number       // days of Pro unlocked when earned
}

export const BADGES: Record<BadgeId, BadgeDefinition> = {
  first_place:        { id: 'first_place',        name: 'Primer paso',           description: 'Añadiste tu primer lugar a un viaje.',                icon: MapPin,    color: '#a78bfa', xpReward: 10,  proDays: 1 },
  first_trip:         { id: 'first_trip',         name: 'En marcha',             description: 'Creaste tu primer viaje.',                            icon: Flag,      color: '#fb923c', xpReward: 20,  proDays: 3 },
  trip_complete:      { id: 'trip_complete',      name: 'Misión cumplida',       description: 'Terminaste tu primer viaje.',                         icon: Trophy,    color: '#fbbf24', xpReward: 50,  proDays: 7 },
  template_published: { id: 'template_published', name: 'Inspirador',            description: 'Publicaste tu primer viaje como plantilla pública.',  icon: Sparkles,  color: '#ff6b6b', xpReward: 100, proDays: 30 },

  places_25:          { id: 'places_25',          name: 'Curioso',               description: 'Añadiste 25 lugares en tus viajes.',                  icon: Star,      color: '#34d399', xpReward: 25,  proDays: 1 },
  places_100:         { id: 'places_100',         name: 'Coleccionista',         description: '100 lugares ya forman parte de tu mapa Tabi.',        icon: Award,     color: '#22d3ee', xpReward: 75,  proDays: 7 },

  countries_3:        { id: 'countries_3',        name: 'Sin fronteras',         description: 'Has planeado en 3 países distintos.',                 icon: Globe,     color: '#60a5fa', xpReward: 30,  proDays: 3 },
  countries_10:       { id: 'countries_10',       name: 'Vuelta al mundo',       description: '10 países en tu lista. Increíble.',                   icon: Plane,     color: '#a78bfa', xpReward: 150, proDays: 14 },

  cities_25:          { id: 'cities_25',          name: 'Cosmopolita',           description: '25 ciudades planeadas. Eres de los que no para.',     icon: Landmark,  color: '#fb7185', xpReward: 60,  proDays: 5 },

  foodie:             { id: 'foodie',             name: 'Foodie',                description: '10 lugares gastronómicos en tus rutas.',              icon: Utensils,  color: '#fb923c', xpReward: 25,  proDays: 2 },
  naturalist:         { id: 'naturalist',         name: 'Aventurero natural',    description: '10 espacios naturales descubiertos.',                 icon: Mountain,  color: '#34d399', xpReward: 25,  proDays: 2 },
  culture:            { id: 'culture',            name: 'Apasionado cultural',   description: '10 monumentos y atracciones culturales.',             icon: Compass,   color: '#a78bfa', xpReward: 25,  proDays: 2 },

  collaborator:       { id: 'collaborator',       name: 'Compañero de viaje',    description: 'Invitaste a un amigo a colaborar en un viaje.',       icon: Users,     color: '#60a5fa', xpReward: 20,  proDays: 3 },
  social:             { id: 'social',             name: 'Voz de la comunidad',   description: 'Publicaste 3 plantillas que inspiran a otros.',       icon: Heart,     color: '#ff6b6b', xpReward: 200, proDays: 30 },
  marathonner:        { id: 'marathonner',        name: 'Maratoniano',           description: 'Planeaste un viaje de más de 14 días.',               icon: Camera,    color: '#22d3ee', xpReward: 40,  proDays: 7 },
  photo_spot_first:   { id: 'photo_spot_first',   name: 'Ojo de fotógrafo',      description: 'Compartiste tu primer photo spot con la comunidad.',  icon: Camera,    color: '#22d3ee', xpReward: 30,  proDays: 3 },
  photographer_pro:   { id: 'photographer_pro',   name: 'Fotógrafo Pro',         description: 'Visitaste 10 photo spots de la comunidad.',           icon: Camera,    color: '#a78bfa', xpReward: 100, proDays: 14 },
}

export const BADGE_LIST: BadgeDefinition[] = Object.values(BADGES)

// ─── Levels ───────────────────────────────────────────────────────────────────
// Each level is the XP threshold required to *reach* it.

export interface Level {
  level: number
  name: string
  minXp: number
  color: string
}

export const LEVELS: Level[] = [
  { level: 1, name: 'Explorador novato', minXp: 0,     color: '#9ca3af' },
  { level: 2, name: 'Viajero',           minXp: 100,   color: '#34d399' },
  { level: 3, name: 'Aventurero',        minXp: 500,   color: '#60a5fa' },
  { level: 4, name: 'Leyenda',           minXp: 2000,  color: '#a78bfa' },
  { level: 5, name: 'Maestro Tabi',      minXp: 10000, color: '#ff6b6b' },
]

export function levelForXp(xp: number): Level {
  let current = LEVELS[0]
  for (const l of LEVELS) {
    if (xp >= l.minXp) current = l
    else break
  }
  return current
}

export function nextLevel(level: Level): Level | null {
  return LEVELS.find(l => l.level === level.level + 1) ?? null
}

export function progressInLevel(xp: number): { current: Level; next: Level | null; xpInLevel: number; xpToNext: number; pct: number } {
  const current = levelForXp(xp)
  const next    = nextLevel(current)
  const xpInLevel = xp - current.minXp
  const xpToNext  = next ? next.minXp - current.minXp : 0
  const pct       = next ? Math.min(100, (xpInLevel / xpToNext) * 100) : 100
  return { current, next, xpInLevel, xpToNext, pct }
}

// ─── XP awards table (kept simple, derived from action type) ─────────────────

export const XP_AWARDS = {
  place_added:        5,
  trip_created:       20,
  trip_completed:     50,
  template_published: 200,
  collaborator_invited: 15,
  cost_added:         2,
  photo_spot_added:   30,  // future FASE 2
  photo_spot_visited: 20,  // future FASE 2
} as const

export type XpReason = keyof typeof XP_AWARDS
