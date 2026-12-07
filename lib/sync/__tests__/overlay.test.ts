import { describe, expect, it } from 'vitest'
import { enqueue } from '../outbox'
import { applyOutbox } from '../overlay'
import type { Op, Snapshot } from '../types'
import { deepFreeze } from './helpers'

const snap = (places: Snapshot['places'] = [], days: Snapshot['trip_days'] = []): Snapshot => ({ places, trip_days: days })

describe('applyOutbox', () => {
  it('insert añade la fila al final', () => {
    const s = snap([{ id: 'a', title: 'A' }])
    const { view } = applyOutbox(s, [{ opId: '1', table: 'places', rowId: 'b', kind: 'insert', row: { id: 'b', title: 'B' }, createdAt: 1 }])
    expect(view.places.map(r => r.id)).toEqual(['a', 'b'])
  })

  it('insert de una fila ya existente la reemplaza con {...existente, ...row}', () => {
    const s = snap([{ id: 'a', title: 'A', note: 'n' }])
    const { view } = applyOutbox(s, [{ opId: '1', table: 'places', rowId: 'a', kind: 'insert', row: { id: 'a', title: 'Z' }, createdAt: 1 }])
    expect(view.places).toEqual([{ id: 'a', title: 'Z', note: 'n' }])
  })

  it('update fusiona el patch en la fila', () => {
    const s = snap([{ id: 'a', title: 'A', note: 'n' }])
    const { view, orphaned } = applyOutbox(s, [{ opId: '1', table: 'places', rowId: 'a', kind: 'update', patch: { title: 'B' }, createdAt: 1 }])
    expect(view.places).toEqual([{ id: 'a', title: 'B', note: 'n' }])
    expect(orphaned).toEqual([])
  })

  it('update de una fila ausente va a orphaned y no se aplica', () => {
    const op: Op = { opId: '1', table: 'places', rowId: 'x', kind: 'update', patch: { title: 'B' }, createdAt: 1 }
    const { view, orphaned } = applyOutbox(snap([{ id: 'a' }]), [op])
    expect(view.places).toEqual([{ id: 'a' }])
    expect(orphaned).toEqual([op])
  })

  it('delete quita la fila; si falta es no-op sin orphaned', () => {
    const del = (rowId: string): Op => ({ opId: rowId, table: 'places', rowId, kind: 'delete', createdAt: 1 })
    const { view, orphaned } = applyOutbox(snap([{ id: 'a' }, { id: 'b' }]), [del('a'), del('zzz')])
    expect(view.places).toEqual([{ id: 'b' }])
    expect(orphaned).toEqual([])
  })

  it('las filas existentes mantienen el orden del snapshot y las insertadas van al final', () => {
    const s = snap([{ id: 'a' }, { id: 'b' }])
    const ops: Op[] = [
      { opId: '1', table: 'places', rowId: 'n', kind: 'insert', row: { id: 'n' }, createdAt: 1 },
      { opId: '2', table: 'places', rowId: 'a', kind: 'update', patch: { t: 1 }, createdAt: 2 },
    ]
    expect(applyOutbox(s, ops).view.places.map(r => r.id)).toEqual(['a', 'b', 'n'])
  })

  it('no muta snapshot ni cola (congelados en profundidad)', () => {
    const s = deepFreeze(snap([{ id: 'a', title: 'A' }, { id: 'b' }], [{ id: 'd' }]))
    const ops = deepFreeze<Op[]>([
      { opId: '1', table: 'places', rowId: 'n', kind: 'insert', row: { id: 'n' }, createdAt: 1 },
      { opId: '2', table: 'places', rowId: 'a', kind: 'update', patch: { title: 'Z' }, createdAt: 2 },
      { opId: '3', table: 'places', rowId: 'b', kind: 'delete', createdAt: 3 },
      { opId: '4', table: 'places', rowId: 'q', kind: 'update', patch: { t: 1 }, createdAt: 4 },
    ])
    expect(() => applyOutbox(s, ops)).not.toThrow()
  })
})

describe('escenarios de sincronización', () => {
  it('sesión offline: insert, dos renombres, visitado y borrado dan 3 ops y la vista esperada', () => {
    const s = snap([
      { id: 'p1', title: 'Uno', visited_at: null },
      { id: 'p2', title: 'Dos', visited_at: null },
    ])
    let box: Op[] = []
    box = enqueue(box, { opId: '1', table: 'places', rowId: 'n', kind: 'insert', row: { id: 'n', title: 'Nuevo' }, createdAt: 1 })
    box = enqueue(box, { opId: '2', table: 'places', rowId: 'n', kind: 'update', patch: { title: 'Nuevo 2' }, createdAt: 2 })
    box = enqueue(box, { opId: '3', table: 'places', rowId: 'n', kind: 'update', patch: { title: 'Nuevo 3' }, createdAt: 3 })
    box = enqueue(box, { opId: '4', table: 'places', rowId: 'p1', kind: 'update', patch: { visited_at: 'hoy' }, createdAt: 4 })
    box = enqueue(box, { opId: '5', table: 'places', rowId: 'p2', kind: 'delete', createdAt: 5 })

    expect(box.map(o => o.kind)).toEqual(['insert', 'update', 'delete'])
    expect(box[0]).toMatchObject({ kind: 'insert', row: { id: 'n', title: 'Nuevo 3' } })
    expect(applyOutbox(s, box).view.places).toEqual([
      { id: 'p1', title: 'Uno', visited_at: 'hoy' },
      { id: 'n', title: 'Nuevo 3' },
    ])
  })

  it('vista idempotente: un snapshot más nuevo que ya trae la fila y los campos no duplica', () => {
    const box: Op[] = [
      { opId: '1', table: 'places', rowId: 'n', kind: 'insert', row: { id: 'n', title: 'Nuevo' }, createdAt: 1 },
      { opId: '2', table: 'places', rowId: 'p1', kind: 'update', patch: { visited_at: 'hoy' }, createdAt: 2 },
    ]
    const viejo = snap([{ id: 'p1', visited_at: null }])
    const nuevo = snap([{ id: 'p1', visited_at: 'hoy' }, { id: 'n', title: 'Nuevo' }])
    const a = applyOutbox(viejo, box).view.places
    const b = applyOutbox(nuevo, box).view.places
    expect(b).toHaveLength(2)
    expect([...b].sort((x, y) => x.id.localeCompare(y.id))).toEqual([...a].sort((x, y) => x.id.localeCompare(y.id)))
  })

  it('fusión entre dos usuarios: título del servidor y visited_at local', () => {
    const s = snap([{ id: 'p1', title: 'Título del servidor', visited_at: null }])
    const box: Op[] = [{ opId: '1', table: 'places', rowId: 'p1', kind: 'update', patch: { visited_at: 'hoy' }, createdAt: 1 }]
    expect(applyOutbox(s, box).view.places[0]).toEqual({ id: 'p1', title: 'Título del servidor', visited_at: 'hoy' })
  })
})
