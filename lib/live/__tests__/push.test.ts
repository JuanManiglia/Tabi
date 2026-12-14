import { describe, expect, it } from 'vitest'
import { buildPushMessages, chunk, deadTokens } from '../push'

const A = 'ExponentPushToken[aaaa]'
const B = 'ExpoPushToken[bbbb]'
const base = { tripId: 't1', tripTitle: 'Japón', actorName: 'Ana', tokens: [A, B] }

describe('buildPushMessages', () => {
  it('visited con siguiente parada', () => {
    const [m] = buildPushMessages({ ...base, kind: 'visited', stopId: 's1', stopTitle: 'Sensō-ji', nextTitle: 'Nakamise' })
    expect(m).toEqual({
      to: A, title: 'Japón', body: 'Ana marcó Sensō-ji. Siguiente: Nakamise.',
      data: { tripId: 't1', stopId: 's1' }, channelId: 'grupo', sound: 'default', priority: 'high',
    })
  })

  it('visited sin siguiente ni nombre ni título de viaje', () => {
    const [m] = buildPushMessages({ ...base, kind: 'visited', tripTitle: null, actorName: ' ', stopTitle: 'Sensō-ji', tokens: [A] })
    expect(m.title).toBe('Tabi')
    expect(m.body).toBe('El guía marcó Sensō-ji.')
    expect(m.data).toEqual({ tripId: 't1' })
  })

  it('plan', () => {
    const [m] = buildPushMessages({ ...base, kind: 'plan', stopId: 's1', tokens: [A] })
    expect(m.body).toBe('Ana cambió el plan de hoy.')
    expect(m.data).toEqual({ tripId: 't1' })
  })

  it('descarta duplicados y tokens no válidos', () => {
    const out = buildPushMessages({ ...base, kind: 'plan', tokens: [A, A, 'abc', '', 'FooPushToken[x]', B] })
    expect(out.map(m => m.to)).toEqual([A, B])
  })
})

describe('chunk', () => {
  it('parte en lotes', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]])
    expect(chunk([], 100)).toEqual([])
  })
})

describe('deadTokens', () => {
  it('devuelve los tokens con DeviceNotRegistered', () => {
    const tickets = [{ status: 'ok' }, { status: 'error', details: { error: 'DeviceNotRegistered' } }, { status: 'error', details: { error: 'MessageRateExceeded' } }]
    expect(deadTokens([A, B, 'ExpoPushToken[c]'], tickets)).toEqual([B])
  })
  it('tolera respuestas raras', () => {
    expect(deadTokens([A], null)).toEqual([])
    expect(deadTokens([A], [null])).toEqual([])
  })
})
