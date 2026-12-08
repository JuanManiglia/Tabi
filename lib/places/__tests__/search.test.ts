import { describe, expect, it } from 'vitest'
import { newId, newStopRow, toPlaceHits, SEARCH_FIELD_MASK } from '../search'

const google = {
  places: [
    {
      id: 'ChIJabc1234567',
      displayName: { text: 'Ramen Ichiran' },
      formattedAddress: 'Shibuya, Tokio',
      location: { latitude: 35.66, longitude: 139.7 },
      types: ['ramen_restaurant', 'restaurant', 'food'],
      photos: [{ name: 'places/ChIJabc1234567/photos/P1' }, { name: 'places/ChIJabc1234567/photos/P2' }],
    },
    { id: 'sin-nombre' },
    { displayName: { text: 'Sin id' } },
    'basura',
    { id: 'ChIJxyz', displayName: { text: 'Lugar raro' }, types: ['cosa_rara'] },
  ],
}

describe('toPlaceHits', () => {
  it('mapea campos, categoría y primera foto', () => {
    const hits = toPlaceHits(google)
    expect(hits).toHaveLength(2)
    expect(hits[0]).toEqual({
      placeId: 'ChIJabc1234567',
      name: 'Ramen Ichiran',
      address: 'Shibuya, Tokio',
      lat: 35.66,
      lng: 139.7,
      types: ['ramen_restaurant', 'restaurant', 'food'],
      category: 'food',
      photoName: 'places/ChIJabc1234567/photos/P1',
    })
    expect(hits[1]).toMatchObject({ category: 'custom', lat: null, lng: null, address: null, photoName: null })
  })

  it('es tolerante con entradas inválidas', () => {
    expect(toPlaceHits(null)).toEqual([])
    expect(toPlaceHits({})).toEqual([])
    expect(toPlaceHits({ places: 'x' })).toEqual([])
  })

  it('limita a 8', () => {
    const places = Array.from({ length: 12 }, (_, i) => ({ id: `id${i}`, displayName: { text: `L${i}` } }))
    expect(toPlaceHits({ places })).toHaveLength(8)
  })

  it('la máscara pide los campos usados', () => {
    expect(SEARCH_FIELD_MASK).toContain('places.photos')
  })
})

describe('newStopRow', () => {
  const base = { id: 'a', tripId: 't', dayId: 'd', sortOrder: 3, photoBase: 'https://api.test/' }

  it('con lugar de Google', () => {
    const hit = toPlaceHits(google)[0]
    const row = newStopRow({ ...base, hit })
    expect(row).toMatchObject({
      id: 'a', trip_id: 't', trip_day_id: 'd', sort_order: 3, title: 'Ramen Ichiran', category: 'food',
      address: 'Shibuya, Tokio', lat: 35.66, lng: 139.7, google_place_id: 'ChIJabc1234567',
    })
    expect(row.photo_url).toBe(`https://api.test/api/place-photo?name=${encodeURIComponent('places/ChIJabc1234567/photos/P1')}&w=400`)
  })

  it('sin foto, photo_url null', () => {
    const hit = toPlaceHits(google)[1]
    expect(newStopRow({ ...base, hit }).photo_url).toBeNull()
  })

  it('parada manual', () => {
    const row = newStopRow({ ...base, title: '  Paseo libre ' })
    expect(row).toMatchObject({ title: 'Paseo libre', category: 'custom', lat: null, lng: null, google_place_id: null, photo_url: null })
  })
})

describe('newId', () => {
  it('genera uuid v4 distintos', () => {
    const a = newId()
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(newId()).not.toBe(a)
  })
})
