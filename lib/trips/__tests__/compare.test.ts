import { describe, it, expect } from 'vitest'
import {
  matchDays, placeKey, matchPlaces, dayMetrics, deltas, buildDayPlan, fullSelection,
  dayHasDifferences, matchWishlist, proposalToPlace, placesMissingCoords, withGeocoded, buildRestorePlan,
} from '../compare'
import { type Place, type DayWithPlaces } from '../places'
import { type PlaceExport } from '../export'
import { buildApproxDurations, estimateArrivals, computeDaySummary } from '../schedule'

// Asakusa (coords reales, redondeadas)
const SENSOJI   = { lat: 35.7148, lng: 139.7967 }
const NAKAMISE  = { lat: 35.7118, lng: 139.7963 }
const SKYTREE   = { lat: 35.7101, lng: 139.8107 }
const SUMIDA    = { lat: 35.7126, lng: 139.8019 }
const HOPPY     = { lat: 35.7143, lng: 139.7941 }

function place(id: string, title: string, c: { lat: number; lng: number }, order: number, extra: Partial<Place> = {}): Place {
  return {
    id, trip_id: 't', trip_day_id: 'd3', title, category: 'attraction', notes: null, address: null,
    lat: c.lat, lng: c.lng, google_place_id: null, photo_url: null, start_time: null, end_time: null,
    duration_min: null, duration_source: null, cost: null, is_shared: false, split_count: 1,
    segment_note: null, sort_order: order, starred: false, next_mode: null, paid_by: null, ...extra,
  }
}

function prop(title: string, c: { lat: number; lng: number }, extra: Partial<PlaceExport> = {}): PlaceExport {
  return {
    title, category: 'attraction', notes: null, address: null, lat: c.lat, lng: c.lng, google_place_id: null,
    photo_url: null, start_time: null, end_time: null, duration_min: null, duration_source: null, cost: null,
    is_shared: false, split_count: 1, segment_note: null, sort_order: 0, starred: false, next_mode: null, ...extra,
  }
}

const current = [
  place('s', 'Senso-ji', SENSOJI, 1),
  place('n', 'Nakamise-dori', NAKAMISE, 2),
  place('k', 'Tokyo Skytree', SKYTREE, 3),
  place('u', 'Sumida Park', SUMIDA, 4),
  place('h', 'Hoppy Street', HOPPY, 5),
]
// El JSON reordena y quita Sumida Park.
const proposed = [
  prop('Senso-ji', SENSOJI), prop('Hoppy Street', HOPPY), prop('Nakamise-dori', NAKAMISE), prop('Tokyo Skytree', SKYTREE),
]

describe('matchDays', () => {
  const day = (id: string, n: number, date: string | null): DayWithPlaces => ({
    id, trip_id: 't', day_number: n, date, title: null, day_end_min: null, day_start_min: null, places: [],
  })
  const pday = (n: number, date: string | null) => ({ day_number: n, date, title: null, places: [prop(`P${n}`, SENSOJI)] })

  it('empareja por fecha aunque el número no coincida', () => {
    const r = matchDays([day('a', 1, '2026-04-01'), day('b', 2, '2026-04-02')], [pday(1, '2026-04-02')])
    expect(r[0].proposed).toBeNull()
    expect(r[1].proposed?.[0].title).toBe('P1')
  })

  it('cae al número cuando el JSON no trae fechas', () => {
    const r = matchDays([day('a', 1, '2026-04-01'), day('b', 2, '2026-04-02')], [pday(1, null), pday(2, null)])
    expect(r.map(x => x.proposed?.[0].title)).toEqual(['P1', 'P2'])
  })

  it('no mezcla dos días con fechas distintas aunque compartan número', () => {
    const r = matchDays([day('a', 1, '2026-04-01')], [pday(1, '2026-05-09')])
    expect(r[0].proposed).toBeNull()
  })

  it('un día del JSON se usa una sola vez', () => {
    const r = matchDays([day('a', 1, null), day('b', 1, null)], [pday(1, null)])
    expect(r.filter(x => x.proposed).length).toBe(1)
  })
})

describe('placeKey', () => {
  it('usa el place_id de Google si existe', () => {
    expect(placeKey({ title: 'A', lat: 1, lng: 2, google_place_id: 'abc' })).toBe('g:abc')
  })
  it('ignora acentos, mayúsculas y puntuación; redondea coords a 3 decimales', () => {
    const a = placeKey({ title: 'Café  Señor!', lat: 35.71431, lng: 139.79671, google_place_id: null })
    const b = placeKey({ title: 'cafe senor', lat: 35.71449, lng: 139.79689, google_place_id: null })
    expect(a).toBe(b)
  })
  it('lugares lejanos con el mismo nombre no coinciden', () => {
    const a = placeKey({ title: 'Starbucks', lat: 35.71, lng: 139.79, google_place_id: null })
    const b = placeKey({ title: 'Starbucks', lat: 34.69, lng: 135.5, google_place_id: null })
    expect(a).not.toBe(b)
  })
})

describe('matchPlaces', () => {
  it('marca solo la parada que salta, la que sobra y la que no está', () => {
    const m = matchPlaces(current, proposed)
    // Tu versión: Hoppy es la que cambia de sitio; Sumida solo está aquí.
    expect(m.current.map(c => c.status)).toEqual(['same', 'same', 'same', 'only-current', 'moved'])
    expect(m.current[4].toIndex).toBe(1)
    // JSON: "Era la 5ª" para Hoppy.
    expect(m.proposed.map(p => p.status)).toEqual(['same', 'moved', 'same', 'same'])
    expect(m.proposed[1]).toMatchObject({ currentId: 'h', fromIndex: 4, toIndex: 1 })
  })

  it('detecta paradas solo del JSON', () => {
    const m = matchPlaces(current.slice(0, 2), [...proposed.slice(0, 1), prop('Nueva', SUMIDA)])
    expect(m.proposed[1]).toMatchObject({ status: 'only-proposed', toIndex: 1 })
    expect(m.current[1].status).toBe('only-current')
  })

  it('empareja por título aunque solo una versión traiga place_id', () => {
    const cur = [place('a', 'Senso-ji', SENSOJI, 1, { google_place_id: 'g1' })]
    const m = matchPlaces(cur, [prop('Senso-ji', SENSOJI)])
    expect(m.proposed[0].status).toBe('same')
  })

  it('empareja por título si faltan coordenadas', () => {
    const cur = [place('a', 'Senso-ji', SENSOJI, 1)]
    const m = matchPlaces(cur, [prop('Sensō-ji', SENSOJI, { lat: null, lng: null })])
    expect(m.proposed[0].status).toBe('same')
  })

  it('un duplicado se empareja una sola vez', () => {
    const cur = [place('a', 'Café', SENSOJI, 1), place('b', 'Café', SENSOJI, 2)]
    const m = matchPlaces(cur, [prop('Café', SENSOJI)])
    expect(m.proposed[0].currentId).toBe('a')
    expect(m.current[1].status).toBe('only-current')
  })

  it('dayHasDifferences: idénticos no, reordenados sí', () => {
    expect(dayHasDifferences(current, current.map(c => prop(c.title, { lat: c.lat!, lng: c.lng! })))).toBe(false)
    expect(dayHasDifferences(current, proposed)).toBe(true)
    expect(dayHasDifferences(current, null)).toBe(false)
  })
})

describe('dayMetrics', () => {
  it('sus cifras salen del motor de tiempos, sin inventar nada', () => {
    const m = dayMetrics(current)
    const modes = {}
    const dur = buildApproxDurations(current, modes)
    const est = estimateArrivals(current, dur, {})
    const sum = computeDaySummary(current, dur, est.arrivals)
    expect(m.stops).toBe(5)
    expect(m.trekMin).toBe(sum.totalTrekMin)
    expect(m.endMin).toBe(sum.endMin)
    expect(m.walkMin + m.transitMin).toBe(m.trekMin)
    expect(m.transitMin).toBe(0)
    expect(m.segments).toHaveLength(4)
    expect(m.km).toBeGreaterThan(0)
  })

  it('reparte a pie / transporte según el modo del tramo', () => {
    const withTrain = current.map(p => (p.id === 'n' ? { ...p, next_mode: 'TRANSIT_RAIL' } : p))
    const m = dayMetrics(withTrain)
    expect(m.transitMin).toBeGreaterThan(0)
    expect(m.walkMin + m.transitMin).toBe(m.trekMin)
  })

  it('un modo desconocido cae a pie', () => {
    const odd = current.map(p => ({ ...p, next_mode: 'TELEPORT' }))
    expect(dayMetrics(odd).transitMin).toBe(0)
  })

  it('cuenta como aviso lo que desborda el fin del día', () => {
    const m = dayMetrics(current, { dayStartMin: 20 * 60, dayEndMin: 21 * 60 })
    expect(m.warnings).toBeGreaterThan(0)
    expect(dayMetrics(current, { dayStartMin: 9 * 60, dayEndMin: 23 * 60 }).warnings).toBe(0)
  })

  it('cuenta como aviso una hora fija a la que no se llega', () => {
    const tight = current.map(p => (p.id === 'k' ? { ...p, start_time: '09:05' } : p))
    expect(dayMetrics(tight, { dayStartMin: 9 * 60 }).warnings).toBeGreaterThan(0)
  })

  it('día vacío', () => {
    const m = dayMetrics([])
    expect(m).toMatchObject({ stops: 0, trekMin: 0, km: 0, endMin: null, warnings: 0 })
  })
})

describe('deltas', () => {
  it('quitar la parada que más rodea mejora trayecto, km y fin; paradas es neutro', () => {
    const a = dayMetrics(current)
    const b = dayMetrics(proposed.map((p, i) => proposalToPlace(p, i, 'd3', 't')))
    const d = deltas(a, b)
    expect(d.stops).toMatchObject({ value: 4, delta: -1, better: null })
    expect(d.km.delta).toBeLessThan(0)
    expect(d.km.better).toBe(true)
    expect(d.trekMin.better).toBe(true)
    expect(d.endMin.better).toBe(true)
  })

  it('sin cambio → neutro; peor → false', () => {
    const a = dayMetrics(current)
    expect(deltas(a, a).km).toMatchObject({ delta: 0, better: null })
    const worse = { ...a, warnings: a.warnings + 2 }
    expect(deltas(a, worse).warnings).toMatchObject({ delta: 2, better: false })
  })

  it('fin desconocido → sin delta', () => {
    const a = dayMetrics(current)
    expect(deltas(a, dayMetrics([])).endMin).toMatchObject({ delta: null, better: null })
  })
})

describe('buildDayPlan', () => {
  const ids = (final: Array<{ currentId?: string; proposedIndex?: number }>) =>
    final.map(f => f.currentId ?? `new${f.proposedIndex}`)

  it('día entero: orden del JSON, lo que sobra a deseos, nada se borra', () => {
    const plan = buildDayPlan(current, proposed, fullSelection(current, proposed))
    expect(ids(plan.final)).toEqual(['s', 'h', 'n', 'k'])
    expect(plan.toWishlist).toEqual(['u'])
    expect(plan.add).toEqual([])
    // sort_order estrictamente creciente en el resultado
    const order = new Map<string, number>()
    plan.keep.forEach(k => order.set(k.id, k.sortOrder))
    const seq = plan.final.map(f => order.get(f.currentId!) ?? current.find(c => c.id === f.currentId)!.sort_order)
    for (let i = 1; i < seq.length; i++) expect(seq[i]).toBeGreaterThan(seq[i - 1])
    // todo lo de tu versión sigue accounted: keep + toWishlist cubre lo que no se queda quieto
    const touched = new Set([...plan.keep.map(k => k.id), ...plan.toWishlist])
    expect(touched.has('u')).toBe(true)
  })

  it('día entero con una parada nueva la crea en su sitio', () => {
    const withNew = [proposed[0], prop('Kaminarimon', SENSOJI), ...proposed.slice(1)]
    const plan = buildDayPlan(current, withNew, fullSelection(current, withNew))
    expect(plan.add).toHaveLength(1)
    expect(plan.add[0].proposed.title).toBe('Kaminarimon')
    expect(plan.final[1]).toEqual({ currentId: undefined, proposedIndex: 1 })
  })

  it('parcial: traer Hoppy y Nakamise y quitar Sumida respeta lo demás', () => {
    const plan = buildDayPlan(current, proposed, { take: [1, 2], remove: ['u'] })
    expect(ids(plan.final)).toEqual(['s', 'h', 'n', 'k'])
    expect(plan.toWishlist).toEqual(['u'])
    // Senso-ji y Skytree no se tocan: conservan su sort_order
    const touchedIds = plan.keep.map(k => k.id)
    expect(touchedIds).not.toContain('s')
    expect(touchedIds).not.toContain('k')
  })

  it('parcial sin quitar nada: lo no seleccionado se queda en su sitio', () => {
    const plan = buildDayPlan(current, proposed, { take: [1], remove: [] })
    expect(plan.toWishlist).toEqual([])
    expect(ids(plan.final)).toEqual(['s', 'h', 'n', 'k', 'u'])
  })

  it('nunca pierde una parada: todo id actual está en final o en toWishlist', () => {
    for (const sel of [
      fullSelection(current, proposed),
      { take: [], remove: ['n', 'u'] },
      { take: [0, 1, 2, 3], remove: [] },
      { take: [3], remove: ['s'] },
    ]) {
      const plan = buildDayPlan(current, proposed, sel)
      const kept = new Set(plan.final.flatMap(f => (f.currentId ? [f.currentId] : [])))
      for (const c of current) expect(kept.has(c.id) || plan.toWishlist.includes(c.id)).toBe(true)
      expect(kept.size + plan.toWishlist.length).toBe(current.length)
    }
  })

  it('quitar una parada que se trae de vuelta no la manda a deseos', () => {
    const plan = buildDayPlan(current, proposed, { take: [1], remove: ['h'] })
    expect(plan.toWishlist).toEqual([])
  })

  it('sort_order fraccional y creciente entre vecinos fijos', () => {
    const cur = [place('a', 'A', SENSOJI, 1), place('b', 'B', NAKAMISE, 2)]
    const p = [prop('A', SENSOJI), prop('Nueva', SKYTREE), prop('B', NAKAMISE)]
    const plan = buildDayPlan(cur, p, { take: [1], remove: [] })
    expect(plan.add[0].sortOrder).toBeGreaterThan(1)
    expect(plan.add[0].sortOrder).toBeLessThan(2)
  })

  it('día vacío: la propuesta entera se crea con 1..n', () => {
    const plan = buildDayPlan([], proposed, { take: [0, 1, 2, 3], remove: [] })
    expect(plan.add.map(a => a.sortOrder)).toEqual([1, 2, 3, 4])
  })

  it('índices fuera de rango y ids ajenos se ignoran', () => {
    const plan = buildDayPlan(current, proposed, { take: [99, -1], remove: ['zzz'] })
    expect(plan).toMatchObject({ keep: [], add: [], toWishlist: [] })
  })
})

describe('matchWishlist', () => {
  it('mueve el deseo existente en vez de duplicarlo, una sola vez', () => {
    const plan = buildDayPlan([], [prop('Skytree', SKYTREE), prop('Skytree', SKYTREE)], { take: [0, 1], remove: [] })
    const wl = [{ id: 'w1', title: 'skytree', lat: SKYTREE.lat, lng: SKYTREE.lng, google_place_id: null }]
    const m = matchWishlist(plan.add, wl)
    expect(m.get(0)).toBe('w1')
    expect(m.has(1)).toBe(false)
  })
})

describe('paradas sin ubicación', () => {
  const data = {
    days: [
      { day_number: 1, date: null, title: null, places: [prop('Sin sitio', SENSOJI, { lat: null, lng: null }), prop('Con sitio', SKYTREE)] },
      { day_number: 2, date: null, title: null, places: [prop('Otra', SUMIDA, { lat: null, lng: null })] },
    ],
  }

  it('lista las que no tienen coordenadas con su posición', () => {
    expect(placesMissingCoords(data)).toEqual([
      { d: 0, p: 0, title: 'Sin sitio' },
      { d: 1, p: 0, title: 'Otra' },
    ])
  })

  it('aplica lo localizado sin tocar el original ni lo que ya tenía', () => {
    const out = withGeocoded(data, [{ d: 0, p: 0, lat: 1, lng: 2, placeId: 'g9', address: 'Calle 1' }])
    expect(out.days[0].places[0]).toMatchObject({ lat: 1, lng: 2, google_place_id: 'g9', address: 'Calle 1' })
    expect(out.days[0].places[1]).toBe(data.days[0].places[1])
    expect(data.days[0].places[0].lat).toBeNull()
    expect(placesMissingCoords(out)).toHaveLength(1)
  })
})

describe('buildRestorePlan', () => {
  const snap = [
    { id: 'a', sort_order: 1 }, { id: 'b', sort_order: 2 }, { id: 'c', sort_order: 3 },
  ]

  it('devuelve al día lo que existe, reinserta lo borrado y manda a deseos lo que sobra', () => {
    const plan = buildRestorePlan(snap, [{ id: 'a' }, { id: 'x' }], new Set(['a', 'b']))
    expect(plan.relink).toEqual([{ id: 'a', sortOrder: 1 }, { id: 'b', sortOrder: 2 }])
    expect(plan.reinsert.map(r => r.id)).toEqual(['c'])
    expect(plan.toWishlist).toEqual(['x'])
  })

  it('restaurar la misma versión no mueve nada a deseos', () => {
    const plan = buildRestorePlan(snap, snap, new Set(['a', 'b', 'c']))
    expect(plan.toWishlist).toEqual([])
    expect(plan.reinsert).toEqual([])
  })

  it('nunca pierde una parada actual: o está en la foto o va a deseos', () => {
    const current = [{ id: 'a' }, { id: 'x' }, { id: 'y' }]
    const plan = buildRestorePlan(snap, current, new Set(['a']))
    for (const c of current) expect(snap.some(r => r.id === c.id) || plan.toWishlist.includes(c.id)).toBe(true)
  })
})
