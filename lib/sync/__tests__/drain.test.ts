import { describe, expect, it } from 'vitest'
import { classifyError, drain, type Sender } from '../drain'
import type { Op } from '../types'
import { deepFreeze } from './helpers'

const upd = (opId: string, rowId: string): Op => ({ opId, table: 'places', rowId, kind: 'update', patch: { t: opId }, createdAt: 1 })
const ins = (opId: string, rowId: string): Op => ({ opId, table: 'places', rowId, kind: 'insert', row: { id: rowId }, createdAt: 1 })
const now = () => 999

describe('classifyError', () => {
  it('sin status es red caída: reintenta', () => {
    expect(classifyError({ message: 'Failed to fetch' })).toEqual({ retry: true, reason: 'Failed to fetch' })
  })
  it('null o undefined reintenta con motivo desconocido', () => {
    expect(classifyError(null)).toEqual({ retry: true, reason: 'desconocido' })
    expect(classifyError(undefined)).toEqual({ retry: true, reason: 'desconocido' })
  })
  it('5xx, 408 y 429 reintentan', () => {
    for (const status of [500, 503, 408, 429]) expect(classifyError({ status }).retry).toBe(true)
  })
  it('otros 4xx no reintentan y el motivo lleva status y code', () => {
    expect(classifyError({ status: 403, code: '42501', message: 'x' })).toEqual({ retry: false, reason: '403 42501' })
    expect(classifyError({ status: 404, message: 'no está' })).toEqual({ retry: false, reason: '404 no está' })
    expect(classifyError({ status: 400 })).toEqual({ retry: false, reason: '400 desconocido' })
  })
})

describe('drain', () => {
  it('envía en orden y vacía la cola si todo va bien', async () => {
    const order: string[] = []
    const send: Sender = async op => { order.push(op.opId); return { ok: true } }
    const r = await drain([upd('a', 'x'), upd('b', 'y')], send, now)
    expect(order).toEqual(['a', 'b'])
    expect(r.sent.map(o => o.opId)).toEqual(['a', 'b'])
    expect(r.remaining).toEqual([])
    expect(r.dead).toEqual([])
  })

  it('envía de una en una (no en paralelo)', async () => {
    let activos = 0
    let max = 0
    const send: Sender = async () => {
      activos++
      max = Math.max(max, activos)
      await Promise.resolve()
      activos--
      return { ok: true }
    }
    await drain([upd('a', 'x'), upd('b', 'y'), upd('c', 'z')], send, now)
    expect(max).toBe(1)
  })

  it('se detiene en el primer fallo reintentable y conserva el orden; otra llamada la vacía', async () => {
    const box = [upd('a', 'x'), upd('b', 'y'), upd('c', 'z')]
    const llamadas: string[] = []
    const caido: Sender = async op => {
      llamadas.push(op.opId)
      return op.opId === 'b' ? { ok: false, retry: true, reason: 'red' } : { ok: true }
    }
    const r1 = await drain(box, caido, now)
    expect(llamadas).toEqual(['a', 'b'])
    expect(r1.sent.map(o => o.opId)).toEqual(['a'])
    expect(r1.remaining.map(o => o.opId)).toEqual(['b', 'c'])
    const r2 = await drain(r1.remaining, async () => ({ ok: true }), now)
    expect(r2.remaining).toEqual([])
    expect(r2.sent.map(o => o.opId)).toEqual(['b', 'c'])
  })

  it('un rechazo definitivo va a dead con motivo y failedAt, y sigue con la siguiente', async () => {
    const send: Sender = async op => (op.opId === 'a' ? { ok: false, retry: false, reason: '403 42501' } : { ok: true })
    const r = await drain([upd('a', 'x'), upd('b', 'y')], send, now)
    expect(r.dead).toEqual([{ op: upd('a', 'x'), reason: '403 42501', failedAt: 999 }])
    expect(r.sent.map(o => o.opId)).toEqual(['b'])
    expect(r.remaining).toEqual([])
  })

  it('un insert rechazado manda a dead las ops siguientes de esa fila sin enviarlas, y envía las de otras filas', async () => {
    const enviadas: string[] = []
    const send: Sender = async op => {
      enviadas.push(op.opId)
      return op.opId === 'a' ? { ok: false, retry: false, reason: '409 23505' } : { ok: true }
    }
    const box = [ins('a', 'x'), upd('b', 'y'), upd('c', 'x'), upd('d', 'z')]
    const r = await drain(box, send, now)
    expect(enviadas).toEqual(['a', 'b', 'd'])
    expect(r.dead.map(d => [d.op.opId, d.reason])).toEqual([['a', '409 23505'], ['c', 'insert rechazado']])
    expect(r.sent.map(o => o.opId)).toEqual(['b', 'd'])
  })

  it('si send lanza, se trata como reintentable con el mensaje y no rechaza', async () => {
    const send: Sender = async () => { throw new Error('boom') }
    const r = await drain([upd('a', 'x'), upd('b', 'y')], send, now)
    expect(r.remaining.map(o => o.opId)).toEqual(['a', 'b'])
    expect(r.sent).toEqual([])
    expect(r.dead).toEqual([])
  })

  it('no muta la cola de entrada (congelada en profundidad)', async () => {
    const box = deepFreeze([ins('a', 'x'), upd('b', 'x'), upd('c', 'y')])
    const send: Sender = async op => (op.opId === 'a' ? { ok: false, retry: false, reason: 'no' } : { ok: false, retry: true, reason: 'red' })
    await expect(drain(box, send, now)).resolves.toBeDefined()
    expect(box).toHaveLength(3)
  })
})
