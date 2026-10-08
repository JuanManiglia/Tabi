import { describe, it, expect } from 'vitest'
import { listTripSegments, segmentFreshness, fmtFare } from '../segments'
import { type DayWithPlaces, type Place } from '../places'
import { type PlaceMap } from '@/components/itinerary/ItineraryBoard'

function place(id: string, title: string, overrides: Partial<Place> = {}): Place {
  return {
    id, trip_id: 'trip-1', trip_day_id: null, title,
    category: 'custom',
    notes: null, address: null, lat: 35.0, lng: 135.0,
    google_place_id: null, photo_url: null,
    start_time: null, end_time: null,
    duration_min: null, duration_source: null,
    cost: null, is_shared: false, split_count: 1,
    segment_note: null, sort_order: 0, starred: false,
    next_mode: null, paid_by: null, split_member_ids: null,
    ...overrides,
  } as Place
}

function day(id: string, dayNumber: number, date: string, places: Place[]): DayWithPlaces {
  return { id, trip_id: 'trip-1', day_number: dayNumber, date, title: null, day_end_min: null, day_start_min: null, places }
}

describe('listTripSegments', () => {
  it('lista los tramos consecutivos de cada día, marcando hasCoords=false si falta una coordenada', () => {
    const d1 = day('d1', 1, '2026-11-01', [place('a', 'Kioto Station'), place('b', 'Fushimi Inari')])
    const d2 = day('d2', 2, '2026-11-02', [
      place('c', 'Hotel'),
      place('d', 'Sin coords', { lat: null, lng: null }),
      place('e', 'Arashiyama'),
    ])
    const d3 = day('d3', 3, '2026-11-03', [place('f', 'Único')]) // un solo lugar, sin tramos
    const items: PlaceMap = { d1: d1.places, d2: d2.places, d3: d3.places }

    const segments = listTripSegments([d1, d2, d3], items, { 'a-b': 'TRANSIT_RAIL' })

    expect(segments).toHaveLength(3)
    expect(segments[0]).toMatchObject({
      dayId: 'd1', dayNumber: 1, date: '2026-11-01',
      fromId: 'a', toId: 'b', fromTitle: 'Kioto Station', toTitle: 'Fushimi Inari',
      key: 'a-b', mode: 'TRANSIT_RAIL', hasCoords: true,
    })
    // Sin modo persistido → WALKING por defecto.
    expect(segments[1]).toMatchObject({ fromId: 'c', toId: 'd', mode: 'WALKING', hasCoords: false })
    expect(segments[2]).toMatchObject({ fromId: 'd', toId: 'e', hasCoords: false })
  })

  it('usa las paradas EN VIVO de items, no day.places congeladas', () => {
    const d1 = day('d1', 1, '2026-11-01', [place('a', 'A'), place('b', 'B')])
    // items trae un tercer lugar que day.places todavía no conoce.
    const items: PlaceMap = { d1: [place('a', 'A'), place('b', 'B'), place('c', 'C')] }
    const segments = listTripSegments([d1], items, {})
    expect(segments).toHaveLength(2)
    expect(segments[1]).toMatchObject({ fromId: 'b', toId: 'c' })
  })
})

describe('segmentFreshness', () => {
  const now = Date.parse('2026-11-10T00:00:00Z')

  it('a pie/bici/coche nunca caducan (static)', () => {
    expect(segmentFreshness(now - 999 * 24 * 60 * 60 * 1000, 'WALKING', now)).toBe('static')
    expect(segmentFreshness(now - 1, 'BICYCLING', now)).toBe('static')
    expect(segmentFreshness(now - 1, 'DRIVING', now)).toBe('static')
  })

  it('transit guardado hace menos de 7 días está fresh', () => {
    const savedAt = now - 2 * 60 * 60 * 1000 // hace 2h
    expect(segmentFreshness(savedAt, 'TRANSIT_RAIL', now)).toBe('fresh')
  })

  it('transit guardado hace 7 días o más está stale', () => {
    const savedAt = now - 9 * 24 * 60 * 60 * 1000 // hace 9 días
    expect(segmentFreshness(savedAt, 'TRANSIT', now)).toBe('stale')
    expect(segmentFreshness(now - 7 * 24 * 60 * 60 * 1000, 'SHINKANSEN', now)).toBe('stale')
  })
})

describe('fmtFare', () => {
  it('sin tarifa devuelve null', () => {
    expect(fmtFare(null, 'EUR', 1)).toBeNull()
  })

  it('misma moneda que el viaje: solo el importe nativo', () => {
    expect(fmtFare({ value: 2.5, currency: 'EUR', text: '2,50 €' }, 'EUR', 1)).toBe('2,50 €')
  })

  it('sin tipo de cambio disponible: solo el importe nativo', () => {
    expect(fmtFare({ value: 150, currency: 'JPY', text: '¥150' }, 'EUR', null)).toBe('¥150')
  })

  it('con tipo de cambio: nativo + conversión a 2 decimales en es-ES', () => {
    const result = fmtFare({ value: 150, currency: 'JPY', text: '¥150' }, 'EUR', 0.0054)
    expect(result).toBe('¥150 ≈ 0,81 €')
  })
})
