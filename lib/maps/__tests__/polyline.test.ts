import { describe, expect, it } from 'vitest'
import { decodePolyline, encodePolyline } from '../polyline'

// Ejemplo de la documentación de Google.
const ENCODED = '_p~iF~ps|U_ulLnnqC_mqNvxq`@'
const POINTS = [{ lat: 38.5, lng: -120.2 }, { lat: 40.7, lng: -120.95 }, { lat: 43.252, lng: -126.453 }]

describe('decodePolyline', () => {
  it('decodifica el ejemplo de Google', () => {
    expect(decodePolyline(ENCODED)).toEqual(POINTS)
  })
  it('devuelve [] con texto vacío, cortado o raro', () => {
    expect(decodePolyline('')).toEqual([])
    expect(decodePolyline(ENCODED.slice(0, -1))).toEqual([])
    expect(decodePolyline('_p~iF')).toEqual([])
    expect(decodePolyline('no vale ñ')).toEqual([])
    expect(decodePolyline(null as unknown as string)).toEqual([])
  })
})

describe('encodePolyline', () => {
  it('codifica el ejemplo de Google', () => {
    expect(encodePolyline(POINTS)).toBe(ENCODED)
    expect(encodePolyline([])).toBe('')
  })
})
