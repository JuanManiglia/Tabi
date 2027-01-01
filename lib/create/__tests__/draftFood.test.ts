import { describe, expect, it } from 'vitest'
import { buildDraft, type Draft } from '../draft'
import { applyRecipe, type Recipe } from '../recipe'
import type { CatalogDish, CatalogPlace, DishKind } from '../types'

const COORDS: Record<string, [number, number]> = { tokio: [35.68, 139.76], kioto: [35.01, 135.77] }

function place(slug: string, city: string): CatalogPlace {
  const [lat, lng] = COORDS[city]
  return {
    id: slug, slug, city, area: null, name: slug, nameJa: null, category: 'attraction', tastes: ['templos'],
    setting: 'exterior', stayMin: 120, why: 'x', lat, lng, googlePlaceId: null,
    photoUrl: null, photoAuthor: null, photoLicense: null, photoSource: null, rank: 2,
  }
}

function dish(slug: string, city: string, kind: DishKind = 'plato', rank: 1 | 2 | 3 = 2): CatalogDish {
  return {
    id: slug, slug, city, name: slug, nameJa: null, kind, why: 'x', rank,
    photoUrl: null, photoAuthor: null, photoLicense: null, photoSource: null,
  }
}

const places = [...Array.from({ length: 8 }, (_, i) => place(`tokio${i}`, 'tokio')), ...Array.from({ length: 4 }, (_, i) => place(`kioto${i}`, 'kioto'))]
const plates = Array.from({ length: 14 }, (_, i) => dish(`p${String(i).padStart(2, '0')}`, 'tokio'))
const treats = Array.from({ length: 6 }, (_, i) => dish(`s${i}`, 'tokio', i % 2 ? 'bebida' : 'dulce'))
const few = [dish('k-plato', 'kioto'), dish('k-dulce', 'kioto', 'dulce')]
const dishes = [...plates, ...treats, ...few]
const catalog = { places, dishes }

const recipe = (o: Partial<Recipe> = {}): Recipe => ({
  v: 1, days: 6, pace: 'equilibrado', startDate: null, tastes: [], cities: ['tokio', 'kioto'],
  likedIds: places.map(p => p.id), rejectedIds: [], likedDishIds: [], changes: [], ...o,
})
const run = (o: Partial<Recipe> = {}) => applyRecipe(recipe(o), catalog).draft
const eatIds = (r: Draft) => r.days.map(d => d.eat.map(x => x.id))
const allEat = (r: Draft) => r.days.flatMap(d => d.eat.map(x => x.id))
const suggested = (r: Draft) => r.days.flatMap(d => d.eatSuggested ?? [])

describe('comida por día', () => {
  it('como mucho 3 platos y 2 caprichos, y se completan si hay de dónde', () => {
    const r = run()
    for (const d of r.days.filter(x => x.city === 'tokio')) {
      expect(d.eat.filter(x => x.kind === 'plato')).toHaveLength(3)
      expect(d.eat.filter(x => x.kind !== 'plato').length).toBeLessThanOrEqual(2)
      expect(d.eat.every(x => x.city === 'tokio')).toBe(true)
    }
    expect(suggested(r)).toEqual(allEat(r))
  })

  it('los elegidos entran antes que los sugeridos y no van marcados', () => {
    const r = run({ likedDishIds: ['p13', 's5'] })
    expect(allEat(r)).toContain('p13')
    expect(allEat(r)).toContain('s5')
    expect(suggested(r)).not.toContain('p13')
    expect(suggested(r)).not.toContain('s5')
  })

  it('sin repetir un plato dentro de la ciudad', () => {
    const all = allEat(run({ likedDishIds: ['p13', 'k-plato'] }))
    expect(new Set(all).size).toBe(all.length)
  })

  it('una ciudad con pocos platos se queda con los que hay', () => {
    const r = run()
    const kioto = r.days.filter(d => d.city === 'kioto')
    expect(kioto.flatMap(d => d.eat.map(x => x.id)).sort()).toEqual(['k-dulce', 'k-plato'])
  })

  it('un rechazado no se sugiere y otro ocupa su sitio sin mover los demás', () => {
    const before = run()
    const out = suggested(before).filter(id => id.startsWith('p'))[1]
    const after = run({ rejectedDishIds: [out] })
    expect(allEat(after)).not.toContain(out)
    const a = eatIds(before)
    const b = eatIds(after)
    const changed = a.map((day, i) => day.filter(id => b[i].indexOf(id) < 0)).reduce<string[]>((all, x) => all.concat(x), [])
    expect(changed).toEqual([out])
    expect(allEat(after)).toHaveLength(allEat(before).length)
  })

  it('rechazar también al que entró por otro no deshace el primer cambio', () => {
    const first = suggested(run())[0]
    const one = run({ rejectedDishIds: [first] })
    const next = allEat(one).filter(id => allEat(run()).indexOf(id) < 0)[0]
    const two = run({ rejectedDishIds: [first, next] })
    expect(allEat(two)).not.toContain(first)
    expect(allEat(two)).not.toContain(next)
    expect(allEat(two)).toHaveLength(allEat(one).length)
  })

  it('quedarse un sugerido le quita la marca sin moverlo de día', () => {
    const before = run()
    const day = before.days.filter(d => d.city === 'tokio').length - 1
    const id = before.days[day].eatSuggested![0]
    const after = run({ likedDishIds: [id], keptDishIds: [id] })
    expect(eatIds(after)).toEqual(eatIds(before))
    expect(suggested(after)).not.toContain(id)
  })

  it('un quedado que ya no saldría como sugerido entra como elegido', () => {
    const r = run({ likedDishIds: ['p13'], keptDishIds: ['p13'], days: 2 })
    expect(allEat(r)).toContain('p13')
    expect(suggested(r)).not.toContain('p13')
  })

  it('sin catálogo completo no sugiere nada y no añade la marca', () => {
    const r = buildDraft({ liked: places, days: 6, pace: 'equilibrado', dishes: [plates[0]] })
    expect(allEat(r)).toEqual(['p00'])
    expect(r.days.some(d => 'eatSuggested' in d)).toBe(false)
  })

  it('una receta antigua se abre igual: sin campos nuevos, con lo elegido en el mazo', () => {
    const old = recipe({ likedDishIds: ['p05', 's1'] })
    expect('rejectedDishIds' in old).toBe(false)
    const applied = applyRecipe(JSON.parse(JSON.stringify(old)) as Recipe, catalog)
    expect(applied.skipped).toEqual([])
    expect(allEat(applied.draft)).toContain('p05')
    expect(allEat(applied.draft)).toContain('s1')
    expect(suggested(applied.draft)).not.toContain('p05')
    const bare = applyRecipe(old, { places, dishes: [plates[5], treats[1]] }).draft
    expect(applied.draft.days.map(d => d.stops.map(s => s.place.id))).toEqual(bare.days.map(d => d.stops.map(s => s.place.id)))
  })
})
