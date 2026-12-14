import { describe, expect, it } from 'vitest'
import { diffNotices, type LiveStop } from '../notices'

const stop = (id: string, sortOrder: number, extra: Partial<LiveStop> = {}): LiveStop =>
  ({ id, title: `Parada ${id}`, visited: false, visitedBy: null, time: null, sortOrder, ...extra })

const base = [stop('a', 0), stop('b', 1), stop('c', 2)]
const me = { meId: 'yo' }

describe('diffNotices', () => {
  it('primera carga: sin avisos', () => {
    expect(diffNotices([], base, me)).toEqual([])
  })

  it('sin cambios: sin avisos', () => {
    expect(diffNotices(base, base.map(s => ({ ...s })), me)).toEqual([])
  })

  it('parada marcada por otro: aviso con la siguiente pendiente y sin plan', () => {
    const next = [stop('a', 0, { visited: true, visitedBy: 'ana' }), stop('b', 1), stop('c', 2)]
    expect(diffNotices(base, next, me)).toEqual([
      { kind: 'visited', stopId: 'a', title: 'Parada a', by: 'ana', nextTitle: 'Parada b' },
    ])
  })

  it('parada marcada por mí: sin aviso', () => {
    const next = [stop('a', 0, { visited: true, visitedBy: 'yo' }), stop('b', 1), stop('c', 2)]
    expect(diffNotices(base, next, me)).toEqual([])
  })

  it('sin meId se avisa de todo', () => {
    const next = [stop('a', 0, { visited: true, visitedBy: 'yo' }), stop('b', 1), stop('c', 2)]
    expect(diffNotices(base, next, { meId: null })).toHaveLength(1)
  })

  it('marcada la última: nextTitle null', () => {
    const prev = [stop('a', 0, { visited: true, visitedBy: 'ana' }), stop('b', 1)]
    const next = [stop('a', 0, { visited: true, visitedBy: 'ana' }), stop('b', 1, { visited: true, visitedBy: 'ana' })]
    expect(diffNotices(prev, next, me)).toEqual([
      { kind: 'visited', stopId: 'b', title: 'Parada b', by: 'ana', nextTitle: null },
    ])
  })

  it('una parada que ya estaba visitada no vuelve a avisar', () => {
    const prev = [stop('a', 0, { visited: true, visitedBy: 'ana' }), stop('b', 1)]
    expect(diffNotices(prev, prev.map(s => ({ ...s })), me)).toEqual([])
  })

  it('cambio de orden entre pendientes: plan', () => {
    const next = [stop('a', 1), stop('b', 0), stop('c', 2)]
    expect(diffNotices(base, next, me)).toEqual([{ kind: 'plan' }])
  })

  it('cambio de hora de una pendiente: plan', () => {
    const next = [stop('a', 0), stop('b', 1, { time: '12:00' }), stop('c', 2)]
    expect(diffNotices(base, next, me)).toEqual([{ kind: 'plan' }])
  })

  it('parada añadida o quitada: plan', () => {
    expect(diffNotices(base, [...base, stop('d', 3)], me)).toEqual([{ kind: 'plan' }])
    expect(diffNotices(base, base.slice(0, 2), me)).toEqual([{ kind: 'plan' }])
  })

  it('cambio en una ya visitada no es plan', () => {
    const prev = [stop('a', 0, { visited: true, visitedBy: 'ana' }), stop('b', 1)]
    const next = [stop('a', 5, { visited: true, visitedBy: 'ana', time: '09:00' }), stop('b', 1)]
    expect(diffNotices(prev, next, me)).toEqual([])
  })

  it('marcar y reordenar a la vez: visited y un solo plan', () => {
    const next = [stop('a', 0, { visited: true, visitedBy: 'ana' }), stop('b', 2), stop('c', 1)]
    const out = diffNotices(base, next, me)
    expect(out.map(n => n.kind)).toEqual(['visited', 'plan'])
  })
})
