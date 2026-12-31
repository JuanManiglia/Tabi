import { describe, expect, it } from 'vitest'
import { buildDraft, type Draft } from '../draft'
import { applyRecipe, changeLabel, extendChanges, extendToFit, type Change, type ChangeBody, type Recipe } from '../recipe'
import type { CatalogPlace } from '../types'

const COORDS: Record<string, [number, number]> = { tokio: [35.68, 139.76], kioto: [35.01, 135.77], osaka: [34.69, 135.5] }

function place(slug: string, city: string, o: Partial<CatalogPlace> = {}): CatalogPlace {
  const [lat, lng] = COORDS[city] ?? [35, 135]
  return {
    id: slug, slug, city, area: null, name: slug, nameJa: null, category: 'attraction', tastes: ['templos'],
    setting: 'exterior', stayMin: 120, why: 'x', lat, lng, googlePlaceId: null,
    photoUrl: null, photoAuthor: null, photoLicense: null, photoSource: null, rank: 2, ...o,
  }
}

const many = (city: string, n: number) => Array.from({ length: n }, (_, i) => place(`${city}${i}`, city))
const places = [...many('tokio', 10), ...many('kioto', 10), ...many('osaka', 6)]
const catalog = { places, dishes: [] }
const likedIds = [...many('tokio', 8), ...many('kioto', 8), ...many('osaka', 3)].map(p => p.id)

const recipe = (changes: Change[] = [], o: Partial<Recipe> = {}): Recipe => ({
  v: 1, days: 9, pace: 'equilibrado', startDate: null, tastes: ['templos'],
  cities: ['tokio', 'kioto', 'osaka'], likedIds, rejectedIds: [], likedDishIds: [], changes, ...o,
})
const change = (id: string, body: ChangeBody): Change => ({ ...body, id, at: 0, by: 'user' })
const stopIds = (r: Draft) => r.days.flatMap(d => d.stops).map(s => s.place.id)
const dayInCity = (r: Draft, city: string, id: string) =>
  r.days.filter(d => d.city === city).findIndex(d => d.stops.some(s => s.place.id === id)) + 1
const daysOf = (r: Draft, city: string) => r.days.filter(d => d.city === city).length
const run = (...changes: Change[]) => applyRecipe(recipe(changes), catalog)

describe('applyRecipe', () => {
  it('sin cambios equivale a buildDraft', () => {
    const r = run()
    const direct = buildDraft({
      liked: places.filter(p => likedIds.indexOf(p.id) >= 0),
      extras: places.filter(p => likedIds.indexOf(p.id) < 0),
      days: 9, pace: 'equilibrado', startDate: null, cities: ['tokio', 'kioto', 'osaka'], cityDays: {}, excluded: [], pins: {}, dishes: [],
    })
    expect(r).toEqual({ draft: direct, skipped: [], where: {} })
  })

  it('tripDays y cityDays', () => {
    const r = run(change('a', { kind: 'tripDays', days: 12 }), change('b', { kind: 'cityDays', city: 'osaka', days: 4 }))
    expect(r.draft.days).toHaveLength(12)
    expect(daysOf(r.draft, 'osaka')).toBe(4)
    expect(r.where).toEqual({ a: null, b: null })
  })

  it('removeCity, removeDay y removeStop', () => {
    expect(run(change('a', { kind: 'removeCity', city: 'osaka' })).draft.cityDays.map(c => c.city)).toEqual(['tokio', 'kioto'])
    const day = run(change('a', { kind: 'removeDay', city: 'tokio', placeIds: ['tokio0', 'tokio1'], days: 2 })).draft
    expect(daysOf(day, 'tokio')).toBe(2)
    expect(stopIds(day)).not.toContain('tokio0')
    expect(stopIds(run(change('a', { kind: 'removeStop', city: 'kioto', placeId: 'kioto2' })).draft)).not.toContain('kioto2')
  })

  it('moveStop y addStop fijan el día y where lo dice', () => {
    const r = applyRecipe(recipe([
      change('a', { kind: 'moveStop', city: 'kioto', placeId: 'kioto0', day: 2 }),
      change('b', { kind: 'addStop', city: 'tokio', placeId: 'tokio9', day: 1 }),
    ], { rejectedIds: ['tokio9'] }), catalog)
    expect(dayInCity(r.draft, 'kioto', 'kioto0')).toBe(2)
    expect(dayInCity(r.draft, 'tokio', 'tokio9')).toBe(1)
    const numberOf = (id: string) => r.draft.days.find(d => d.stops.some(s => s.place.id === id))!.number
    expect(r.where).toEqual({ a: numberOf('kioto0'), b: numberOf('tokio9') })
    expect(r.skipped).toEqual([])
  })

  it('addStop recupera un lugar quitado; moveStop sobre uno quitado no vale', () => {
    const quit = change('a', { kind: 'removeStop', city: 'kioto', placeId: 'kioto1' })
    const moved = run(quit, change('b', { kind: 'moveStop', city: 'kioto', placeId: 'kioto1', day: 1 }))
    expect(moved.skipped).toEqual(['b'])
    expect(stopIds(moved.draft)).not.toContain('kioto1')
    const back = run(quit, change('b', { kind: 'addStop', city: 'kioto', placeId: 'kioto1', day: 1 }))
    expect(dayInCity(back.draft, 'kioto', 'kioto1')).toBe(1)
  })

  it('los cambios no válidos se saltan sin alterar nada', () => {
    const bad: ChangeBody[] = [
      { kind: 'tripDays', days: 1 }, { kind: 'tripDays', days: 31 }, { kind: 'tripDays', days: 3.5 },
      { kind: 'cityDays', city: 'nara', days: 2 }, { kind: 'cityDays', city: 'tokio', days: 0 },
      { kind: 'removeCity', city: 'nara' }, { kind: 'removeDay', city: 'nara', placeIds: ['tokio0'], days: 1 },
      { kind: 'removeStop', city: 'tokio', placeId: 'nada' }, { kind: 'moveStop', city: 'tokio', placeId: 'kioto0', day: 1 },
      { kind: 'addStop', city: 'tokio', placeId: 'tokio0', day: 0 },
    ]
    const r = run(...bad.map((b, i) => change(`c${i}`, b)))
    expect(r.skipped).toEqual(bad.map((_, i) => `c${i}`))
    expect(r.draft).toEqual(run().draft)
  })

  it('no se puede quitar la última ciudad', () => {
    const r = run(
      change('a', { kind: 'removeCity', city: 'osaka' }),
      change('b', { kind: 'removeCity', city: 'kioto' }),
      change('c', { kind: 'removeCity', city: 'tokio' }),
    )
    expect(r.skipped).toEqual(['c'])
    expect(r.draft.cityDays.map(c => c.city)).toEqual(['tokio'])
  })

  it('quitar un cambio de en medio deja aplicados los demás', () => {
    const a = change('a', { kind: 'moveStop', city: 'kioto', placeId: 'kioto0', day: 3 })
    const b = change('b', { kind: 'moveStop', city: 'tokio', placeId: 'tokio0', day: 3 })
    const both = run(a, b)
    expect(dayInCity(both.draft, 'kioto', 'kioto0')).toBe(3)
    expect(dayInCity(both.draft, 'tokio', 'tokio0')).toBe(3)
    const only = run(b)
    expect(dayInCity(only.draft, 'tokio', 'tokio0')).toBe(3)
    expect(only.draft).toEqual(buildDraft({
      liked: places.filter(p => likedIds.indexOf(p.id) >= 0), extras: places.filter(p => likedIds.indexOf(p.id) < 0),
      days: 9, pace: 'equilibrado', cities: ['tokio', 'kioto', 'osaka'], pins: { tokio0: 3 },
    }))
  })

  it('moveStop a un día que ya no existe queda saltado', () => {
    const r = run(
      change('a', { kind: 'moveStop', city: 'kioto', placeId: 'kioto0', day: 3 }),
      change('b', { kind: 'cityDays', city: 'kioto', days: 2 }),
    )
    expect(r.skipped).toEqual(['a'])
    expect(r.where.a).toBeNull()
    expect(daysOf(r.draft, 'kioto')).toBe(2)
  })

  it('solo cuentan los días fijados más recientes, dejando una ciudad libre', () => {
    const r = run(
      change('a', { kind: 'cityDays', city: 'tokio', days: 2 }),
      change('b', { kind: 'cityDays', city: 'kioto', days: 2 }),
      change('c', { kind: 'cityDays', city: 'osaka', days: 2 }),
    )
    expect(r.draft.cityDays.map(c => [c.city, c.days, c.fixed])).toEqual([['tokio', 5, false], ['kioto', 2, true], ['osaka', 2, true]])
    const one = applyRecipe(recipe([change('a', { kind: 'cityDays', city: 'tokio', days: 2 })], { cities: ['tokio'] }), catalog)
    expect(one.draft.days).toHaveLength(9)
    expect(one.draft.cityDays[0].fixed).toBe(false)
  })

  it('no muta la receta ni el catálogo', () => {
    const r = recipe([change('a', { kind: 'removeCity', city: 'osaka' })])
    const copy = JSON.parse(JSON.stringify({ r, catalog }))
    applyRecipe(r, catalog)
    expect({ r, catalog }).toEqual(copy)
  })
})

describe('changeLabel', () => {
  it('escribe cada tipo', () => {
    const c = { places: [place('f', 'kioto', { name: 'Fushimi Inari' })] }
    const label = (b: ChangeBody) => changeLabel(b, c)
    expect(label({ kind: 'tripDays', days: 19 })).toBe('Viaje de 19 días')
    expect(label({ kind: 'cityDays', city: 'hakone', days: 2 })).toBe('Hakone: 2 días')
    expect(label({ kind: 'cityDays', city: 'hakone', days: 1 })).toBe('Hakone: 1 día')
    expect(label({ kind: 'removeCity', city: 'nara' })).toBe('Quitaste Nara')
    expect(label({ kind: 'removeDay', city: 'kioto', placeIds: [], days: 1 })).toBe('Quitaste un día de Kioto')
    expect(label({ kind: 'removeStop', city: 'kioto', placeId: 'f' })).toBe('Quitaste Fushimi Inari')
    expect(label({ kind: 'moveStop', city: 'kioto', placeId: 'f', day: 2 })).toBe('Fushimi Inari al día 2 de Kioto')
    expect(label({ kind: 'addStop', city: 'kioto', placeId: 'x', day: 2 })).toBe('Añadiste Lugar al día 2 de Kioto')
  })
})

describe('extendChanges', () => {
  const extend = (r: Recipe) => {
    const first = applyRecipe(r, catalog).draft
    const changes = extendChanges(first).map((b, i) => change(`x${i}`, b))
    return { first, changes, after: applyRecipe({ ...r, changes: r.changes.concat(changes) }, catalog) }
  }

  it('si no falta nada no propone nada', () => {
    expect(extendChanges(applyRecipe(recipe([], { days: 20 }), catalog).draft)).toEqual([])
  })

  it('al aplicarlos cabe todo', () => {
    for (let days = 3; days <= 6; days++) {
      const { first, changes, after } = extend(recipe([], { days }))
      expect(first.needTotal).toBeGreaterThan(first.days.length)
      expect(changes[0]).toMatchObject({ kind: 'tripDays', days: first.needTotal })
      expect(after.skipped).toEqual([])
      expect(after.draft.needTotal).toBe(after.draft.days.length)
    }
  })
})

describe('ciudades que no entran y extendToFit', () => {
  const few = recipe([], { days: 2 })

  it('con menos días que ciudades avisa de cuál se queda fuera y la cuenta en lo que falta', () => {
    const r = applyRecipe(few, catalog).draft
    expect(r.dropped).toHaveLength(1)
    expect(r.cityDays.map(c => c.city)).not.toContain(r.dropped[0])
    const needs = r.cityDays.reduce((n, c) => n + c.needDays, 0)
    expect(r.needTotal).toBe(r.days.length + needs + 1)
  })

  it('si cabe todo no hay nada fuera ni nada que alargar', () => {
    const r = recipe([], { days: 20 })
    expect(applyRecipe(r, catalog).draft.dropped).toEqual([])
    expect(extendToFit(r, catalog)).toBeNull()
  })

  it('alargar una sola vez deja todo dentro', () => {
    for (let days = 2; days <= 6; days++) {
      const r = recipe([], { days })
      const fit = extendToFit(r, catalog)!
      const changes = fit.changes.map((b, i) => change(`x${i}`, b))
      const after = applyRecipe({ ...r, changes }, catalog)
      expect(after.skipped).toEqual([])
      expect(after.draft.days).toHaveLength(fit.days)
      expect(after.draft.dropped).toEqual([])
      expect(after.draft.needTotal).toBe(fit.days)
      expect(extendToFit({ ...r, changes }, catalog)).toBeNull()
      // Un solo cambio de cada tipo: el historial no se llena de pasos intermedios
      expect(fit.changes.filter(b => b.kind === 'tripDays')).toHaveLength(1)
    }
  })

  it('si haría falta pasar del máximo dice cuántos días y no propone cambios', () => {
    const lots = [...many('tokio', 200)]
    const big = { places: lots, dishes: [] }
    const fit = extendToFit(recipe([], { days: 3, cities: ['tokio'], likedIds: lots.map(p => p.id) }), big)!
    expect(fit.days).toBeGreaterThan(30)
    expect(fit.changes).toEqual([])
  })
})

describe('quitar una parada deja su hueco vacío', () => {
  const byDay = (r: Draft) => r.days.map(d => d.stops.map(s => s.place.id))

  it('el resto del viaje no cambia y no entra nada en su lugar', () => {
    const before = run().draft
    for (const gone of [before.days[0].stops[0], before.days.flatMap(d => d.stops).find(s => s.suggested)].filter(Boolean)) {
      const id = gone!.place.id
      const after = run(change('a', { kind: 'removeStop', city: gone!.place.city, placeId: id })).draft
      expect(byDay(after)).toEqual(byDay(before).map(day => day.filter(x => x !== id)))
      expect(after.wishlist.map(p => p.id)).not.toContain(id)
    }
  })

  it('volver a añadirla la devuelve, y moverla una vez quitada no aplica', () => {
    const before = run().draft
    const id = before.days[0].stops[0].place.id
    const off = change('a', { kind: 'removeStop', city: 'tokio', placeId: id })
    expect(run(off, change('b', { kind: 'moveStop', city: 'tokio', placeId: id, day: 2 })).skipped).toEqual(['b'])
    const back = run(off, change('c', { kind: 'addStop', city: 'tokio', placeId: id, day: 1 })).draft
    expect(dayInCity(back, 'tokio', id)).toBe(1)
  })
})

describe('quedarse una sugerencia («ME LA QUEDO»)', () => {
  const snapshot = (r: Draft) => r.days.map(d => d.stops.map(s => `${s.place.id}${s.suggested ? '?' : ''}`))
  const keepEvery = (base: Recipe) => {
    const before = applyRecipe(base, catalog).draft
    let kept = 0
    for (const day of before.days) {
      for (const s of day.stops.filter(x => x.suggested)) {
        const cityDay = before.days.filter(d => d.city === day.city).findIndex(d => d.number === day.number) + 1
        const keep = change('k', { kind: 'keepStop', city: day.city, placeId: s.place.id, day: cityDay })
        const after = applyRecipe({ ...base, changes: [keep] }, catalog)
        // La misma parada, en el mismo día, ya sin marca; el resto del viaje igual
        expect(after.skipped).toEqual([])
        expect(snapshot(after.draft).map(d => [...d].sort())).toEqual(
          snapshot(before).map(d => d.map(x => (x === `${s.place.id}?` ? s.place.id : x)).sort()),
        )
        kept++
      }
    }
    expect(kept).toBeGreaterThan(0)
  }

  it('en una ciudad con lugares elegidos', () => keepEvery(recipe()))
  it('en una ciudad sin nada marcado (sugerencias de arranque)', () => keepEvery(recipe([], { likedIds: many('tokio', 3).map(p => p.id) })))

  it('sigue elegida tras otros cambios y se puede quitar', () => {
    const before = run().draft
    const day = before.days.find(d => d.stops.some(s => s.suggested))!
    const id = day.stops.find(s => s.suggested)!.place.id
    const cityDay = before.days.filter(d => d.city === day.city).findIndex(d => d.number === day.number) + 1
    const keep = change('k', { kind: 'keepStop', city: day.city, placeId: id, day: cityDay })
    const longer = run(keep, change('t', { kind: 'tripDays', days: 12 })).draft
    expect(longer.days.flatMap(d => d.stops).find(s => s.place.id === id)?.suggested).toBe(false)
    expect(stopIds(run(keep, change('r', { kind: 'removeStop', city: day.city, placeId: id })).draft)).not.toContain(id)
    expect(changeLabel(keep, { places })).toBe(`Te quedas con ${id}`)
  })
})
