import { describe, expect, it } from 'vitest'
import { buildDraft, type Draft } from '../draft'
import type { CatalogPlace } from '../types'

const COORDS: Record<string, [number, number]> = { tokio: [35.68, 139.76], kioto: [35.01, 135.77] }

function place(slug: string, city: string, o: Partial<CatalogPlace> = {}): CatalogPlace {
  const [lat, lng] = COORDS[city] ?? [35, 135]
  return {
    id: slug, slug, city, area: null, name: slug, nameJa: null, category: 'attraction', tastes: ['templos'],
    setting: 'exterior', stayMin: 120, why: 'x', lat, lng, googlePlaceId: null,
    photoUrl: null, photoAuthor: null, photoLicense: null, photoSource: null, rank: 2, ...o,
  }
}

const many = (city: string, n: number, o: Partial<CatalogPlace> = {}) => Array.from({ length: n }, (_, i) => place(`${city}${i}`, city, o))
const idsByDay = (r: Draft, city: string) => r.days.filter(d => d.city === city).map(d => d.stops.map(s => s.place.id))
const dayIn = (r: Draft, city: string, id: string) => idsByDay(r, city).findIndex(ids => ids.indexOf(id) >= 0) + 1
const pace = 'equilibrado' as const

describe('buildDraft · lugares fijados a un día', () => {
  it('respeta el pin aunque el día quede por encima de la capacidad', () => {
    const liked = many('tokio', 8)
    const pins: Record<string, number> = {}
    for (let i = 0; i < 6; i++) pins[`tokio${i}`] = 2
    const r = buildDraft({ liked, days: 2, pace, pins })
    for (let i = 0; i < 6; i++) expect(dayIn(r, 'tokio', `tokio${i}`)).toBe(2)
    expect(idsByDay(r, 'tokio')[1]).toHaveLength(6)
    // El otro día sigue llenándose con el resto
    expect(idsByDay(r, 'tokio')[0].sort()).toEqual(['tokio6', 'tokio7'])
    expect(r.pinsIgnored).toEqual([])
    expect(r.wishlist).toEqual([])
  })

  it('un lugar de peor rank fijado no se cae a la wishlist', () => {
    const liked = [...many('tokio', 6, { rank: 1 }), place('flojo', 'tokio', { rank: 3 })]
    const r = buildDraft({ liked, days: 1, pace, pins: { flojo: 1 } })
    expect(dayIn(r, 'tokio', 'flojo')).toBe(1)
    expect(r.wishlist.map(p => p.id)).not.toContain('flojo')
  })

  it('partir días no saca un fijado ni cambia su número', () => {
    // Pocos lugares y muchos días: obliga a partir
    const liked = many('tokio', 4, { stayMin: 30 })
    for (let n = 2; n <= 5; n++) {
      for (let day = 1; day <= n; day++) {
        const r = buildDraft({ liked, days: n, pace, pins: { tokio0: day, tokio3: day } })
        expect(dayIn(r, 'tokio', 'tokio0')).toBe(day)
        expect(dayIn(r, 'tokio', 'tokio3')).toBe(day)
        expect(r.days.flatMap(d => d.stops).map(s => s.place.id).sort()).toEqual(['tokio0', 'tokio1', 'tokio2', 'tokio3'])
      }
    }
  })

  it('una parada de paso fijada se queda en su día', () => {
    const liked = [...many('tokio', 4, { stayMin: 30 }), place('paso', 'tokio', { passing: true, stayMin: 15 })]
    const r = buildDraft({ liked, days: 3, pace, pins: { paso: 3 } })
    expect(dayIn(r, 'tokio', 'paso')).toBe(3)
  })

  it('un pin fuera de los días de la ciudad o no válido se ignora y se reporta', () => {
    const liked = [...many('tokio', 3), place('k', 'kioto')]
    const base = buildDraft({ liked, days: 4, pace })
    for (const day of [9, 0, -1, 1.5]) {
      const r = buildDraft({ liked, days: 4, pace, pins: { tokio0: day } })
      expect(r.pinsIgnored).toEqual(['tokio0'])
      expect(r.days).toEqual(base.days)
    }
  })

  it('se reporta si la ciudad del lugar no está en el viaje', () => {
    const r = buildDraft({ liked: [place('t', 'tokio'), place('k', 'kioto')], days: 3, pace, cities: ['tokio'], pins: { k: 1 } })
    expect(r.pinsIgnored).toEqual(['k'])
    expect(r.wishlist.map(p => p.id)).toEqual(['k'])
  })

  it('un extra con pin entra como elegido', () => {
    const extras = [place('e', 'tokio', { rank: 3 })]
    const r = buildDraft({ liked: many('tokio', 8), extras, days: 2, pace, pins: { e: 2 } })
    const stop = r.days[1].stops.find(s => s.place.id === 'e')
    expect(stop?.suggested).toBe(false)
  })

  it('fijar una sugerencia sembrada no cambia las demás', () => {
    const extras = [place('k1', 'kioto'), place('k2', 'kioto')]
    const input = { liked: [place('t', 'tokio')], extras, days: 4, pace, cities: ['tokio', 'kioto'] }
    const r = buildDraft({ ...input, pins: { k2: 2 } })
    expect(dayIn(r, 'kioto', 'k2')).toBe(2)
    const stops = r.days.flatMap(d => d.stops)
    expect(stops.find(s => s.place.id === 'k2')?.suggested).toBe(false)
    expect(stops.find(s => s.place.id === 'k1')?.suggested).toBe(true)
    expect(r.cityDays.map(c => c.days)).toEqual(buildDraft(input).cityDays.map(c => c.days))
  })

  it('un excluido no aparece aunque tenga pin', () => {
    const r = buildDraft({ liked: many('tokio', 3), extras: [place('e', 'tokio')], days: 2, pace, excluded: ['tokio0', 'e'], pins: { tokio0: 1, e: 1 } })
    const ids = r.days.flatMap(d => d.stops).map(s => s.place.id)
    expect(ids).not.toContain('tokio0')
    expect(ids).not.toContain('e')
    expect(r.pinsIgnored).toEqual([])
  })

  it('sin pins el resultado es el de siempre y no muta la entrada', () => {
    const input = { liked: [...many('tokio', 9), ...many('kioto', 3)], extras: [place('e', 'kioto')], days: 5, pace }
    const copy = JSON.parse(JSON.stringify(input))
    expect(buildDraft({ ...input, pins: {} })).toEqual(buildDraft(input))
    buildDraft({ ...input, pins: { e: 1, tokio1: 2 } })
    expect(input).toEqual(copy)
  })

  it('en un borrador vacío los pins se reportan sin ser enumerables', () => {
    const r = buildDraft({ liked: [], days: 3, pace, pins: { x: 1 } })
    expect(r.pinsIgnored).toEqual(['x'])
    expect(Object.keys(r)).not.toContain('pinsIgnored')
  })

  it('mover una parada no arrastra a las demás de su día', () => {
    // Dos zonas lejanas: tres paradas en cada una, un día por zona
    const este = [0, 1, 2].map(i => place(`este${i}`, 'tokio', { rank: 1, lat: 35.71 + i * 0.002, lng: 139.79 }))
    const oeste = [0, 1, 2].map(i => place(`oeste${i}`, 'tokio', { lat: 35.69 + i * 0.002, lng: 139.70 }))
    const liked = [...este, ...oeste]
    const antes = buildDraft({ liked, days: 2, pace })
    expect(dayIn(antes, 'tokio', 'este0')).toBe(1)
    const r = buildDraft({ liked, days: 2, pace, pins: { este0: 2 } })
    expect(dayIn(r, 'tokio', 'este0')).toBe(2)
    for (const p of liked) if (p.id !== 'este0') expect(dayIn(r, 'tokio', p.id)).toBe(dayIn(antes, 'tokio', p.id))
    expect(r.pinsIgnored).toEqual([])
  })
})
