import { describe, expect, it } from 'vitest'
import { enqueue } from '../outbox'
import type { Op } from '../types'
import { deepFreeze } from './helpers'

const ins = (opId: string, rowId: string, row: Record<string, unknown> = {}, createdAt = 1): Op =>
  ({ opId, table: 'places', rowId, kind: 'insert', row: { id: rowId, ...row }, createdAt })
const upd = (opId: string, rowId: string, patch: Record<string, unknown>, createdAt = 1): Op =>
  ({ opId, table: 'places', rowId, kind: 'update', patch, createdAt })
const del = (opId: string, rowId: string, createdAt = 1): Op =>
  ({ opId, table: 'places', rowId, kind: 'delete', createdAt })

describe('enqueue', () => {
  it('añade una op de una fila nueva al final', () => {
    expect(enqueue([upd('a', 'x', { t: 1 })], upd('b', 'y', { t: 2 }))).toHaveLength(2)
  })

  it('update tras update fusiona patches, conserva opId y posición, createdAt del último', () => {
    const out = enqueue([upd('a', 'x', { t: 1, u: 1 }, 10), upd('m', 'y', { z: 1 })], upd('b', 'x', { t: 2 }, 20))
    expect(out).toEqual([upd('a', 'x', { t: 2, u: 1 }, 20), upd('m', 'y', { z: 1 })])
  })

  it('update tras insert deja un insert con el patch fusionado en la fila', () => {
    const out = enqueue([ins('a', 'x', { title: 'A' }, 10)], upd('b', 'x', { title: 'B' }, 20))
    expect(out).toEqual([ins('a', 'x', { title: 'B' }, 20)])
  })

  it('delete tras insert hace desaparecer ambos', () => {
    expect(enqueue([ins('a', 'x'), upd('m', 'y', { q: 1 })], del('b', 'x'))).toEqual([upd('m', 'y', { q: 1 })])
  })

  it('delete tras update quita el update y añade el delete al final', () => {
    const out = enqueue([upd('a', 'x', { t: 1 }), upd('m', 'y', { q: 1 })], del('b', 'x'))
    expect(out).toEqual([upd('m', 'y', { q: 1 }), del('b', 'x')])
  })

  it('insert tras delete de la misma fila se añade tal cual', () => {
    const out = enqueue([del('a', 'x')], ins('b', 'x'))
    expect(out).toEqual([del('a', 'x'), ins('b', 'x')])
  })

  it('cualquier cosa tras un delete salvo insert se ignora', () => {
    const base = [del('a', 'x')]
    expect(enqueue(base, upd('b', 'x', { t: 1 }))).toEqual(base)
    expect(enqueue(base, del('c', 'x'))).toEqual(base)
  })

  it('un update con patch vacío se ignora', () => {
    const base = [ins('a', 'x')]
    expect(enqueue(base, upd('b', 'x', {}))).toEqual(base)
  })

  it('no reordena ops de filas distintas', () => {
    const out = enqueue([upd('a', 'x', { t: 1 }), upd('b', 'y', { t: 1 }), upd('c', 'z', { t: 1 })], upd('d', 'x', { t: 2 }))
    expect(out.map(o => o.rowId)).toEqual(['x', 'y', 'z'])
  })

  it('distingue tablas con el mismo rowId', () => {
    const other: Op = { opId: 'b', table: 'trip_days', rowId: 'x', kind: 'update', patch: { n: 1 }, createdAt: 1 }
    expect(enqueue([upd('a', 'x', { t: 1 })], other)).toHaveLength(2)
  })

  it('no muta la entrada (congelada en profundidad)', () => {
    const base = deepFreeze([ins('a', 'x', { title: 'A' }), upd('b', 'y', { q: 1 })])
    expect(() => {
      enqueue(base, upd('c', 'x', { title: 'B' }))
      enqueue(base, upd('d', 'y', { q: 2 }))
      enqueue(base, del('e', 'x'))
      enqueue(base, del('f', 'y'))
    }).not.toThrow()
    expect(base).toHaveLength(2)
  })
})
