import { describe, expect, it } from 'vitest'
import { buildDraft, type Draft } from '../draft'
import type { CatalogDish, CatalogPlace, DishKind } from '../types'

const COORDS: Record<string, [number, number]> = {
  tokio: [35.68, 139.76], kioto: [35.01, 135.77], osaka: [34.69, 135.5], nara: [34.69, 135.8], hakone: [35.23, 139.02],
}

function place(slug: string, city: string, o: Partial<CatalogPlace> = {}): CatalogPlace {
  const [lat, lng] = COORDS[city] ?? [35, 135]
  return {
    id: slug, slug, city, area: null, name: slug, nameJa: null, category: 'attraction', tastes: ['templos'],
    setting: 'exterior', stayMin: 120, why: 'x', lat, lng, googlePlaceId: null,
    photoUrl: null, photoAuthor: null, photoLicense: null, photoSource: null, rank: 2, ...o,
  }
}

function dish(slug: string, city: string, kind: DishKind = 'plato', rank: 1 | 2 | 3 = 2): CatalogDish {
  return {
    id: slug, slug, city, name: slug, nameJa: null, kind, why: 'x', rank,
    photoUrl: null, photoAuthor: null, photoLicense: null, photoSource: null,
  }
}

const many = (city: string, n: number) => Array.from({ length: n }, (_, i) => place(`${city}${i}`, city))
const daysOf = (r: Draft, city: string) => r.days.filter(d => d.city === city).length
const stops = (r: Draft) => r.days.flatMap(d => d.stops)
const stopIds = (r: Draft) => stops(r).map(s => s.place.id)
const cityNames = (r: Draft) => r.cityDays.map(c => c.city)
const pace = 'equilibrado' as const

describe('buildDraft · ciudades elegidas', () => {
  it('lo marcado en una ciudad no elegida va a la wishlist', () => {
    const r = buildDraft({ liked: [place('t', 'tokio'), place('k', 'kioto')], days: 4, pace, cities: ['tokio'] })
    expect(cityNames(r)).toEqual(['tokio'])
    expect(r.wishlist.map(p => p.id)).toEqual(['k'])
    expect(r.days).toHaveLength(4)
  })

  it('una ciudad sin nada marcado se siembra con sus 2 mejores sugerencias', () => {
    const extras = [place('op', 'osaka', { passing: true, stayMin: 15 }), place('o1', 'osaka'), place('o2', 'osaka')]
    const r = buildDraft({ liked: [place('t', 'tokio')], extras, days: 4, pace, cities: ['tokio', 'osaka'] })
    expect(cityNames(r)).toEqual(['tokio', 'osaka'])
    const osaka = stops(r).filter(s => s.place.city === 'osaka' && !s.place.passing)
    expect(osaka.map(s => s.place.id).sort()).toEqual(['o1', 'o2'])
    expect(osaka.every(s => s.suggested)).toBe(true)
    expect(r.wishlist).toEqual([])
  })

  it('una ciudad sin marcados ni sugerencias se ignora', () => {
    const r = buildDraft({ liked: [place('t', 'tokio')], days: 4, pace, cities: ['tokio', 'osaka'] })
    expect(cityNames(r)).toEqual(['tokio'])
  })

  it('funciona aunque no se haya marcado ningún lugar', () => {
    const r = buildDraft({ liked: [], extras: [place('o1', 'osaka')], days: 2, pace, cities: ['osaka'] })
    expect(r.days).toHaveLength(2)
    expect(stops(r).map(s => s.suggested)).toEqual([true])
  })

  it('no se cae ninguna por el tope de bases', () => {
    const liked = [place('t', 'tokio'), place('h', 'hakone'), place('k', 'kioto'), place('o', 'osaka')]
    expect(buildDraft({ liked, days: 4, pace }).cities).toHaveLength(1)
    const r = buildDraft({ liked, days: 4, pace, cities: ['tokio', 'hakone', 'kioto', 'osaka'] })
    expect(cityNames(r)).toEqual(['tokio', 'hakone', 'kioto', 'osaka'])
  })

  it('tampoco se cae una excursión si hay un día para cada ciudad', () => {
    const liked = [...many('tokio', 4), ...many('kioto', 4), place('n', 'nara')]
    const r = buildDraft({ liked, days: 3, pace, cities: ['tokio', 'kioto', 'nara'] })
    expect(cityNames(r)).toEqual(['tokio', 'kioto', 'nara'])
    expect(r.days).toHaveLength(3)
  })

  it('si no hay ni un día por ciudad se cae la de menor puntuación', () => {
    const liked = [place('t', 'tokio'), place('k', 'kioto'), place('h', 'hakone')]
    const r = buildDraft({ liked, days: 2, pace, cities: ['tokio', 'kioto', 'hakone'] })
    expect(cityNames(r)).toEqual(['tokio', 'kioto'])
    expect(r.wishlist.map(p => p.id)).toEqual(['h'])
  })
})

describe('buildDraft · días fijados', () => {
  const liked = [...many('tokio', 8), ...many('kioto', 8), ...many('osaka', 4)]

  it('respeta el fijado sin cambiar el total', () => {
    const r = buildDraft({ liked, days: 10, pace, cityDays: { osaka: 5, hakone: 3 } })
    expect(daysOf(r, 'osaka')).toBe(5)
    expect(r.days).toHaveLength(10)
    const osaka = r.cityDays.find(c => c.city === 'osaka')!
    expect(osaka).toMatchObject({ days: 5, fixed: true, excursion: false, base: null, canAdd: true, canRemoveDay: true })
    expect(r.cityDays.reduce((s, c) => s + c.days, 0)).toBe(10)
  })

  it('una ciudad fijada por encima de sus candidatos deja días libres', () => {
    const r = buildDraft({ liked: [...many('tokio', 8), place('o', 'osaka')], days: 8, pace, cityDays: { osaka: 4 } })
    expect(daysOf(r, 'osaka')).toBe(4)
    expect(r.days.filter(d => d.city === 'osaka' && d.stops.length === 0).length).toBeGreaterThan(0)
  })

  it('una excursión puede recibir los días que se le fijen', () => {
    const r = buildDraft({ liked: [...many('kioto', 8), place('n', 'nara')], days: 6, pace, cityDays: { nara: 2 } })
    expect(daysOf(r, 'nara')).toBe(2)
    expect(daysOf(r, 'kioto')).toBe(4)
    expect(r.cityDays.find(c => c.city === 'nara')).toMatchObject({ excursion: true, base: 'kioto' })
  })

  it('si no cabe recorta los fijados más grandes', () => {
    const r = buildDraft({ liked, days: 7, pace, cities: ['tokio', 'kioto', 'osaka'], cityDays: { tokio: 9, kioto: 3 } })
    expect(daysOf(r, 'osaka')).toBe(1)
    expect(daysOf(r, 'tokio')).toBe(3)
    expect(daysOf(r, 'kioto')).toBe(3)
  })

  it('todas fijadas y sobran días: van a la base que más noches pide', () => {
    const r = buildDraft({ liked, days: 10, pace, cityDays: { tokio: 2, kioto: 2, osaka: 2 } })
    expect(daysOf(r, 'tokio')).toBe(6)
    expect(daysOf(r, 'kioto')).toBe(2)
    expect(daysOf(r, 'osaka')).toBe(2)
  })

  it('con una sola ciudad de un día no se puede sumar ni quitar', () => {
    const r = buildDraft({ liked: [place('t', 'tokio')], days: 1, pace })
    expect(r.cityDays).toEqual([{ city: 'tokio', days: 1, excursion: false, base: null, fixed: false, canAdd: false, canRemoveDay: false, left: [], needDays: 0, dishesLeft: [] }])
  })

  it('siempre suma el total de días', () => {
    const all = [...liked, place('n', 'nara'), place('h', 'hakone')]
    for (let days = 1; days <= 14; days++) {
      for (let n = 1; n <= 6; n++) {
        const r = buildDraft({ liked: all, days, pace, cities: ['tokio', 'hakone', 'kioto', 'nara', 'osaka'], cityDays: { nara: n, kioto: 2 } })
        expect(r.days).toHaveLength(days)
        expect(r.cityDays.every(c => c.days >= 1)).toBe(true)
      }
    }
  })
})

describe('buildDraft · excluidos', () => {
  it('no aparecen ni como elegidos ni como sugeridos', () => {
    const r = buildDraft({ liked: [place('a', 'tokio'), place('b', 'tokio')], extras: [place('c', 'tokio'), place('d', 'tokio')], days: 2, pace, excluded: ['b', 'c'] })
    expect([...stopIds(r), ...r.wishlist.map(p => p.id)].sort()).toEqual(['a', 'd'])
  })

  it('si se excluye todo queda vacío', () => {
    const r = buildDraft({ liked: [place('a', 'tokio')], days: 2, pace, excluded: ['a'] })
    expect(r.days).toEqual([])
    expect(r.cityDays).toEqual([])
  })
})

describe('buildDraft · platos', () => {
  const liked = [...many('tokio', 8), ...many('kioto', 8)]

  it('cada plato va a un día de su ciudad, uno por día antes de repetir', () => {
    const r = buildDraft({ liked, days: 4, pace, cities: ['tokio', 'kioto'], dishes: [dish('b', 'tokio'), dish('a', 'tokio'), dish('top', 'tokio', 'plato', 1), dish('k', 'kioto')] })
    const eat = (city: string) => r.days.filter(d => d.city === city).map(d => d.eat.map(x => x.id))
    expect(eat('tokio')).toEqual([['top', 'b'], ['a']])
    expect(eat('kioto')).toEqual([['k'], []])
    expect(r.dishesLeft).toEqual([])
  })

  it('máximo 3 platos y 2 dulces o bebidas por día; el resto a dishesLeft', () => {
    const dishes = [
      dish('p1', 'tokio'), dish('p2', 'tokio'), dish('p3', 'tokio'), dish('s1', 'tokio', 'dulce'), dish('s2', 'tokio', 'bebida'),
      dish('p4', 'tokio'), dish('s3', 'tokio', 'dulce'),
      dish('fuera', 'osaka'),
    ]
    const r = buildDraft({ liked: [place('t', 'tokio')], days: 1, pace, dishes })
    expect(r.days[0].eat.map(x => x.id).sort()).toEqual(['p1', 'p2', 'p3', 's1', 's2'])
    expect(r.dishesLeft.map(x => x.id).sort()).toEqual(['fuera', 'p4', 's3'])
  })

  it('sin platos, eat y dishesLeft van vacíos; en un borrador vacío quedan todos fuera', () => {
    const r = buildDraft({ liked, days: 2, pace })
    expect(r.days.every(d => d.eat.length === 0)).toBe(true)
    expect(r.dishesLeft).toEqual([])
    expect(buildDraft({ liked: [], days: 3, pace, dishes: [dish('a', 'tokio')] }).dishesLeft).toHaveLength(1)
  })
})
