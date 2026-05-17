import { Landmark, Leaf, Utensils, BedDouble, Plane, Ticket, ShoppingBag, Wine, Dumbbell, Sparkles, MapPin } from 'lucide-react'
import { type PlaceCategory } from '@/lib/trips/places'

export const CATEGORY_CONFIG: Record<PlaceCategory, {
  label: string
  icon: React.ElementType
  bg: string
  text: string
}> = {
  attraction: { label: 'Atracción',   icon: Landmark,    bg: 'bg-purple-100',  text: 'text-purple-600'  },
  nature:     { label: 'Naturaleza',  icon: Leaf,        bg: 'bg-emerald-100', text: 'text-emerald-600' },
  food:       { label: 'Comida',      icon: Utensils,    bg: 'bg-orange-100',  text: 'text-orange-600'  },
  hotel:      { label: 'Alojamiento', icon: BedDouble,   bg: 'bg-blue-100',    text: 'text-blue-600'    },
  transport:  { label: 'Transporte',  icon: Plane,       bg: 'bg-sky-100',     text: 'text-sky-600'     },
  event:      { label: 'Evento',      icon: Ticket,      bg: 'bg-pink-100',    text: 'text-pink-600'    },
  shopping:   { label: 'Compras',     icon: ShoppingBag, bg: 'bg-amber-100',   text: 'text-amber-600'   },
  nightlife:  { label: 'Noche',       icon: Wine,        bg: 'bg-violet-100',  text: 'text-violet-600'  },
  sport:      { label: 'Deporte',     icon: Dumbbell,    bg: 'bg-cyan-100',    text: 'text-cyan-600'    },
  wellness:   { label: 'Bienestar',   icon: Sparkles,    bg: 'bg-rose-100',    text: 'text-rose-600'    },
  custom:     { label: 'Otro',        icon: MapPin,      bg: 'bg-surface-subtle', text: 'text-ink-muted' },
}

export const CATEGORIES = Object.entries(CATEGORY_CONFIG) as Array<[PlaceCategory, typeof CATEGORY_CONFIG[PlaceCategory]]>
