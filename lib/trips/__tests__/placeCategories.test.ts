import { describe, expect, it } from 'vitest'
import { categoryFromGoogleTypes } from '../placeCategories'

describe('categoryFromGoogleTypes', () => {
  it('noche, deporte y bienestar tienen su categoría', () => {
    expect(categoryFromGoogleTypes(['karaoke', 'point_of_interest'])).toBe('nightlife')
    expect(categoryFromGoogleTypes(['night_club'])).toBe('nightlife')
    expect(categoryFromGoogleTypes(['ski_resort'])).toBe('sport')
    expect(categoryFromGoogleTypes(['public_bath', 'spa'])).toBe('wellness')
  })
  it('templos, santuarios y jardines de la API nueva', () => {
    expect(categoryFromGoogleTypes(['shinto_shrine', 'place_of_worship'])).toBe('attraction')
    expect(categoryFromGoogleTypes(['garden'])).toBe('nature')
  })
  it('un bar sigue siendo comida (izakaya) y lo desconocido, otro', () => {
    expect(categoryFromGoogleTypes(['bar', 'pub'])).toBe('food')
    expect(categoryFromGoogleTypes(['point_of_interest'])).toBe('custom')
  })
})
