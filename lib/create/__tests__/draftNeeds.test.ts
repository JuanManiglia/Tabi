import { describe, expect, it } from 'vitest'
import { buildDraft } from '../draft'
import type { CatalogDish, CatalogPlace } from '../types'

const COORDS: Record<string, [number, number]> = { tokio: [35.68, 139.76], kioto: [35.01, 135.77] }

function place(slug: string, city: string, o: Partial<CatalogPlace> = {}): CatalogPlace {
  const [lat, lng] = COORDS[city] ?? [35, 135]
  return {
    id: slug, slug, city, area: null, name: slug, nameJa: null, category: 'attraction', tastes: ['templos'],
    setting: 'exterior', stayMin: 120, why: 'x', lat, lng, googlePlaceId: null,
    photoUrl: null, photoAuthor: null, photoLicense: null, photoSource: null, rank: 2, ...o,
  }
}

function dish(slug: string, city: string): CatalogDish {
  return {
    id: slug, slug, city, name: slug, nameJa: null, kind: 'plato', why: 'x', rank: 2,
    photoUrl: null, photoAuthor: null, photoLicense: null, photoSource: null,
  }
}

const many = (city: string, n: number) => Array.from({ length: n }, (_, i) => place(`${city}${i}`, city))
const pace = 'equilibrado' as const

describe('buildDraft · qué falta en cada ciudad', () => {
  it('con más lugares de los que caben pide días y al darlos entra todo', () => {
    const liked = [...many('tokio', 12), ...many('kioto', 2)]
    const input = { liked, days: 3, pace, cities: ['tokio', 'kioto'] }
    const r = buildDraft(input)
    const tokio = r.cityDays.find(c => c.city === 'tokio')!
    expect(tokio.left.length).toBeGreaterThan(0)
    expect(tokio.needDays).toBeGreaterThanOrEqual(1)
    expect(tokio.left.map(p => p.slug)).toEqual(tokio.left.map(p => p.slug).sort())
    expect(r.needTotal).toBe(3 + tokio.needDays)
    const more = buildDraft({ ...input, days: r.needTotal, cityDays: { tokio: tokio.days + tokio.needDays } })
    expect(more.cityDays.find(c => c.city === 'tokio')!.left).toEqual([])
    expect(more.needTotal).toBe(more.days.length)
  })

  it('donde todo cabe no falta nada', () => {
    const r = buildDraft({ liked: many('tokio', 4), days: 2, pace })
    expect(r.cityDays[0]).toMatchObject({ left: [], needDays: 0, dishesLeft: [] })
    expect(r.needTotal).toBe(2)
  })

  it('como mucho pide 5 días', () => {
    const r = buildDraft({ liked: many('tokio', 60), days: 1, pace })
    expect(r.cityDays[0].needDays).toBe(5)
  })

  it('las sugerencias sembradas no cuentan como fuera', () => {
    const extras = [place('k1', 'kioto', { stayMin: 390 }), place('k2', 'kioto', { stayMin: 390 })]
    const r = buildDraft({ liked: [place('t', 'tokio')], extras, days: 2, pace, cities: ['tokio', 'kioto'] })
    expect(r.cityDays.find(c => c.city === 'kioto')).toMatchObject({ left: [], needDays: 0 })
  })

  it('los platos que no entran salen en su ciudad', () => {
    const r = buildDraft({ liked: [place('t', 'tokio')], days: 1, pace, dishes: [dish('a', 'tokio'), dish('b', 'tokio'), dish('c', 'tokio'), dish('d', 'tokio')] })
    expect(r.cityDays[0].dishesLeft.map(d => d.id)).toEqual(['d'])
  })

  it('en un borrador vacío needTotal son los días pedidos y no es enumerable', () => {
    const r = buildDraft({ liked: [], days: 3, pace })
    expect(r.needTotal).toBe(3)
    expect(buildDraft({ liked: [], days: 0, pace }).needTotal).toBe(0)
    expect(Object.keys(r)).not.toContain('needTotal')
  })
})
