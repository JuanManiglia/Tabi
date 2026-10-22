import { describe, it, expect } from 'vitest'
import { sortOrderBetween, repositionMoves } from './ordering'

const day = (...orders: number[]) => orders.map((sort_order, i) => ({ id: `p${i}`, sort_order }))

describe('sortOrderBetween', () => {
  it('media entre vecinos, extremos y día vacío', () => {
    expect(sortOrderBetween(1, 2)).toBe(1.5)
    expect(sortOrderBetween(null, 3)).toBe(2)
    expect(sortOrderBetween(3, null)).toBe(4)
    expect(sortOrderBetween(null, null)).toBe(0)
  })
})

describe('repositionMoves', () => {
  it('una sola fila cuando hay hueco entre vecinos', () => {
    // p3 (valor 4) movida entre p0 y p1 → orden final p0,p3,p1,p2
    const final = [{ id: 'p0', sort_order: 1 }, { id: 'p3', sort_order: 4 }, { id: 'p1', sort_order: 2 }, { id: 'p2', sort_order: 3 }]
    const { moves, patched } = repositionMoves('d1', final, 'p3')
    expect(moves).toEqual([{ placeId: 'p3', dayId: 'd1', sortOrder: 1.5 }])
    expect(patched).toEqual({ p3: 1.5 })
  })
  it('al principio y al final', () => {
    expect(repositionMoves('d', day(5, 2, 3), 'p0').moves[0].sortOrder).toBe(1)
    expect(repositionMoves('d', day(1, 2, 0), 'p2').moves[0].sortOrder).toBe(3)
  })
  it('sin hueco (empate) reescribe el día solo donde cambia', () => {
    const final = [{ id: 'a', sort_order: 1 }, { id: 'm', sort_order: 9 }, { id: 'b', sort_order: 1 }]
    const { moves } = repositionMoves('d', final, 'm')
    expect(Object.fromEntries(moves.map(m => [m.placeId, m.sortOrder]))).toEqual({ a: 0, m: 1, b: 2 })
  })
})
