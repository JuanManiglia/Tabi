import { Landmark, Leaf, Utensils, BedDouble, Plane, Ticket, ShoppingBag, Wine, Dumbbell, Sparkles, MapPin } from 'lucide-react'
import { type PlaceCategory } from '@/lib/trips/places'

export const CATEGORY_CONFIG: Record<PlaceCategory, {
  label: string
  icon: React.ElementType
  bg: string
  text: string
  dot: string
}> = {
  attraction: { label: 'Atracción',   icon: Landmark,    bg: 'bg-purple-100 dark:bg-purple-500/15',   text: 'text-purple-600 dark:text-purple-300',   dot: '#a78bfa' },
  nature:     { label: 'Naturaleza',  icon: Leaf,        bg: 'bg-emerald-100 dark:bg-emerald-500/15', text: 'text-emerald-600 dark:text-emerald-300', dot: '#34d399' },
  food:       { label: 'Comida',      icon: Utensils,    bg: 'bg-orange-100 dark:bg-orange-500/15',   text: 'text-orange-600 dark:text-orange-300',   dot: '#fb923c' },
  hotel:      { label: 'Alojamiento', icon: BedDouble,   bg: 'bg-blue-100 dark:bg-blue-500/15',       text: 'text-blue-600 dark:text-blue-300',       dot: '#60a5fa' },
  transport:  { label: 'Transporte',  icon: Plane,       bg: 'bg-sky-100 dark:bg-sky-500/15',         text: 'text-sky-600 dark:text-sky-300',         dot: '#38bdf8' },
  event:      { label: 'Evento',      icon: Ticket,      bg: 'bg-pink-100 dark:bg-pink-500/15',       text: 'text-pink-600 dark:text-pink-300',       dot: '#f472b6' },
  shopping:   { label: 'Compras',     icon: ShoppingBag, bg: 'bg-amber-100 dark:bg-amber-500/15',     text: 'text-amber-600 dark:text-amber-300',     dot: '#fbbf24' },
  nightlife:  { label: 'Noche',       icon: Wine,        bg: 'bg-violet-100 dark:bg-violet-500/15',   text: 'text-violet-600 dark:text-violet-300',   dot: '#a78bfa' },
  sport:      { label: 'Deporte',     icon: Dumbbell,    bg: 'bg-cyan-100 dark:bg-cyan-500/15',       text: 'text-cyan-600 dark:text-cyan-300',       dot: '#22d3ee' },
  wellness:   { label: 'Bienestar',   icon: Sparkles,    bg: 'bg-rose-100 dark:bg-rose-500/15',       text: 'text-rose-600 dark:text-rose-300',       dot: '#fb7185' },
  custom:     { label: 'Otro',        icon: MapPin,      bg: 'bg-surface-subtle',                     text: 'text-ink-muted',                         dot: '#9ca3af' },
}

export const CATEGORIES = Object.entries(CATEGORY_CONFIG) as Array<[PlaceCategory, typeof CATEGORY_CONFIG[PlaceCategory]]>
