import { describe, expect, it } from 'vitest'
import { dayBase } from '../base'

const tokyo = { title: 'Hotel Tokio', date: '2028-04-10', endDate: '2028-04-13', lat: 35.68, lng: 139.76 }
const kyoto = { title: 'Ryokan Kioto', date: '2028-04-13', endDate: '2028-04-16', lat: 35.0, lng: 135.77 }

describe('dayBase', () => {
  it('el día de llegada solo hay vuelta al hotel', () => {
    expect(dayBase([tokyo, kyoto], '2028-04-10')).toEqual({ start: null, end: { title: 'Hotel Tokio', lat: 35.68, lng: 139.76 } })
  })
  it('un día intermedio sale y vuelve al mismo hotel', () => {
    const b = dayBase([tokyo, kyoto], '2028-04-11')
    expect(b.start?.title).toBe('Hotel Tokio')
    expect(b.end?.title).toBe('Hotel Tokio')
  })
  it('el día de cambio sale de uno y acaba en el otro', () => {
    const b = dayBase([tokyo, kyoto], '2028-04-13')
    expect(b.start?.title).toBe('Hotel Tokio')
    expect(b.end?.title).toBe('Ryokan Kioto')
  })
  it('el último día solo hay salida', () => {
    expect(dayBase([tokyo, kyoto], '2028-04-16')).toEqual({ start: { title: 'Ryokan Kioto', lat: 35.0, lng: 135.77 }, end: null })
  })
  it('sin fecha, sin reserva o sin coordenadas no hay base', () => {
    expect(dayBase([tokyo], null)).toEqual({ start: null, end: null })
    expect(dayBase([tokyo], '2028-05-01')).toEqual({ start: null, end: null })
    expect(dayBase([{ ...tokyo, lat: null }], '2028-04-11')).toEqual({ start: null, end: null })
  })
})
