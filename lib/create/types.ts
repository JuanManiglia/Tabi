import type { PlaceCategory } from '@/lib/trips/placeTypes'

export const TASTES = ['templos', 'naturaleza', 'comida', 'moderna', 'pop', 'onsen', 'arte', 'compras', 'noche', 'historia'] as const
export type Taste = (typeof TASTES)[number]

export type Pace = 'relajado' | 'equilibrado' | 'intenso'

export type CatalogPhoto = { url: string; author: string | null; license: string | null; source: string | null }

export type CatalogPlace = {
  id: string
  slug: string            // 'tokio-senso-ji'
  city: string            // clave de ciudad, ver cities.ts: 'tokio', 'kioto', ...
  area: string | null     // barrio: 'Asakusa'
  name: string            // 'Sensō-ji'
  nameJa: string | null   // '浅草寺'
  category: PlaceCategory // categoría válida de la tabla places
  tastes: Taste[]         // 1 a 3
  setting: 'interior' | 'exterior' | 'mixto'
  stayMin: number         // tiempo de visita habitual
  why: string             // una frase, máx. 110 caracteres, por qué ir
  lat: number
  lng: number
  googlePlaceId: string | null
  photoUrl: string | null     // URL directa de Wikimedia (upload.wikimedia.org), ancho ~1200
  photoAuthor: string | null
  photoLicense: string | null // 'CC BY-SA 4.0', 'CC0', 'Public domain'...
  photoSource: string | null  // página del archivo en commons.wikimedia.org
  rank: 1 | 2 | 3             // 1 imprescindible, 2 muy recomendable, 3 si te interesa el tema
  // Fotos para el carrusel; la primera es la de portada (la misma que photoUrl).
  photos?: CatalogPhoto[]
  // Parada "de paso": corta, no sale en el mazo; el borrador la intercala sola
  // cuando queda de camino entre dos paradas.
  passing?: boolean
}

export type DishKind = 'plato' | 'dulce' | 'bebida'

// Plato, dulce o bebida típica de una ciudad. No es un sitio: no tiene coordenadas.
export type CatalogDish = {
  id: string; slug: string; city: string; name: string; nameJa: string | null
  kind: DishKind; why: string; rank: 1 | 2 | 3
  photoUrl: string | null; photoAuthor: string | null; photoLicense: string | null; photoSource: string | null
}
