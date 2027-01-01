// Álbum de comidas: fusión de marcas, recuento y orden de los cromos.
// Módulo PURO (sin React ni almacenamiento).
import type { CatalogDish } from '../create/types'

export type DishEntry = {
  dishId: string
  rating: number | null // 1 a 5; null = probado sin nota
  tastedAt: string // YYYY-MM-DD
  updatedAt: number // ms; decide qué versión gana
  deleted?: boolean // quitado del álbum: se conserva la marca para que el borrado viaje
}

export type AlbumCard = { dish: CatalogDish; number: number; total: number; entry: DishEntry | null }
export type AlbumSection = { city: string; tasted: number; total: number; cards: AlbumCard[] }
export type Count = { total: number; tasted: number }

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

// Una entrada por plato: gana la de `updatedAt` mayor; en empate, la local.
export function mergeEntries(local: DishEntry[], remote: DishEntry[]): DishEntry[] {
  const byId = new Map<string, DishEntry>()
  for (const e of local.concat(remote)) {
    const prev = byId.get(e.dishId)
    if (!prev || e.updatedAt > prev.updatedAt) byId.set(e.dishId, e)
  }
  return Array.from(byId.values())
}

// Lo probado, por id de plato (sin los borrados).
export function tastedById(entries: DishEntry[]): Map<string, DishEntry> {
  const out = new Map<string, DishEntry>()
  for (const e of entries) if (!e.deleted) out.set(e.dishId, e)
  return out
}

// Solo cuentan los platos que siguen en el catálogo.
export function albumStats(dishes: CatalogDish[], entries: DishEntry[]): Count & { byCity: Record<string, Count> } {
  const tasted = tastedById(entries)
  const byCity: Record<string, Count> = {}
  let count = 0
  for (const d of dishes) {
    const c = byCity[d.city] ?? (byCity[d.city] = { total: 0, tasted: 0 })
    c.total += 1
    if (tasted.has(d.id)) { c.tasted += 1; count += 1 }
  }
  return { total: dishes.length, tasted: count, byCity }
}

// Ciudades en el orden de `cityOrder` (las que no estén, al final por clave).
// El número de cromo es la posición en su ciudad por `rank` y slug: no depende
// de lo marcado ni de las ciudades que se estén mostrando.
export function sections(dishes: CatalogDish[], entries: DishEntry[], cityOrder: string[]): AlbumSection[] {
  const tasted = tastedById(entries)
  const byCity = new Map<string, CatalogDish[]>()
  for (const d of dishes) {
    const list = byCity.get(d.city)
    if (list) list.push(d)
    else byCity.set(d.city, [d])
  }
  const pos = (city: string) => {
    const i = cityOrder.indexOf(city)
    return i < 0 ? cityOrder.length : i
  }
  return Array.from(byCity.keys())
    .sort((a, b) => pos(a) - pos(b) || cmp(a, b))
    .map(city => {
      const list = byCity.get(city)!.slice().sort((a, b) => a.rank - b.rank || cmp(a.slug, b.slug))
      const cards = list.map((dish, i) => ({ dish, number: i + 1, total: list.length, entry: tasted.get(dish.id) ?? null }))
      return { city, total: cards.length, tasted: cards.filter(c => c.entry != null).length, cards }
    })
}
