import { describe, expect, it } from 'vitest'
import { CITIES, cityOf } from '../cities'
import { formatLeg, haversineKm, routeLegs, TRAIN_MIN, trainMinutes } from '../legs'
import type { CatalogPlace } from '../types'

const base = (city: string) => ({ city, excursion: false, base: null })
const trip = (city: string, from: string) => ({ city, excursion: true, base: from })

describe('haversineKm', () => {
  it('Tokio–Kioto entre centros', () => {
    const km = haversineKm(cityOf('tokio')!, cityOf('kioto')!)
    expect(km).toBeGreaterThan(365)
    expect(km).toBeLessThan(375)
  })
})

describe('routeLegs', () => {
  it('respeta el orden y cuelga cada excursión de su base', () => {
    const { points, legs } = routeLegs(
      [base('tokio'), trip('nikko', 'tokio'), base('hakone'), trip('nara', 'kioto'), base('kioto')], [],
    )
    expect(points.map(p => p.city)).toEqual(['tokio', 'nikko', 'hakone', 'nara', 'kioto'])
    expect(legs.map(l => `${l.from.city}>${l.to.city}${l.excursion ? '*' : ''}`)).toEqual([
      'tokio>nikko*', 'tokio>hakone', 'hakone>kioto', 'kioto>nara*',
    ])
    expect(legs[0].minutes).toBe(110)
    expect(legs[2].minutes).toBeNull()
    expect(legs[2].km).toBe(Math.round(haversineKm(cityOf('hakone')!, cityOf('kioto')!)))
  })

  it('usa la media de los lugares si la ciudad no está en la tabla', () => {
    const places = [{ city: 'nueva', lat: 34, lng: 134 }, { city: 'nueva', lat: 36, lng: 136 }] as CatalogPlace[]
    const { points } = routeLegs([base('nueva'), base('fantasma')], places)
    expect(points).toHaveLength(1)
    expect(points[0]).toMatchObject({ lat: 35, lng: 135, name: 'nueva' })
  })

  it('con una sola ciudad no hay tramos', () => {
    expect(routeLegs([base('tokio')], []).legs).toEqual([])
  })
})

describe('tiempos de tren', () => {
  it('es simétrico, sin pares repetidos y solo con ciudades conocidas', () => {
    for (const key of Object.keys(TRAIN_MIN)) {
      const [a, b] = key.split('-')
      expect(CITIES.some(c => c.key === a)).toBe(true)
      expect(CITIES.some(c => c.key === b)).toBe(true)
      expect(trainMinutes(b, a)).toBe(TRAIN_MIN[key])
      expect(TRAIN_MIN[`${b}-${a}`]).toBeUndefined()
    }
    expect(trainMinutes('takayama', 'miyajima')).toBeNull()
  })

  it('formatea', () => {
    expect(formatLeg(45)).toBe('≈ 45 MIN')
    expect(formatLeg(135)).toBe('≈ 2 H 15')
    expect(formatLeg(125)).toBe('≈ 2 H 05')
    expect(formatLeg(120)).toBe('≈ 2 H')
  })
})
