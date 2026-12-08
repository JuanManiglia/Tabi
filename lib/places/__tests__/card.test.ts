import { describe, expect, it } from 'vitest'
import { CARD_FIELD_MASK, CARD_TTL_DAYS, isCardFresh, openStatus, photoUrl, toPlaceCard, type CardPeriod, type PlaceCard } from '../card'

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
    expect(CARD_FIELD_MASK.split(',')).toEqual(expect.arrayContaining(['photos', 'rating', 'regularOpeningHours', 'editorialSummary', 'location', 'formattedAddress']))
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
