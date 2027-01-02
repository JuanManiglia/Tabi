import { describe, expect, it } from 'vitest'
import { CARD_FIELD_MASK, CARD_TTL_DAYS, dayBands, fitsAtTime, fitsBands, isCardFresh, isOpenAt, openStatus, pickSibling, visitFit, hasCoords, wantsSiblingHours, windowFit, withSiblingHours, photoUrl, toPlaceCard, type CardPeriod, type PlaceCard, ratingLabel, mondayIndex, telUrl, webHost } from '../card'

const NOW_ISO = '2026-12-08T10:00:00.000Z'

const full = {
  displayName: { text: 'Senso-ji', languageCode: 'es' },
  photos: [{ name: 'places/X/photos/A' }, { name: 'places/X/photos/B' }],
  rating: 4.6,
  userRatingCount: 1234,
  editorialSummary: { text: 'Templo antiguo.' },
  regularOpeningHours: {
    weekdayDescriptions: ['lunes: 6:00–17:00'],
    periods: [{ open: { day: 1, hour: 6, minute: 0 }, close: { day: 1, hour: 17, minute: 0 } }],
  },
  websiteUri: 'https://example.com',
  internationalPhoneNumber: '+81 3-1234-5678',
  googleMapsUri: 'https://maps.google.com/?cid=1',
  priceLevel: 'PRICE_LEVEL_MODERATE',
  types: ['temple', 'point_of_interest'],
  location: { latitude: 35.7148, longitude: 139.7967 },
  formattedAddress: '2 Chome-3-1 Asakusa, Taito City, Tokio',
  primaryTypeDisplayName: { text: 'Templo budista', languageCode: 'es' },
}

const mk = (periods: CardPeriod[]): PlaceCard => ({ ...toPlaceCard('abc', {}, NOW_ISO), periods })
const p = (od: number, oh: number, om: number, cd: number, ch: number, cm: number): CardPeriod => ({
  open: { day: od, hour: oh, minute: om },
  close: { day: cd, hour: ch, minute: cm },
})
// 2026-12-07 es lunes (getDay() = 1). Fecha local para que getDay/getHours coincidan.
const at = (dayOffsetFromMonday: number, h: number, m = 0) => new Date(2026, 11, 7 + dayOffsetFromMonday, h, m)

describe('toPlaceCard', () => {
  it('mapea todos los campos', () => {
    const c = toPlaceCard('abc', full, NOW_ISO)
    expect(c).toEqual({
      placeId: 'abc',
      name: 'Senso-ji',
      photos: ['places/X/photos/A', 'places/X/photos/B'],
      rating: 4.6,
      ratingCount: 1234,
      summary: 'Templo antiguo.',
      weekdayText: ['lunes: 6:00–17:00'],
      periods: [p(1, 6, 0, 1, 17, 0)],
      website: 'https://example.com',
      phone: '+81 3-1234-5678',
      mapsUrl: 'https://maps.google.com/?cid=1',
      priceLevel: 'PRICE_LEVEL_MODERATE',
      types: ['temple', 'point_of_interest'],
      fetchedAt: NOW_ISO,
      lat: 35.7148,
      lng: 139.7967,
      address: '2 Chome-3-1 Asakusa, Taito City, Tokio',
      typeLabel: 'Templo budista',
    })
  })
  it('tolera campos ausentes o de tipo inesperado', () => {
    for (const input of [{}, null, undefined, 'x', 42, { photos: 'no', rating: '4', regularOpeningHours: 7, types: 3, displayName: 'x' }]) {
      const c = toPlaceCard('abc', input, NOW_ISO)
      expect(c.photos).toEqual([])
      expect(c.rating).toBeNull()
      expect(c.periods).toEqual([])
      expect(c.weekdayText).toEqual([])
      expect(c.types).toEqual([])
      expect(c.name).toBeNull()
      expect(c.lat).toBeNull()
      expect(c.lng).toBeNull()
      expect(c.address).toBeNull()
      expect(c.typeLabel).toBeNull()
    }
  })
  it('descarta periodos inválidos y deja close en null si falta', () => {
    const c = toPlaceCard('abc', { regularOpeningHours: { periods: [{ open: { day: 0 } }, { open: { day: 9 } }, 'x', {}] } }, NOW_ISO)
    expect(c.periods).toEqual([{ open: { day: 0, hour: 0, minute: 0 }, close: null }])
  })
  it('recorta a 8 fotos', () => {
    const photos = Array.from({ length: 12 }, (_, i) => ({ name: `places/X/photos/${i}` }))
    expect(toPlaceCard('abc', { photos }, NOW_ISO).photos).toHaveLength(8)
  })
})

describe('CARD_FIELD_MASK', () => {
  it('lista los campos necesarios separados por coma', () => {
    expect(CARD_FIELD_MASK.split(',')).toEqual(expect.arrayContaining(['photos', 'rating', 'regularOpeningHours', 'editorialSummary', 'location', 'formattedAddress', 'primaryTypeDisplayName']))
  })
})

describe('ayudas de la ficha', () => {
  it('weekdayText empieza en lunes', () => {
    expect(mondayIndex(at(0, 12))).toBe(0)
    expect(mondayIndex(at(6, 12))).toBe(6) // domingo
  })
  it('deja solo el dominio de la web', () => {
    expect(webHost('https://www.example.co.jp/es/tienda?x=1')).toBe('example.co.jp')
    expect(webHost('http://example.com')).toBe('example.com')
    expect(webHost('HTTPS://WWW.Example.com#a')).toBe('Example.com')
  })
  it('compone el enlace de teléfono solo con cifras y el prefijo', () => {
    expect(telUrl('+81 3-1234-5678')).toBe('tel:+81312345678')
  })
})

describe('isCardFresh', () => {
  const now = new Date('2026-12-08T10:00:00.000Z')
  it('es fresca dentro del TTL y caduca después', () => {
    expect(isCardFresh({ fetchedAt: new Date(now.getTime() - (CARD_TTL_DAYS - 1) * 86_400_000).toISOString() }, now)).toBe(true)
    expect(isCardFresh({ fetchedAt: new Date(now.getTime() - (CARD_TTL_DAYS + 1) * 86_400_000).toISOString() }, now)).toBe(false)
  })
  it('una fecha inválida no es fresca', () => {
    expect(isCardFresh({ fetchedAt: 'nada' }, now)).toBe(false)
  })
})

describe('photoUrl', () => {
  it('compone la URL del proxy', () => {
    expect(photoUrl('https://x.app', 'places/X/photos/Y', 800)).toBe('https://x.app/api/place-photo?name=places%2FX%2Fphotos%2FY&w=800')
  })
})

describe('openStatus', () => {
  const lunes9a18 = mk([p(1, 9, 0, 1, 18, 0)])
  it('abierto', () => {
    expect(openStatus(lunes9a18, at(0, 12))).toEqual({ state: 'open', label: 'ABIERTO · CIERRA 18:00' })
  })
  it('cerrado antes de abrir', () => {
    expect(openStatus(lunes9a18, at(0, 7))).toEqual({ state: 'closed', label: 'CERRADO · ABRE 09:00' })
  })
  it('cerrado tras cerrar con apertura al día siguiente', () => {
    const diario = mk([1, 2, 3].map(d => p(d, 9, 0, d, 18, 0)))
    expect(openStatus(diario, at(0, 20))).toEqual({ state: 'closed', label: 'CERRADO · ABRE MAÑANA 09:00' })
  })
  it('cerrado hasta otro día de la semana', () => {
    expect(openStatus(lunes9a18, at(1, 12))).toEqual({ state: 'closed', label: 'CERRADO · ABRE LUN 09:00' })
  })
  it('cruce de medianoche', () => {
    const bar = mk([p(1, 20, 0, 2, 2, 0)])
    expect(openStatus(bar, at(0, 23))).toEqual({ state: 'open', label: 'ABIERTO · CIERRA 02:00' })
    expect(openStatus(bar, at(1, 1))).toEqual({ state: 'open', label: 'ABIERTO · CIERRA 02:00' })
    expect(openStatus(bar, at(1, 3)).state).toBe('closed')
  })
  it('cruce del fin de semana (sábado a domingo)', () => {
    const club = mk([p(6, 22, 0, 0, 4, 0)])
    expect(openStatus(club, at(6, 1)).state).toBe('open') // domingo 01:00
  })
  it('24 horas', () => {
    const c = mk([{ open: { day: 0, hour: 0, minute: 0 }, close: null }])
    expect(openStatus(c, at(2, 15))).toEqual({ state: 'open', label: 'ABIERTO 24 H' })
  })
  it('sin horario', () => {
    expect(openStatus(mk([]), at(0, 12))).toEqual({ state: 'unknown', label: '' })
  })
})

describe('visitFit', () => {
  const pt = (day: number, hour: number, minute = 0) => ({ day, hour, minute })
  // Templo: lunes a sábado de 9:00 a 17:00; el domingo no abre.
  const temple = { periods: [1, 2, 3, 4, 5, 6].map(d => ({ open: pt(d, 9), close: pt(d, 17) })) }
  // Restaurante: comida 11:30–15:00 y cena 18:00–01:00 (cruza medianoche), cada día.
  const diner = { periods: [0, 1, 2, 3, 4, 5, 6].flatMap(d => [
    { open: pt(d, 11, 30), close: pt(d, 15) },
    { open: pt(d, 18), close: pt((d + 1) % 7, 1) },
  ]) }

  it('encaja dentro del horario', () => {
    expect(visitFit(temple, 2, 10 * 60, 60)).toBeNull()
  })
  it('avisa si aún no ha abierto', () => {
    expect(visitFit(temple, 2, 8 * 60, 60)).toEqual({ kind: 'early', opens: '09:00' })
  })
  it('avisa si ya ha cerrado', () => {
    expect(visitFit(temple, 2, 17 * 60 + 30, 60)).toEqual({ kind: 'late', closed: '17:00' })
  })
  it('avisa si cierra durante la visita', () => {
    expect(visitFit(temple, 2, 16 * 60 + 30, 60)).toEqual({ kind: 'short', closes: '17:00', leftMin: 30 })
  })
  it('avisa si ese día no abre', () => {
    expect(visitFit(temple, 0, 10 * 60, 60)).toEqual({ kind: 'closedDay' })
  })
  it('entre comida y cena señala la siguiente apertura', () => {
    expect(visitFit(diner, 3, 16 * 60, 60)).toEqual({ kind: 'early', opens: '18:00' })
  })
  it('entiende el turno que cruza medianoche', () => {
    expect(visitFit(diner, 6, 23 * 60, 60)).toBeNull()
    expect(visitFit(diner, 0, 30, 20)).toBeNull() // domingo 00:30, turno del sábado
    expect(visitFit(diner, 6, 23 * 60, 180)).toEqual({ kind: 'short', closes: '01:00', leftMin: 120 })
  })
  it('sin horario o abierto siempre no dice nada', () => {
    expect(visitFit({ periods: [] }, 2, 600, 60)).toBeNull()
    expect(visitFit({ periods: [{ open: pt(0, 0), close: null }] }, 2, 600, 60)).toBeNull()
  })
})

describe('windowFit', () => {
  it('compara la llegada con una franja diaria', () => {
    expect(windowFit(360, 1020, 600, 60)).toBeNull()
    expect(windowFit(360, 1020, 300, 60)).toEqual({ kind: 'early', opens: '06:00' })
    expect(windowFit(360, 1020, 1020, 60)).toEqual({ kind: 'late', closed: '17:00' })
    expect(windowFit(360, 1020, 990, 60)).toEqual({ kind: 'short', closes: '17:00', leftMin: 30 })
  })
})

describe('horario prestado de una ficha hermana', () => {
  const base = { ...toPlaceCard('main', { displayName: { text: 'Sensō-ji' }, types: ['buddhist_temple', 'tourist_attraction'], location: { latitude: 35.7148, longitude: 139.7967 } }, NOW_ISO) }
  const hours = { periods: [1, 2].map(day => ({ open: { day, hour: 6, minute: 0 }, close: { day, hour: 17, minute: 0 } })), weekdayDescriptions: ['lunes: 6:00–17:00'] }
  const place = (id: string, name: string, lat: number, regularOpeningHours?: unknown) => ({ id, displayName: { text: name }, location: { latitude: lat, longitude: 139.7967 }, regularOpeningHours })

  it('solo se busca en sitios que suelen tener horario y aún no lo tienen', () => {
    expect(wantsSiblingHours(base)).toBe(true)
    expect(wantsSiblingHours({ ...base, types: ['train_station'] })).toBe(false)
    expect(wantsSiblingHours({ ...base, hoursLooked: true })).toBe(false)
    // Ficha guardada antes de tener coordenadas: también pide (el servidor la refresca).
    expect(wantsSiblingHours({ ...base, lat: undefined, lng: undefined })).toBe(true)
    expect(hasCoords(base)).toBe(true)
    expect(hasCoords({ ...base, lat: null })).toBe(false)
    expect(wantsSiblingHours(toPlaceCard('x', { displayName: { text: 'Kinkaku-ji' }, types: ['buddhist_temple'], location: { latitude: 35, longitude: 135 }, regularOpeningHours: hours }, NOW_ISO))).toBe(false)
  })

  it('elige la ficha del mismo nombre con horario, no una sala ni una puerta', () => {
    const picked = pickSibling(base, [
      place('main', 'Sensō-ji', 35.7148),
      place('gate', 'Puerta Hozomon', 35.7146, hours),
      place('hall', 'Templo Sensoji Yogodo', 35.7149, hours),
      place('burner', 'Senso-ji', 35.7147, { periods: [{ open: { day: 0, hour: 0, minute: 0 } }] }), // 24 h
      place('hondo', 'Senso-ji', 35.7150, hours),
    ])
    expect(picked?.placeId).toBe('hondo')
    expect(picked?.name).toBe('Senso-ji')
  })

  it('descarta las que quedan lejos y tolera respuestas vacías', () => {
    expect(pickSibling(base, [place('far', 'Senso-ji', 35.7248, hours)])).toBeNull()
    expect(pickSibling(base, undefined)).toBeNull()
    expect(pickSibling(base, [null, 'x', {}])).toBeNull()
  })

  it('apunta el resultado en la ficha', () => {
    const sib = pickSibling(base, [place('hondo', 'Senso-ji', 35.7150, hours)])
    const withHours = withSiblingHours(base, sib)
    expect(withHours.periods).toHaveLength(2)
    expect(withHours.weekdayText).toEqual(['lunes: 6:00–17:00'])
    expect(withHours.hoursFrom).toEqual({ placeId: 'hondo', name: 'Senso-ji' })
    expect(wantsSiblingHours(withHours)).toBe(false)
    expect(withSiblingHours(base, null)).toMatchObject({ periods: [], hoursFrom: null, hoursLooked: true })
  })
})

describe('dayBands', () => {
  const p = (day: number, oh: number, ch: number, closeDay = day): CardPeriod => ({ open: { day, hour: oh, minute: 0 }, close: { day: closeDay, hour: ch, minute: 0 } })
  it('sin horario, 24 h y día cerrado', () => {
    expect(dayBands({ periods: [] }, 1)).toBeNull()
    expect(dayBands({ periods: [{ open: { day: 0, hour: 0, minute: 0 }, close: null }] }, 1)).toBe('always')
    expect(dayBands({ periods: [p(2, 9, 17)] }, 1)).toEqual([])
  })
  it('franjas del día, ordenadas', () => {
    expect(dayBands({ periods: [p(1, 17, 22), p(1, 11, 15)] }, 1)).toEqual([{ openMin: 660, closeMin: 900 }, { openMin: 1020, closeMin: 1320 }])
  })
  it('lo que cruza medianoche se reparte entre los dos días', () => {
    const bar = { periods: [p(5, 18, 2, 6)] }
    expect(dayBands(bar, 5)).toEqual([{ openMin: 1080, closeMin: 1440 }])
    expect(dayBands(bar, 6)).toEqual([{ openMin: 0, closeMin: 120 }])
    // Sábado noche a domingo: envuelve la semana.
    expect(dayBands({ periods: [p(6, 22, 3, 0)] }, 0)).toEqual([{ openMin: 0, closeMin: 180 }])
  })
})

describe('fitsBands', () => {
  const bands = [{ openMin: 540, closeMin: 1020 }]
  it('sin horario conocido se da por buena; día cerrado, no', () => {
    expect(fitsBands(null, 600, 60)).toBe(true)
    expect(fitsBands([], 600, 60)).toBe(false)
  })
  it('la visita tiene que caber entera', () => {
    expect(fitsBands(bands, 600, 60)).toBe(true)
    expect(fitsBands(bands, 500, 60)).toBe(false)
    expect(fitsBands(bands, 990, 60)).toBe(false)
    expect(fitsBands(bands, 960, 60)).toBe(true)
  })
})

describe('fitsAtTime', () => {
  const bands = [{ openMin: 600, closeMin: 1020 }] // 10:00–17:00
  it('rechaza una hora real fuera del horario', () => {
    expect(fitsAtTime(bands, '13:00', 60)).toBe(true)
    expect(fitsAtTime(bands, '18:30', 60)).toBe(false)
    expect(fitsAtTime(bands, '9:30', 30)).toBe(false)
    expect(fitsAtTime([], '13:00', 60)).toBe(false)
  })
  it('una hora que no se entiende no bloquea', () => {
    expect(fitsAtTime(bands, '--:--', 60)).toBe(true)
  })
})

describe('ratingLabel', () => {
  it('da la valoración con las reseñas abreviadas a partir de mil', () => {
    expect(ratingLabel({ rating: 4.5, ratingCount: 1234 })).toBe('4.5 ★ · 1.2K')
    expect(ratingLabel({ rating: 4, ratingCount: 87 })).toBe('4.0 ★ · 87')
  })
  it('sin reseñas deja solo la nota y sin nota no hay texto', () => {
    expect(ratingLabel({ rating: 3.9, ratingCount: null })).toBe('3.9 ★')
    expect(ratingLabel({ rating: null, ratingCount: 10 })).toBeNull()
  })
})

describe('isOpenAt', () => {
  const at = (day: number, hour: number) => ({ day, hour, minute: 0 })
  const week = { periods: [{ open: at(1, 10), close: at(1, 18) }, { open: at(5, 18), close: at(6, 2) }] }
  it('dentro y fuera de un periodo', () => {
    expect(isOpenAt(week, 1, 10 * 60)).toBe(true)
    expect(isOpenAt(week, 1, 18 * 60)).toBe(false)
    expect(isOpenAt(week, 1, 9 * 60)).toBe(false)
    expect(isOpenAt(week, 2, 12 * 60)).toBe(false)
  })
  it('cruzando la medianoche', () => {
    expect(isOpenAt(week, 5, 23 * 60)).toBe(true)
    expect(isOpenAt(week, 6, 60)).toBe(true)
    expect(isOpenAt(week, 6, 2 * 60)).toBe(false)
  })
  it('abierto 24 h', () => {
    expect(isOpenAt({ periods: [{ open: at(0, 0), close: null }] }, 3, 200)).toBe(true)
  })
  it('sin horario → null', () => {
    expect(isOpenAt({ periods: [] }, 1, 600)).toBeNull()
  })
})
