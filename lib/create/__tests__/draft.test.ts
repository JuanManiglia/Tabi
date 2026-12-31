import { describe, expect, it } from 'vitest'
import { buildDraft, maxBasesFor, MAX_PASSING, NEAR_KM, PASSING_KM } from '../draft'
import type { CatalogPlace } from '../types'

const COORDS: Record<string, [number, number]> = {
  tokio: [35.68, 139.76], kioto: [35.01, 135.77], osaka: [34.69, 135.5], nara: [34.69, 135.8],
  nikko: [36.75, 139.6], hiroshima: [34.39, 132.46], miyajima: [34.3, 132.32], hakone: [35.23, 139.02],
}

function place(slug: string, city: string, o: Partial<CatalogPlace> = {}): CatalogPlace {
  const [lat, lng] = COORDS[city] ?? [35, 135]
  return {
    id: slug, slug, city, area: null, name: slug, nameJa: null, category: 'attraction', tastes: ['templos'],
    setting: 'exterior', stayMin: 120, why: 'x', lat, lng, googlePlaceId: null,
    photoUrl: null, photoAuthor: null, photoLicense: null, photoSource: null, rank: 2, ...o,
  }
}

const slugs = (d: { stops: { place: CatalogPlace }[] }) => d.stops.map(s => s.place.slug)
const allSlugs = (r: ReturnType<typeof buildDraft>) =>
  [...r.days.flatMap(d => d.stops.map(s => s.place.slug)), ...r.wishlist.map(p => p.slug)].sort()

describe('buildDraft · casos límite', () => {
  it('sin lugares gustados devuelve un borrador vacío', () => {
    expect(buildDraft({ liked: [], days: 5, pace: 'equilibrado' })).toEqual({ cities: [], days: [], wishlist: [] })
  })

  it('sin días devuelve un borrador vacío', () => {
    expect(buildDraft({ liked: [place('a', 'tokio')], days: 0, pace: 'equilibrado' })).toEqual({ cities: [], days: [], wishlist: [] })
  })

  it('1 día con una sola ciudad: un día con sus paradas y nights 0', () => {
    const r = buildDraft({ liked: [place('a', 'tokio'), place('b', 'tokio')], days: 1, pace: 'equilibrado' })
    expect(r.days).toHaveLength(1)
    expect(r.days[0].number).toBe(1)
    expect(r.cities).toEqual([{ city: 'tokio', nights: 0 }])
    expect(allSlugs(r)).toEqual(['a', 'b'])
  })
})

describe('buildDraft · capacidad por ritmo', () => {
  // 8 lugares de 60 min: el límite lo ponen las paradas, no los minutos
  const eight = Array.from({ length: 8 }, (_, i) => place(`p${i}`, 'tokio', { stayMin: 60 }))

  it('relajado: máximo 3 paradas por día', () => {
    const r = buildDraft({ liked: eight, days: 3, pace: 'relajado' })
    expect(Math.max(...r.days.map(d => d.stops.length))).toBe(3)
    expect(r.wishlist).toHaveLength(0) // 3 días x 3 = 9 >= 8: caben todas
    expect(r.days.flatMap(d => d.stops)).toHaveLength(8)
  })

  it('equilibrado: máximo 4 paradas; intenso: hasta 6', () => {
    const eq = buildDraft({ liked: eight, days: 1, pace: 'equilibrado' })
    expect(eq.days[0].stops).toHaveLength(4)
    expect(eq.wishlist).toHaveLength(4)
    const it = buildDraft({ liked: eight, days: 1, pace: 'intenso' })
    expect(it.days[0].stops).toHaveLength(6)
    expect(it.wishlist).toHaveLength(2)
  })

  it('respeta los minutos del día: relajado 300', () => {
    // 3 de 120 min = 360 > 300: solo caben 2 por día
    const three = ['a', 'b', 'c'].map(s => place(s, 'tokio', { stayMin: 120 }))
    const r = buildDraft({ liked: three, days: 1, pace: 'relajado' })
    expect(r.days[0].stops).toHaveLength(2)
    expect(r.wishlist).toHaveLength(1)
  })

  it('equilibrado admite 390 min y intenso 480', () => {
    const four = ['a', 'b', 'c', 'd'].map(s => place(s, 'tokio', { stayMin: 130 })) // 390 con tres, 520 con cuatro
    expect(buildDraft({ liked: four, days: 1, pace: 'equilibrado' }).days[0].stops).toHaveLength(3)
    const five = ['a', 'b', 'c', 'd', 'e'].map(s => place(s, 'tokio', { stayMin: 96 })) // 480 exactos
    expect(buildDraft({ liked: five, days: 1, pace: 'intenso' }).days[0].stops).toHaveLength(5)
  })

  it('una parada más larga que el día entra igualmente sola', () => {
    const r = buildDraft({ liked: [place('largo', 'tokio', { stayMin: 600 })], days: 1, pace: 'relajado' })
    expect(slugs(r.days[0])).toEqual(['largo'])
    expect(r.wishlist).toEqual([])
  })
})

describe('buildDraft · ciudades y reparto de días', () => {
  it('ciudades en el orden de CITIES, no el de entrada', () => {
    const r = buildDraft({ liked: [place('o', 'osaka'), place('k', 'kioto'), place('t', 'tokio')], days: 8, pace: 'equilibrado' })
    // 8 días admiten 3 bases (floor(9/3)); cada ciudad tiene 1 candidato, así que su mínimo es 1
    expect(r.cities.map(c => c.city)).toEqual(['tokio', 'kioto', 'osaka'])
    expect(Array.from(new Set(r.days.map(d => d.city)))).toEqual(['tokio', 'kioto', 'osaka'])
  })

  it('reparte los días en proporción al tiempo gustado, con mínimo 1', () => {
    const tokio = Array.from({ length: 6 }, (_, i) => place(`t${i}`, 'tokio', { stayMin: 120 }))
    const kioto = [place('k0', 'kioto', { stayMin: 120 })]
    const r = buildDraft({ liked: [...tokio, ...kioto], days: 5, pace: 'relajado' })
    const count = (c: string) => r.days.filter(d => d.city === c).length
    // 5 días admiten 2 bases; pesos 720/120 -> 3 extra: cuotas 2,57 y 0,43 -> tokio 1+2+1 = 4, kioto 1
    expect(count('tokio')).toBe(4)
    expect(count('kioto')).toBe(1)
  })

  it('la suma de días es exactamente days', () => {
    for (const days of [2, 3, 5, 8, 13]) {
      const liked = [place('t', 'tokio'), place('k', 'kioto'), place('o', 'osaka')]
      expect(buildDraft({ liked, days, pace: 'intenso' }).days).toHaveLength(days)
    }
  })

  it('numera los días de 1 a N', () => {
    const r = buildDraft({ liked: [place('t', 'tokio'), place('k', 'kioto')], days: 4, pace: 'equilibrado' })
    expect(r.days.map(d => d.number)).toEqual([1, 2, 3, 4])
  })

  it('nights: días de la ciudad, y la última lleva uno menos', () => {
    const r = buildDraft({ liked: [place('t', 'tokio'), place('k', 'kioto')], days: 5, pace: 'equilibrado' })
    const tokioDays = r.days.filter(d => d.city === 'tokio').length
    expect(r.cities[0]).toEqual({ city: 'tokio', nights: tokioDays })
    expect(r.cities[1]).toEqual({ city: 'kioto', nights: r.days.filter(d => d.city === 'kioto').length - 1 })
    expect(r.cities.reduce((s, c) => s + c.nights, 0)).toBe(4) // días - 1
  })

  it('nights de la última ciudad nunca baja de 0', () => {
    // Tokio con 3 candidatos y Kioto con 1, 5 días: Kioto no puede llenar más de 1 día, Tokio se queda 4
    const liked = [place('t1', 'tokio'), place('t2', 'tokio'), place('t3', 'tokio'), place('k', 'kioto')]
    const r = buildDraft({ liked, days: 5, pace: 'equilibrado' })
    expect(r.cities).toEqual([{ city: 'tokio', nights: 4 }, { city: 'kioto', nights: 0 }])
  })
})

describe('maxBasesFor', () => {
  it('una base por cada 3 días, sin contar el día de vuelta, y siempre al menos 1', () => {
    const table: [number, number][] = [[1, 1], [4, 1], [5, 2], [7, 2], [8, 3], [14, 5], [21, 7]]
    for (const [days, bases] of table) expect(maxBasesFor(days)).toBe(bases)
  })
})

describe('buildDraft · más ciudades que días', () => {
  it('se cae la de menor puntuación total y sus lugares van a wishlist', () => {
    const liked = [
      place('t1', 'tokio', { rank: 1 }), place('t2', 'tokio', { rank: 1 }), // 12
      place('k1', 'kioto', { rank: 2 }), place('k2', 'kioto', { rank: 2 }), // 6
      place('o1', 'osaka', { rank: 3 }), // 1
    ]
    // 5 días admiten 2 bases: keepScore Tokio 12+18=30, Kioto 6+18=24, Osaka 1+12=13 -> cae Osaka
    const r = buildDraft({ liked, days: 5, pace: 'equilibrado' })
    expect(r.cities.map(c => c.city)).toEqual(['tokio', 'kioto'])
    expect(r.wishlist.map(p => p.slug)).toEqual(['o1'])
    expect(r.days).toHaveLength(5)
  })

  it('con 1 día se queda solo la mejor ciudad', () => {
    const liked = [place('t1', 'tokio', { rank: 3 }), place('k1', 'kioto', { rank: 1 })]
    const r = buildDraft({ liked, days: 1, pace: 'equilibrado' })
    expect(r.days.map(d => d.city)).toEqual(['kioto'])
    expect(r.cities).toEqual([{ city: 'kioto', nights: 0 }])
    expect(r.wishlist.map(p => p.slug)).toEqual(['t1'])
  })

  it('en empate de puntuación se cae la más lejana en la ruta', () => {
    // 2 días admiten 1 base; Tokio y Kioto empatan (3+18 = 21 cada una): cae Kioto, la más lejana
    const liked = [place('t1', 'tokio'), place('k1', 'kioto')]
    const r = buildDraft({ liked, days: 2, pace: 'equilibrado' })
    expect(r.cities.map(c => c.city)).toEqual(['tokio'])
    expect(r.wishlist.map(p => p.slug)).toEqual(['k1'])
  })

  it('no pierde ningún lugar: o está en un día o en la wishlist', () => {
    const liked = [place('t', 'tokio'), place('k', 'kioto'), place('o', 'osaka'), place('h', 'hiroshima')]
    expect(allSlugs(buildDraft({ liked, days: 2, pace: 'relajado' }))).toEqual(['h', 'k', 'o', 't'])
  })
})

describe('buildDraft · excursiones', () => {
  it('Nara con Kioto en el viaje: no suma noches y ocupa un día de Kioto', () => {
    const liked = [place('k1', 'kioto'), place('k2', 'kioto'), place('n1', 'nara')]
    const r = buildDraft({ liked, days: 3, pace: 'equilibrado' })
    expect(r.cities.map(c => c.city)).toEqual(['kioto'])
    expect(r.cities[0].nights).toBe(2)
    const nara = r.days.filter(d => d.city === 'nara')
    expect(nara).toHaveLength(1)
    expect(nara[0].title).toBe('Excursión a Nara')
    expect(slugs(nara[0])).toEqual(['n1'])
    expect(r.days).toHaveLength(3)
  })

  it('Nara sin su base (ni Kioto ni Osaka): es una ciudad normal con noches', () => {
    // 5 días admiten 2 bases; Nara no cuelga de nadie y su mínimo es 1
    const r = buildDraft({ liked: [place('t', 'tokio'), place('n1', 'nara')], days: 5, pace: 'equilibrado' })
    expect(r.cities.map(c => c.city)).toEqual(['tokio', 'nara'])
    expect(r.days.find(d => d.city === 'nara')!.title).toBe('Nara')
  })

  it('Nara con solo Osaka en el viaje cuelga de Osaka', () => {
    const r = buildDraft({ liked: [place('o1', 'osaka'), place('o2', 'osaka'), place('n1', 'nara')], days: 3, pace: 'equilibrado' })
    expect(r.cities.map(c => c.city)).toEqual(['osaka'])
    expect(r.days.some(d => d.title === 'Excursión a Nara')).toBe(true)
  })

  it('Nara con Kioto y Osaka cuelga de Kioto (la primera base)', () => {
    const liked = [place('k1', 'kioto'), place('o1', 'osaka'), place('n1', 'nara')]
    const r = buildDraft({ liked, days: 5, pace: 'equilibrado' }) // 2 bases (Kioto y Osaka) caben en 5 días
    const order = r.days.map(d => d.city)
    expect(order.indexOf('nara')).toBeLessThan(order.indexOf('osaka'))
    expect(r.cities.map(c => c.city)).toEqual(['kioto', 'osaka'])
  })

  it('Nikko, Kamakura y Miyajima solo son excursión de su base', () => {
    const r = buildDraft({
      liked: [place('t1', 'tokio'), place('t2', 'tokio'), place('ni', 'nikko'), place('h1', 'hiroshima'), place('h2', 'hiroshima'), place('mi', 'miyajima')],
      days: 6, pace: 'equilibrado',
    })
    expect(r.cities.map(c => c.city)).toEqual(['tokio', 'hiroshima'])
    expect(r.days.filter(d => d.title.startsWith('Excursión')).map(d => d.city).sort()).toEqual(['miyajima', 'nikko'])
  })

  it('si la base solo tiene 1 día, la excursión no cabe y va a wishlist', () => {
    const r = buildDraft({ liked: [place('k1', 'kioto'), place('n1', 'nara')], days: 1, pace: 'equilibrado' })
    expect(r.days.map(d => d.city)).toEqual(['kioto'])
    expect(r.wishlist.map(p => p.slug)).toEqual(['n1'])
  })

  it('si cae la base, sus excursiones caen con ella', () => {
    const liked = [place('t1', 'tokio', { rank: 1 }), place('k1', 'kioto', { rank: 3 }), place('n1', 'nara', { rank: 3 })]
    const r = buildDraft({ liked, days: 1, pace: 'equilibrado' })
    expect(r.days.map(d => d.city)).toEqual(['tokio'])
    expect(r.wishlist.map(p => p.slug).sort()).toEqual(['k1', 'n1'])
  })
})

describe('buildDraft · días mínimos por ciudad', () => {
  const many = (city: string, n: number, o: Partial<CatalogPlace> = {}) =>
    Array.from({ length: n }, (_, i) => place(`${city}${i}`, city, o))
  const daysOf = (r: ReturnType<typeof buildDraft>, city: string) => r.days.filter(d => d.city === city).length

  it('Osaka recibe 2 días aunque se haya elegido poco allí, si hay con qué llenarlos', () => {
    const liked = [...many('tokio', 8), ...many('kioto', 8), place('o1', 'osaka', { stayMin: 60 })]
    const extras = [place('o2', 'osaka'), place('o3', 'osaka')]
    const r = buildDraft({ liked, extras, days: 12, pace: 'equilibrado' })
    expect(daysOf(r, 'osaka')).toBe(2)
    expect(daysOf(r, 'tokio')).toBeGreaterThanOrEqual(3)
    expect(daysOf(r, 'kioto')).toBeGreaterThanOrEqual(3)
    expect(r.days).toHaveLength(12)
  })

  it('una ciudad con un solo candidato no recibe días que no puede llenar', () => {
    const liked = [...many('tokio', 8), place('o1', 'osaka')]
    const r = buildDraft({ liked, days: 6, pace: 'equilibrado' })
    expect(daysOf(r, 'osaka')).toBe(1)
  })

  it('con pocos días no se da un día suelto a cada ciudad: se caen las de menos puntuación', () => {
    // 6 días admiten 2 bases; keepScore Tokio 24+18=42, Kioto 42, Osaka 6+12=18, Hakone y Hiroshima 1+6=7
    const liked = [
      ...many('tokio', 4, { rank: 1 }), ...many('kioto', 4, { rank: 1 }), ...many('osaka', 2),
      place('h1', 'hakone', { rank: 3 }), place('hi1', 'hiroshima', { rank: 3 }),
    ]
    const r = buildDraft({ liked, days: 6, pace: 'equilibrado' })
    expect(r.cities.map(c => c.city)).toEqual(['tokio', 'kioto'])
    expect(daysOf(r, 'tokio')).toBe(3) // mínimos 3+3 = 6: caben justos
    expect(daysOf(r, 'kioto')).toBe(3)
    expect(r.wishlist.map(p => p.slug).sort()).toEqual(['h1', 'hi1', 'osaka0', 'osaka1'])
  })

  it('si no caben los mínimos se prueba apretado (mínimo - 1)', () => {
    const liked = [...many('tokio', 4), ...many('kioto', 4)]
    const r = buildDraft({ liked, days: 5, pace: 'equilibrado' }) // 3+3 > 5, pero 2+2 <= 5
    expect(r.cities.map(c => c.city)).toEqual(['tokio', 'kioto'])
    expect(daysOf(r, 'tokio')).toBeGreaterThanOrEqual(2)
    expect(daysOf(r, 'kioto')).toBeGreaterThanOrEqual(2)
    expect(r.days).toHaveLength(5)
    expect(r.wishlist).toEqual([])
  })

  it('una excursión ocupa un solo día si lo elegido allí cabe en una jornada', () => {
    const liked = [...many('kioto', 3, { stayMin: 60 }), ...many('nara', 3, { stayMin: 120 })]
    const r = buildDraft({ liked, days: 5, pace: 'equilibrado' })
    expect(daysOf(r, 'nara')).toBe(1)
    expect(daysOf(r, 'kioto')).toBe(4)
  })
})

describe('buildDraft · agrupar por cercanía', () => {
  // Dos grupos lejanos en la misma ciudad: el día no debe mezclarlos
  const near = (slug: string, lat: number, lng: number, rank: 1 | 2 | 3 = 2) => place(slug, 'tokio', { lat, lng, rank, stayMin: 60 })

  it('la semilla es el de mejor rank y le acompañan los más cercanos', () => {
    const liked = [
      near('este-1', 35.7, 139.9, 1), near('este-2', 35.71, 139.91), near('este-3', 35.72, 139.92),
      near('oeste-1', 35.6, 139.4), near('oeste-2', 35.61, 139.41, 1), near('oeste-3', 35.62, 139.42),
    ]
    // Dos días de 3 paradas: cada día es un grupo geográfico
    const r = buildDraft({ liked, days: 2, pace: 'relajado' })
    const sets = r.days.map(d => slugs(d).slice().sort())
    expect(sets).toContainEqual(['este-1', 'este-2', 'este-3'])
    expect(sets).toContainEqual(['oeste-1', 'oeste-2', 'oeste-3'])
  })

  it('el día empieza por la parada más alejada del centroide y sigue por vecino más cercano', () => {
    const liked = [
      near('semilla', 35.0, 139.0, 1), near('lejos', 35.0, 139.3), near('cerca', 35.0, 139.05), near('medio', 35.0, 139.15),
    ]
    const r = buildDraft({ liked, days: 1, pace: 'equilibrado' })
    expect(slugs(r.days[0])).toEqual(['lejos', 'medio', 'cerca', 'semilla'])
  })

  it('lo que no cabe se queda fuera empezando por el peor rank', () => {
    const liked = [
      near('a', 35.0, 139.0, 3), near('b', 35.0, 139.01, 1), near('c', 35.0, 139.02, 2), near('d', 35.0, 139.03, 2), near('e', 35.0, 139.04, 1),
    ]
    const r = buildDraft({ liked, days: 1, pace: 'equilibrado' }) // caben 4
    expect(r.wishlist.map(p => p.slug)).toEqual(['a'])
    expect(r.days[0].stops).toHaveLength(4)
  })

  it('wishlist ordenada por rank y luego slug', () => {
    const liked = ['z', 'y', 'x', 'w', 'v'].map((s, i) => near(s, 35, 139 + i / 100, s === 'v' ? 1 : 3))
    const r = buildDraft({ liked, days: 1, pace: 'relajado' }) // caben 3: v y dos del rank 3 de slug menor
    expect(slugs(r.days[0]).sort()).toEqual(['v', 'w', 'x'])
    expect(r.wishlist.map(p => p.slug)).toEqual(['y', 'z'])
  })

  it('un día sin paradas posibles queda vacío con el título de la ciudad', () => {
    const r = buildDraft({ liked: [place('solo', 'kioto')], days: 3, pace: 'equilibrado' })
    expect(r.days).toHaveLength(3)
    const empty = r.days.filter(d => d.stops.length === 0)
    expect(empty).toHaveLength(2)
    expect(empty.every(d => d.title === 'Kioto' && d.city === 'kioto')).toBe(true)
  })
})

describe('buildDraft · fechas y títulos', () => {
  it('sin startDate, date es null', () => {
    const r = buildDraft({ liked: [place('a', 'tokio')], days: 2, pace: 'equilibrado' })
    expect(r.days.every(d => d.date === null)).toBe(true)
  })

  it('con startDate, el día N es startDate + (N-1), incluso cruzando mes y año', () => {
    const r = buildDraft({ liked: [place('a', 'tokio')], days: 4, pace: 'equilibrado', startDate: '2026-12-30' })
    expect(r.days.map(d => d.date)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'])
  })

  it('cuenta bien el 29 de febrero', () => {
    const r = buildDraft({ liked: [place('a', 'tokio')], days: 3, pace: 'equilibrado', startDate: '2028-02-28' })
    expect(r.days.map(d => d.date)).toEqual(['2028-02-28', '2028-02-29', '2028-03-01'])
  })

  it('una startDate mal formada da date null', () => {
    const r = buildDraft({ liked: [place('a', 'tokio')], days: 1, pace: 'equilibrado', startDate: '30/12/2026' })
    expect(r.days[0].date).toBeNull()
  })

  it('título: ciudad y barrio si todas las paradas comparten area', () => {
    const r = buildDraft({ liked: [place('a', 'tokio', { area: 'Asakusa' }), place('b', 'tokio', { area: 'Asakusa' })], days: 1, pace: 'equilibrado' })
    expect(r.days[0].title).toBe('Tokio · Asakusa')
  })

  it('título: solo la ciudad si las áreas difieren o falta alguna', () => {
    const mixed = buildDraft({ liked: [place('a', 'tokio', { area: 'Asakusa' }), place('b', 'tokio', { area: 'Shibuya' })], days: 1, pace: 'equilibrado' })
    expect(mixed.days[0].title).toBe('Tokio')
    const missing = buildDraft({ liked: [place('a', 'tokio', { area: 'Asakusa' }), place('b', 'tokio', { area: null })], days: 1, pace: 'equilibrado' })
    expect(missing.days[0].title).toBe('Tokio')
    const nulls = buildDraft({ liked: [place('a', 'tokio'), place('b', 'tokio')], days: 1, pace: 'equilibrado' })
    expect(nulls.days[0].title).toBe('Tokio')
  })
})

describe('buildDraft · pureza', () => {
  it('es determinista, no muta la entrada y no depende del orden de entrada', () => {
    const liked = [
      place('t1', 'tokio', { rank: 1, lat: 35.7, lng: 139.8 }), place('t2', 'tokio', { lat: 35.6, lng: 139.5 }),
      place('k1', 'kioto'), place('k2', 'kioto', { rank: 3 }), place('n1', 'nara'), place('o1', 'osaka'),
    ]
    const before = JSON.stringify(liked)
    const a = buildDraft({ liked, days: 7, pace: 'relajado', startDate: '2027-03-01' })
    const b = buildDraft({ liked: [...liked].reverse(), days: 7, pace: 'relajado', startDate: '2027-03-01' })
    expect(JSON.stringify(liked)).toBe(before)
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
  })
})

// ---- Reparto equilibrado, extras y paradas de paso ----
describe('buildDraft · extras y reparto equilibrado', () => {
  // Puntos en una línea de longitud: 0.01 grados de lng a lat 35 = ~0.91 km
  const at = (slug: string, i: number, o: Partial<CatalogPlace> = {}) =>
    place(slug, 'tokio', { lat: 35, lng: 139 + i * 0.002, stayMin: 60, ...o })
  const normalDay = (d: { stops: { place: CatalogPlace }[] }) => d.stops.filter(s => s.place.passing !== true)
  const flat = (r: ReturnType<typeof buildDraft>) => r.days.flatMap(d => d.stops.map(s => s.place.id))

  it('exporta las constantes', () => {
    expect([NEAR_KM, PASSING_KM, MAX_PASSING]).toEqual([2.5, 0.9, 2])
  })

  it('6 liked en 4 días: un día de 4 y uno de 2; el de 4 se parte en 2+2 -> 2,2,2,0', () => {
    const liked = Array.from({ length: 6 }, (_, i) => at(`l${i}`, i))
    const r = buildDraft({ liked, days: 4, pace: 'equilibrado' })
    expect(r.days.map(d => d.stops.length)).toEqual([2, 2, 2, 0])
    expect(r.wishlist).toEqual([])
  })

  it('sin extras y pool < n: dos liked cercanos van juntos, vacíos solo al final y no se pierde nada', () => {
    const liked = [at('a', 0), at('b', 1)]
    const r = buildDraft({ liked, days: 5, pace: 'equilibrado' })
    expect(r.days.map(d => d.stops.length)).toEqual([2, 0, 0, 0, 0])
    expect(allSlugs(r)).toEqual(['a', 'b'])
  })

  it('17 días con 12 liked de dos ciudades y extras suficientes: ningún día vacío', () => {
    const liked = [
      ...Array.from({ length: 6 }, (_, i) => place(`t${i}`, 'tokio', { lat: 35.68 + i * 0.01, lng: 139.76, stayMin: 90 })),
      ...Array.from({ length: 6 }, (_, i) => place(`k${i}`, 'kioto', { lat: 35.01 + i * 0.01, lng: 135.77, stayMin: 90 })),
    ]
    const extras = [
      ...Array.from({ length: 20 }, (_, i) => place(`et${i}`, 'tokio', { lat: 35.68 + (i % 7) * 0.01, lng: 139.76, stayMin: 60 })),
      ...Array.from({ length: 20 }, (_, i) => place(`ek${i}`, 'kioto', { lat: 35.01 + (i % 7) * 0.01, lng: 135.77, stayMin: 60 })),
    ]
    const r = buildDraft({ liked, days: 17, pace: 'equilibrado', extras })
    expect(r.days).toHaveLength(17)
    expect(r.days.every(d => d.stops.length > 0)).toBe(true)
    expect(r.wishlist).toEqual([])
  })

  it('suggested: false para liked, true para extras; los extras nunca van a la wishlist', () => {
    const liked = [at('a', 0)]
    const extras = [at('x', 1), at('y', 2)]
    const r = buildDraft({ liked, days: 1, pace: 'equilibrado', extras })
    const byId = new Map(r.days[0].stops.map(s => [s.place.id, s.suggested]))
    expect(byId.get('a')).toBe(false)
    expect(byId.get('x')).toBe(true)
    expect(byId.get('y')).toBe(true)
    // 1 día de 4 paradas con 6 liked: lo que sobra de liked va a wishlist, no extras
    const six = Array.from({ length: 6 }, (_, i) => at(`l${i}`, i))
    const r2 = buildDraft({ liked: six, days: 1, pace: 'equilibrado', extras: [at('z', 9)] })
    expect(r2.wishlist.every(p => p.id.startsWith('l'))).toBe(true)
    expect(flat(r2)).not.toContain('z')
  })

  it('un extra que coincide por id con un liked se ignora', () => {
    const r = buildDraft({ liked: [at('a', 0)], days: 1, pace: 'equilibrado', extras: [at('a', 0), at('b', 1)] })
    expect(r.days[0].stops.filter(s => s.place.id === 'a')).toEqual([expect.objectContaining({ suggested: false })])
    expect(r.days[0].stops).toHaveLength(2)
  })

  it('un extra que no se pasa nunca aparece; solo el que llega', () => {
    const r = buildDraft({ liked: [at('a', 0)], days: 1, pace: 'equilibrado', extras: [at('b', 1)] })
    expect(flat(r)).toEqual(expect.arrayContaining(['a', 'b']))
    expect(flat(r)).not.toContain('rechazado')
  })

  it('el extra lejano (> NEAR_KM) no se añade a un día con paradas', () => {
    const far = place('lejos', 'tokio', { lat: 35.4, lng: 139.76 })
    const r = buildDraft({ liked: [at('a', 0)], days: 1, pace: 'equilibrado', extras: [far] })
    expect(flat(r)).toEqual(['a'])
  })

  it('un extra de una ciudad sin liked no añade esa ciudad al viaje', () => {
    const r = buildDraft({ liked: [at('a', 0)], days: 3, pace: 'equilibrado', extras: [place('k1', 'kioto'), place('k2', 'kioto')] })
    expect(r.cities.map(c => c.city)).toEqual(['tokio'])
    expect(r.days.every(d => d.city === 'tokio')).toBe(true)
    expect(flat(r)).not.toContain('k1')
  })

  it('siembra los días vacíos antes de rellenar: un día no se lo lleva todo', () => {
    const extras = Array.from({ length: 8 }, (_, i) => at(`e${i}`, i + 1))
    const r = buildDraft({ liked: [at('a', 0)], days: 3, pace: 'equilibrado', extras })
    expect(r.days.every(d => d.stops.length > 0)).toBe(true)
  })

  it('no repite ningún lugar en todo el viaje', () => {
    const liked = [at('a', 0), at('b', 1), place('k', 'kioto')]
    const extras = [at('x', 2), at('x', 2), at('y', 3), place('kx', 'kioto'), at('p', 4, { passing: true, stayMin: 15 })]
    const ids = flat(buildDraft({ liked, days: 6, pace: 'intenso', extras }))
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('tope por contenido: una ciudad con 1 candidato no recibe 5 días si otra tiene margen', () => {
    const tokio = Array.from({ length: 6 }, (_, i) => place(`t${i}`, 'tokio', { stayMin: 60 }))
    const kioto = [place('k0', 'kioto', { stayMin: 600 })] // pesa muchísimo
    const r = buildDraft({ liked: [...tokio, ...kioto], days: 7, pace: 'intenso' })
    expect(r.days.filter(d => d.city === 'kioto')).toHaveLength(1)
    expect(r.days.filter(d => d.city === 'tokio')).toHaveLength(6)
  })

  it('tope por contenido: sin margen en nadie, los días se quedan y hay días vacíos', () => {
    const r = buildDraft({ liked: [place('t', 'tokio'), place('k', 'kioto')], days: 6, pace: 'equilibrado' })
    expect(r.days).toHaveLength(6)
    expect(r.days.filter(d => d.stops.length === 0).length).toBeGreaterThan(0)
  })
})

describe('buildDraft · partir días', () => {
  const at = (slug: string, i: number) => place(slug, 'kioto', { lat: 35, lng: 135 + i * 0.002, stayMin: 60 })

  it('dos lugares a 200 m elegidos por el usuario caen el mismo día aunque sobren días', () => {
    const r = buildDraft({ liked: [at('bambu', 0), at('tenryuji', 1)], days: 6, pace: 'equilibrado' })
    expect(r.days[0].stops.map(s => s.place.slug).sort()).toEqual(['bambu', 'tenryuji'])
  })

  it('un día de 5 se parte en 3+2 contiguos y los vacíos quedan al final', () => {
    const liked = Array.from({ length: 5 }, (_, i) => at(`p${i}`, i))
    const r = buildDraft({ liked, days: 4, pace: 'intenso' })
    expect(r.days.map(d => d.stops.length)).toEqual([3, 2, 0, 0])
  })

  it('nunca parte un día de 3 o menos', () => {
    const r = buildDraft({ liked: [at('a', 0), at('b', 1), at('c', 2)], days: 3, pace: 'equilibrado' })
    expect(r.days.map(d => d.stops.length)).toEqual([3, 0, 0])
  })

  it('los días vacíos de una unidad quedan siempre al final', () => {
    const liked = Array.from({ length: 9 }, (_, i) => at(`p${i}`, i))
    const r = buildDraft({ liked, days: 7, pace: 'intenso' })
    const counts = r.days.map(d => d.stops.length)
    const firstEmpty = counts.indexOf(0)
    if (firstEmpty >= 0) expect(counts.slice(firstEmpty).every(c => c === 0)).toBe(true)
    expect(counts.reduce((a, b) => a + b, 0)).toBe(9)
  })
})

describe('buildDraft · paradas de paso', () => {
  // lat 35: 0.01 grados de lng = ~0.91 km; 0.0005 lat = ~0.056 km
  const stop = (slug: string, lng: number, lat = 35, o: Partial<CatalogPlace> = {}) =>
    place(slug, 'tokio', { lat, lng, stayMin: 60, ...o })
  const pass = (slug: string, lng: number, lat = 35, o: Partial<CatalogPlace> = {}) =>
    stop(slug, lng, lat, { passing: true, stayMin: 20, ...o })

  it('entra entre dos paradas cuando el desvío es pequeño', () => {
    // a y b separados ~4,5 km; p en medio, a 0,2 km de la línea pero a >0,9 km de ambas
    const liked = [stop('a', 139.0), stop('b', 139.05)]
    const r = buildDraft({ liked, days: 1, pace: 'equilibrado', extras: [pass('p', 139.025, 35.002)] })
    const s = r.days[0].stops
    expect(s).toHaveLength(3)
    const p = s.find(x => x.place.slug === 'p')!
    expect(p.suggested).toBe(true)
    const i = s.indexOf(p)
    expect(i).toBe(1) // entre las dos
  })

  it('no entra cuando está lejos del camino', () => {
    const liked = [stop('a', 139.0), stop('b', 139.05)]
    const r = buildDraft({ liked, days: 1, pace: 'equilibrado', extras: [pass('p', 139.025, 35.05)] })
    expect(slugs(r.days[0]).sort()).toEqual(['a', 'b'])
  })

  it('entra si está a menos de PASSING_KM de una parada', () => {
    const r = buildDraft({ liked: [stop('a', 139.0)], days: 1, pace: 'equilibrado', extras: [pass('p', 139.005)] })
    expect(slugs(r.days[0]).sort()).toEqual(['a', 'p'])
  })

  it('máximo MAX_PASSING de paso por día y no cuentan para cap.stops', () => {
    const liked = [stop('a', 139.0), stop('b', 139.001), stop('c', 139.002)] // relajado: 3 = tope
    const extras = [pass('p1', 139.003), pass('p2', 139.004), pass('p3', 139.005)]
    const r = buildDraft({ liked, days: 1, pace: 'relajado', extras })
    const d = r.days[0]
    expect(d.stops.filter(s => s.place.passing === true)).toHaveLength(MAX_PASSING)
    expect(d.stops.filter(s => s.place.passing !== true)).toHaveLength(3)
  })

  it('un día sin paradas normales no recibe paradas de paso', () => {
    const r = buildDraft({ liked: [stop('a', 139.0)], days: 2, pace: 'equilibrado', extras: [pass('p', 139.0005)] })
    // El día 2 queda vacío (no hay extras normales) y p se queda en el día 1
    expect(r.days[1].stops).toHaveLength(0)
    expect(slugs(r.days[0]).sort()).toEqual(['a', 'p'])
  })

  it('el título ignora las paradas de paso', () => {
    const liked = [stop('a', 139.0, 35, { area: 'Asakusa' })]
    const r = buildDraft({ liked, days: 1, pace: 'equilibrado', extras: [pass('p', 139.001, 35, { area: 'Ueno' })] })
    expect(r.days[0].stops).toHaveLength(2)
    expect(r.days[0].title).toBe('Tokio · Asakusa')
  })
})

describe('buildDraft · pureza con extras', () => {
  it('determinista y no muta la entrada', () => {
    const liked = [place('a', 'tokio'), place('b', 'tokio', { lat: 35.69 }), place('k', 'kioto')]
    const extras = [place('x', 'tokio', { lat: 35.685 }), place('y', 'kioto'), place('p', 'tokio', { lat: 35.681, passing: true, stayMin: 20 })]
    const before = JSON.stringify({ liked, extras })
    const a = buildDraft({ liked, days: 6, pace: 'relajado', extras })
    const b = buildDraft({ liked, days: 6, pace: 'relajado', extras })
    expect(JSON.stringify({ liked, extras })).toBe(before)
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
  })
})

describe('buildDraft · lo de noche va al final del día', () => {
  it('un bar no abre la jornada aunque sea la parada más alejada', () => {
    const liked = [
      place('bar', 'tokio', { tastes: ['noche'], lat: 35.70, lng: 139.76 }),
      place('templo', 'tokio', { lat: 35.68, lng: 139.76 }),
      place('museo', 'tokio', { lat: 35.685, lng: 139.76 }),
    ]
    const r = buildDraft({ liked, days: 1, pace: 'equilibrado' })
    expect(slugs(r.days[0])).toHaveLength(3)
    expect(slugs(r.days[0])[2]).toBe('bar')
  })
})
