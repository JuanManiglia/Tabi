import { describe, expect, it } from 'vitest'
import { albumStats, mergeEntries, sections, type DishEntry } from '../album'
import type { CatalogDish } from '../../create/types'

const dish = (id: string, city: string, rank: 1 | 2 | 3 = 1): CatalogDish => ({
  id, slug: `${city}-${id}`, city, name: id, nameJa: null, kind: 'plato', why: 'x', rank,
  photoUrl: null, photoAuthor: null, photoLicense: null, photoSource: null,
})
const entry = (dishId: string, updatedAt: number, extra: Partial<DishEntry> = {}): DishEntry =>
  ({ dishId, rating: 3, tastedAt: '2026-04-06', updatedAt, ...extra })

const dishes = [dish('c', 'kioto', 2), dish('b', 'osaka'), dish('a', 'osaka', 3), dish('d', 'osaka'), dish('e', 'kioto')]

describe('mergeEntries', () => {
  it('gana la versión más reciente, venga de donde venga', () => {
    const out = mergeEntries(
      [entry('a', 1, { rating: 1 }), entry('b', 5, { rating: 5 })],
      [entry('a', 2, { rating: 4 }), entry('b', 3, { rating: 2 }), entry('c', 1)],
    )
    expect(out.map(e => [e.dishId, e.rating])).toEqual([['a', 4], ['b', 5], ['c', 3]])
  })
  it('en empate se queda la local', () => {
    expect(mergeEntries([entry('a', 1, { rating: 1 })], [entry('a', 1, { rating: 2 })])[0].rating).toBe(1)
  })
  it('un borrado más reciente gana y uno antiguo no', () => {
    expect(mergeEntries([entry('a', 1)], [entry('a', 2, { deleted: true })])[0].deleted).toBe(true)
    expect(mergeEntries([entry('a', 3)], [entry('a', 2, { deleted: true })])[0].deleted).toBeUndefined()
  })
})

describe('albumStats', () => {
  it('cuenta total y por ciudad, sin borrados ni platos fuera del catálogo', () => {
    const s = albumStats(dishes, [entry('b', 1), entry('c', 1), entry('a', 1, { deleted: true }), entry('zz', 1)])
    expect(s).toEqual({ total: 5, tasted: 2, byCity: { kioto: { total: 2, tasted: 1 }, osaka: { total: 3, tasted: 1 } } })
  })
})

describe('sections', () => {
  it('ordena ciudades por la ruta y cromos por rank y slug', () => {
    const out = sections(dishes, [entry('a', 1)], ['kioto', 'osaka'])
    expect(out.map(s => [s.city, s.tasted, s.total])).toEqual([['kioto', 0, 2], ['osaka', 1, 3]])
    expect(out[0].cards.map(c => [c.dish.id, c.number])).toEqual([['e', 1], ['c', 2]])
    expect(out[1].cards.map(c => c.dish.id)).toEqual(['b', 'd', 'a'])
    expect(out[1].cards[2]).toMatchObject({ number: 3, total: 3, entry: { dishId: 'a' } })
  })
  it('las ciudades fuera del orden van al final y el número no cambia al filtrar', () => {
    expect(sections(dishes, [], ['osaka']).map(s => s.city)).toEqual(['osaka', 'kioto'])
    const only = sections(dishes.filter(d => d.city === 'osaka'), [], ['osaka'])
    expect(only[0].cards.map(c => c.number)).toEqual([1, 2, 3])
  })
})
