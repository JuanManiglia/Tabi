import { describe, expect, it } from 'vitest'
import { directionsParams, durationFromDirections, legKey, parseLegRequests, pathFromDirections } from '../legTimes'

const A = { lat: 35.7148, lng: 139.7967 }
const B = { lat: 35.7101, lng: 139.8107 }

describe('legKey', () => {
  it('usa coordenadas sin place_id', () => {
    expect(legKey(A, B, 'WALKING')).toBe('35.7148,139.7967>35.7101,139.8107|WALKING')
  })
  it('usa place_id cuando existe', () => {
    expect(legKey({ ...A, placeId: 'abc' }, B, 'TRANSIT')).toBe('place_id:abc>35.7101,139.8107|TRANSIT')
    expect(legKey({ ...A, placeId: null }, B, 'DRIVING')).toBe('35.7148,139.7967>35.7101,139.8107|DRIVING')
  })
})

describe('parseLegRequests', () => {
  const ok = { key: 'k1', from: A, to: B, mode: 'WALKING' }
  it('acepta tramos válidos y limita', () => {
    expect(parseLegRequests({ legs: [ok, { ...ok, key: 'k2' }, { ...ok, key: 'k3' }] }, 2)).toHaveLength(2)
  })
  it('rechaza cuerpos y tramos inválidos', () => {
    expect(parseLegRequests(null, 12)).toBeNull()
    expect(parseLegRequests({}, 12)).toBeNull()
    expect(parseLegRequests({ legs: [{ ...ok, mode: 'FLYING' }] }, 12)).toBeNull()
    expect(parseLegRequests({ legs: [{ ...ok, from: { lat: 99, lng: 0 } }] }, 12)).toBeNull()
    expect(parseLegRequests({ legs: [{ ...ok, to: { lat: NaN, lng: 0 } }] }, 12)).toBeNull()
    expect(parseLegRequests({ legs: [{ ...ok, key: '' }] }, 12)).toBeNull()
  })
  it('conserva departAt solo en transporte público', () => {
    const r = parseLegRequests({ legs: [{ ...ok, departAt: 1800000000 }, { ...ok, key: 't', mode: 'TRANSIT', departAt: 1800000000.7 }] }, 12)!
    expect(r[0].departAt).toBeUndefined()
    expect(r[1].departAt).toBe(1800000000)
  })
  it('descarta place_id sospechoso', () => {
    const r = parseLegRequests({ legs: [{ ...ok, from: { ...A, placeId: 'a&b=c' } }] }, 12)!
    expect(r[0].from.placeId).toBeUndefined()
  })
})

describe('directionsParams', () => {
  it('a pie: sin parámetros de transporte', () => {
    const p = directionsParams({ key: 'k', from: A, to: B, mode: 'WALKING' }, 'KEY')
    expect(p.get('mode')).toBe('walking')
    expect(p.get('language')).toBe('es')
    expect(p.get('departure_time')).toBeNull()
  })
  it('bus, tren y shinkansen filtran como la web', () => {
    expect(directionsParams({ key: 'k', from: A, to: B, mode: 'TRANSIT' }, 'K').get('transit_mode')).toBe('bus')
    const rail = directionsParams({ key: 'k', from: A, to: B, mode: 'SHINKANSEN', departAt: 1800000000 }, 'K')
    expect(rail.get('mode')).toBe('transit')
    expect(rail.get('transit_mode')).toBe('subway|train|tram|rail')
    expect(rail.get('departure_time')).toBe('1800000000')
    expect(directionsParams({ key: 'k', from: A, to: B, mode: 'TRANSIT_RAIL' }, 'K').get('departure_time')).toBe('now')
  })
  it('place_id en origen y destino', () => {
    const p = directionsParams({ key: 'k', from: { ...A, placeId: 'x' }, to: B, mode: 'DRIVING' }, 'K')
    expect(p.get('origin')).toBe('place_id:x')
    expect(p.get('destination')).toBe('35.7101,139.8107')
  })
})

describe('durationFromDirections', () => {
  const route = (...secs: number[]) => ({ status: 'OK', routes: [{ legs: secs.map(value => ({ duration: { value } })) }] })
  it('suma tramos y redondea hacia arriba', () => {
    expect(durationFromDirections(route(600))).toBe(10)
    expect(durationFromDirections(route(601))).toBe(11)
    expect(durationFromDirections(route(100, 100))).toBe(4)
  })
  it('null sin ruta', () => {
    expect(durationFromDirections({ status: 'ZERO_RESULTS', routes: [] })).toBeNull()
    expect(durationFromDirections({ routes: [] })).toBeNull()
    expect(durationFromDirections({ status: 'OK', routes: [{ legs: [] }] })).toBeNull()
    expect(durationFromDirections({ status: 'OK', routes: [{ legs: [{}] }] })).toBeNull()
    expect(durationFromDirections(null)).toBeNull()
  })
})

describe('pathFromDirections', () => {
  it('saca el trazado resumido de la primera ruta', () => {
    expect(pathFromDirections({ status: 'OK', routes: [{ overview_polyline: { points: 'abc' } }, { overview_polyline: { points: 'zzz' } }] })).toBe('abc')
  })
  it('null sin trazado', () => {
    expect(pathFromDirections(null)).toBeNull()
    expect(pathFromDirections({})).toBeNull()
    expect(pathFromDirections({ routes: [] })).toBeNull()
    expect(pathFromDirections({ routes: [{}] })).toBeNull()
    expect(pathFromDirections({ routes: [{ overview_polyline: { points: '' } }] })).toBeNull()
    expect(pathFromDirections({ routes: [{ overview_polyline: { points: 3 } }] })).toBeNull()
  })
})
