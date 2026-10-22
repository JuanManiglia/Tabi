import { describe, it, expect } from 'vitest'
import { nearestInsertion } from './insertion'

const P = (id: string, lat: number | null, lng: number | null, sort_order: number) => ({ id, title: `T-${id}`, lat, lng, sort_order })
// Tres paradas en línea de oeste a este.
const day = [P('a', 35.0, 139.0, 1), P('b', 35.0, 139.1, 2), P('c', 35.0, 139.2, 3)]

describe('nearestInsertion', () => {
  it('entre dos paradas: fracción entre vecinos y ancla la anterior', () => {
    const r = nearestInsertion(day, { lat: 35.001, lng: 139.15 })
    expect(r).toEqual({ afterPlaceId: 'b', sortOrder: 2.5, anchorTitle: 'T-b' })
  })
  it('más allá de la última va al final; antes de la primera, al principio', () => {
    expect(nearestInsertion(day, { lat: 35.0, lng: 139.5 })).toEqual({ afterPlaceId: 'c', sortOrder: 4, anchorTitle: 'T-c' })
    expect(nearestInsertion(day, { lat: 35.0, lng: 138.5 })).toEqual({ afterPlaceId: null, sortOrder: 0, anchorTitle: null })
  })
  it('con menos de 2 paradas con coordenadas cae al final', () => {
    const r = nearestInsertion([P('a', 35, 139, 1), P('x', null, null, 2)], { lat: 35, lng: 139.05 })
    expect(r).toEqual({ afterPlaceId: 'x', sortOrder: 3, anchorTitle: 'T-x' })
    expect(nearestInsertion([], { lat: 1, lng: 1 })).toEqual({ afterPlaceId: null, sortOrder: 0, anchorTitle: null })
  })
})
