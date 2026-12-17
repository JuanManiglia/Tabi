import { describe, expect, it } from 'vitest'
import { pickDeck, placeScore } from '../deck'
import type { CatalogPlace, Taste } from '../types'

function place(slug: string, city: string, rank: 1 | 2 | 3, tastes: Taste[] = ['templos']): CatalogPlace {
  return {
    id: slug, slug, city, area: null, name: slug, nameJa: null, category: 'attraction', tastes,
    setting: 'exterior', stayMin: 60, why: 'x', lat: 35, lng: 139, googlePlaceId: null,
    photoUrl: null, photoAuthor: null, photoLicense: null, photoSource: null, rank,
  }
}

function many(city: string, count: number, rank: 1 | 2 | 3 = 2, tastes: Taste[] = ['templos']): CatalogPlace[] {
  return Array.from({ length: count }, (_, i) => place(`${city}-${String(i).padStart(2, '0')}`, city, rank, tastes))
}

function maxRun(deck: CatalogPlace[]): number {
  let best = 0
  let run = 0
  deck.forEach((p, i) => {
    run = i > 0 && deck[i - 1].city === p.city ? run + 1 : 1
    best = Math.max(best, run)
  })
  return best
}

describe('placeScore', () => {
  it('rank 1 = 6, rank 2 = 3, rank 3 = 1 sin gustos', () => {
    expect(placeScore(place('a', 'tokio', 1), [])).toBe(6)
    expect(placeScore(place('a', 'tokio', 2), [])).toBe(3)
    expect(placeScore(place('a', 'tokio', 3), [])).toBe(1)
  })

  it('suma 4 por cada gusto del lugar que está en liked', () => {
    const p = place('a', 'tokio', 3, ['templos', 'arte', 'comida'])
    expect(placeScore(p, ['templos'])).toBe(5)
    expect(placeScore(p, ['templos', 'arte'])).toBe(9)
    expect(placeScore(p, ['noche'])).toBe(1)
  })
})

describe('pickDeck', () => {
  it('catálogo vacío devuelve []', () => {
    expect(pickDeck([], ['templos'])).toEqual([])
  })

  it('size 0 devuelve []', () => {
    expect(pickDeck(many('tokio', 3), [], { size: 0 })).toEqual([])
  })

  it('por defecto 30; con menos en el catálogo, todos', () => {
    expect(pickDeck([...many('tokio', 25), ...many('kioto', 25)], [])).toHaveLength(30)
    expect(pickDeck([...many('tokio', 4), ...many('kioto', 3)], [])).toHaveLength(7)
  })

  it('respeta opts.size', () => {
    expect(pickDeck([...many('tokio', 20), ...many('kioto', 20)], [], { size: 10 })).toHaveLength(10)
  })

  it('con liked vacío solo cuenta el rank', () => {
    const cat = [place('a-r3', 'tokio', 3, ['arte']), place('b-r2', 'tokio', 2, ['arte']), place('c-r1', 'tokio', 1, ['arte'])]
    expect(pickDeck(cat, [], { size: 2 }).map(p => p.slug)).toEqual(['c-r1', 'b-r2'])
  })

  it('un gusto compartido sube a un rank 3 por encima de un rank 2', () => {
    const cat = [place('r1', 'tokio', 1, ['arte']), place('r2', 'tokio', 2, ['arte']), place('r3', 'tokio', 3, ['noche'])]
    // r3 con el gusto "noche": 1 + 4 = 5 > 3 del r2
    const deck = pickDeck(cat, ['noche'], { size: 2 })
    expect(deck.map(p => p.slug).sort()).toEqual(['r1', 'r3'])
  })

  it('los rank 1 entran siempre mientras quepan, aunque haya lugares con más puntuación', () => {
    const cat = [
      ...many('tokio', 4, 1, ['arte']).map((p, i) => ({ ...p, slug: `uno-${i}` })),
      place('rank3-estrella', 'tokio', 3, ['noche', 'moderna', 'pop']), // 1 + 12 = 13 > 6
    ]
    const deck = pickDeck(cat, ['noche', 'moderna', 'pop'], { size: 4 })
    expect(deck.every(p => p.rank === 1)).toBe(true)
  })

  it('con más rank 1 que huecos, solo entran rank 1', () => {
    const deck = pickDeck([...many('tokio', 8, 1), ...many('kioto', 8, 1), ...many('osaka', 8, 1), ...many('nara', 20, 2)], [], { size: 10 })
    expect(deck).toHaveLength(10)
    expect(deck.every(p => p.rank === 1)).toBe(true)
  })

  it('ninguna ciudad pasa del 45 % si hay otras con candidatos', () => {
    const deck = pickDeck([...many('tokio', 30, 1), ...many('kioto', 10), ...many('osaka', 10, 3)], [])
    expect(deck).toHaveLength(30)
    expect(deck.filter(p => p.city === 'tokio').length).toBeLessThanOrEqual(13) // floor(30 * 0.45)
  })

  it('el tope cede si las otras ciudades no tienen candidatos suficientes', () => {
    const deck = pickDeck([...many('tokio', 20), ...many('kioto', 2)], [], { size: 10 })
    expect(deck).toHaveLength(10)
    expect(deck.filter(p => p.city === 'kioto')).toHaveLength(2)
    expect(deck.filter(p => p.city === 'tokio')).toHaveLength(8)
  })

  it('una sola ciudad llena el mazo sin tope', () => {
    expect(pickDeck(many('tokio', 40), [])).toHaveLength(30)
  })

  it('alterna ciudades: sin rachas largas de la misma', () => {
    const deck = pickDeck([...many('tokio', 20, 1), ...many('kioto', 20), ...many('osaka', 20)], [])
    expect(maxRun(deck)).toBeLessThanOrEqual(2)
  })

  it('dentro de cada ciudad va de mayor a menor puntuación', () => {
    const cat = [
      place('t-bajo', 'tokio', 3), place('t-medio', 'tokio', 2), place('t-alto', 'tokio', 1),
      place('k-bajo', 'kioto', 3), place('k-alto', 'kioto', 1),
    ]
    const deck = pickDeck(cat, [])
    expect(deck.filter(p => p.city === 'tokio').map(p => p.slug)).toEqual(['t-alto', 't-medio', 't-bajo'])
    expect(deck.filter(p => p.city === 'kioto').map(p => p.slug)).toEqual(['k-alto', 'k-bajo'])
  })

  it('desempata por slug sin depender del orden de entrada', () => {
    const a = place('a', 'tokio', 2)
    const b = place('b', 'tokio', 2)
    const c = place('c', 'tokio', 2)
    expect(pickDeck([c, a, b], []).map(p => p.slug)).toEqual(['a', 'b', 'c'])
    expect(pickDeck([b, c, a], []).map(p => p.slug)).toEqual(['a', 'b', 'c'])
    // y al recortar el mazo se queda el de slug menor
    expect(pickDeck([c, b, a], [], { size: 2 }).map(p => p.slug)).toEqual(['a', 'b'])
  })

  it('es determinista y no muta la entrada', () => {
    const cat = [...many('tokio', 12), ...many('kioto', 12, 1), ...many('osaka', 6, 3)]
    const before = JSON.stringify(cat)
    const liked: Taste[] = ['templos', 'comida']
    const one = pickDeck(cat, liked, { size: 15 })
    const two = pickDeck(cat, liked, { size: 15 })
    expect(one.map(p => p.slug)).toEqual(two.map(p => p.slug))
    expect(JSON.stringify(cat)).toBe(before)
  })
})
