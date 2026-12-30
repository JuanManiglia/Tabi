import { describe, expect, it } from 'vitest'
import { buildCityDeck, orderCities, type CityCard } from '../deck'
import type { CatalogDish, CatalogPlace, Taste } from '../types'

function place(slug: string, city: string, o: Partial<CatalogPlace> = {}): CatalogPlace {
  return {
    id: slug, slug, city, area: null, name: slug, nameJa: null, category: 'attraction', tastes: ['templos'],
    setting: 'exterior', stayMin: 60, why: 'x', lat: 35, lng: 139, googlePlaceId: null,
    photoUrl: null, photoAuthor: null, photoLicense: null, photoSource: null, rank: 2, ...o,
  }
}

function dish(slug: string, city: string, rank: 1 | 2 | 3 = 2): CatalogDish {
  return {
    id: slug, slug, city, name: slug, nameJa: null, kind: 'plato', why: 'x', rank,
    photoUrl: null, photoAuthor: null, photoLicense: null, photoSource: null,
  }
}

const many = (city: string, n: number) => Array.from({ length: n }, (_, i) => place(`${city}-${String(i).padStart(2, '0')}`, city))
const dishes = (city: string, n: number) => Array.from({ length: n }, (_, i) => dish(`${city}-d${i}`, city))
const deck = (city: string, o: { places?: CatalogPlace[]; dishes?: CatalogDish[]; tastes?: Taste[]; days?: number; cityCount?: number } = {}) =>
  buildCityDeck({ city, places: many(city, 30), dishes: [], tastes: [], days: 3, cityCount: 1, ...o })
const ids = (cards: CityCard[]) => cards.map(c => (c.kind === 'place' ? c.place.slug : c.dish.slug))

describe('buildCityDeck', () => {
  it('cuántos lugares salen según las noches mínimas de la ciudad', () => {
    expect(deck('nara')).toHaveLength(6)
    expect(deck('osaka')).toHaveLength(9)
    expect(deck('tokio')).toHaveLength(12)
    expect(deck('sapporo')).toHaveLength(6)
  })

  it('suma 1 por cada 2 días de sobra, con tope 6 y sin pasar de lo que hay', () => {
    expect(deck('nara', { days: 8 })).toHaveLength(8) // sobran 5 -> +2
    expect(deck('nara', { days: 30 })).toHaveLength(12)
    expect(deck('nara', { days: 30, places: many('nara', 7) })).toHaveLength(7)
  })

  it('solo lugares de la ciudad y que no sean de paso', () => {
    const places = [place('a', 'nara'), place('p', 'nara', { passing: true }), place('k', 'kioto')]
    expect(ids(deck('nara', { places }))).toEqual(['a'])
  })

  it('imprescindibles primero, luego por puntuación y desempate por slug', () => {
    const places = [
      place('c', 'nara'), place('b', 'nara'), place('gusto', 'nara', { rank: 3, tastes: ['arte', 'comida'] }),
      place('top', 'nara', { rank: 1, tastes: ['noche'] }),
    ]
    expect(ids(deck('nara', { places, tastes: ['arte', 'comida'] }))).toEqual(['top', 'gusto', 'b', 'c'])
  })

  it('un plato cada 3 lugares y los sobrantes al final', () => {
    const cards = deck('nara', { places: many('nara', 4), dishes: dishes('nara', 3) })
    expect(cards.map(c => c.kind)).toEqual(['place', 'place', 'place', 'dish', 'place', 'dish'])
  })

  it('4 platos si gusta la comida, 2 si no; por rank y solo de la ciudad', () => {
    const list = [...dishes('nara', 5), dish('nara-top', 'nara', 1), dish('otro', 'kioto', 1)]
    const names = (tastes: Taste[]) => deck('nara', { dishes: list, tastes }).filter(c => c.kind === 'dish').map(c => ids([c])[0])
    expect(names([])).toEqual(['nara-top', 'nara-d0'])
    expect(names(['comida'])).toEqual(['nara-top', 'nara-d0', 'nara-d1', 'nara-d2'])
  })

  it('es determinista y no muta la entrada', () => {
    const places = many('tokio', 20)
    const list = dishes('tokio', 4)
    const before = JSON.stringify({ places, list })
    const a = deck('tokio', { places, dishes: list })
    const b = deck('tokio', { places: places.slice().reverse(), dishes: list.slice().reverse() })
    expect(ids(a)).toEqual(ids(b))
    expect(JSON.stringify({ places, list })).toBe(before)
  })
})

describe('orderCities', () => {
  it('ordena por la ruta y deja las desconocidas al final por clave', () => {
    const input = ['zeta', 'osaka', 'alfa', 'tokio', 'kioto']
    expect(orderCities(input)).toEqual(['tokio', 'kioto', 'osaka', 'alfa', 'zeta'])
    expect(input[0]).toBe('zeta')
  })
})
