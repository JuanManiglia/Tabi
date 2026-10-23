import { describe, it, expect } from 'vitest'
import { haversineKm, approxTravelMin, estimateArrivals } from '../schedule'

describe('approxTravelMin — SHINKANSEN', () => {
  // Caso real (Ronda K1): Estación de Tokio → Hiroshima Station sin ruta
  // calculada todavía. Con el tier de TRANSIT_RAIL (75 km/h) esto daba ~11h56
  // — un tren de cercanías, no un tren bala. El shinkansen real (Nozomi) hace
  // el trayecto en ~3h50; el aproximado debe caer en ese orden de magnitud.
  const TOKYO_STATION     = { lat: 35.6812, lng: 139.7671 }
  const HIROSHIMA_STATION = { lat: 34.3853, lng: 132.4553 }

  it('estima Tokio→Hiroshima entre 3h30 y 4h (real: ~3h50)', () => {
    const km = haversineKm(TOKYO_STATION, HIROSHIMA_STATION)
    const min = approxTravelMin(km, 'SHINKANSEN')
    expect(min).toBeGreaterThanOrEqual(210) // 3h30
    expect(min).toBeLessThanOrEqual(240)    // 4h
  })

  it('es sustancialmente más rápido que TRANSIT_RAIL para la misma distancia', () => {
    const km = haversineKm(TOKYO_STATION, HIROSHIMA_STATION)
    const shinkansenMin = approxTravelMin(km, 'SHINKANSEN')
    const railMin       = approxTravelMin(km, 'TRANSIT_RAIL')
    expect(shinkansenMin).toBeLessThan(railMin / 2)
  })

  it('no baja del mínimo de 1 minuto para distancias muy cortas', () => {
    expect(approxTravelMin(0, 'SHINKANSEN')).toBeGreaterThanOrEqual(1)
  })
})

describe('estimateArrivals — paradas anteriores a una hora fija (S6-hotfix)', () => {
  const mk = (id: string, start_time: string | null, duration_min = 30) =>
    ({ id, title: id, start_time, duration_min, category: 'attraction' as const })

  it('las paradas previas a la primera hora fija se estiman desde el inicio del día', () => {
    const places = [mk('a', null, 30), mk('b', null, 30), mk('train', '16:20', 30), mk('d', null, 30)]
    const { arrivals, lateFixed } = estimateArrivals(places, { 'a-b': 10, 'b-train': 20, 'train-d': 15 }, { defaultStartMin: 9 * 60 })
    expect(arrivals['a']).toBe(9 * 60)                 // 09:00 inicio del día
    expect(arrivals['b']).toBe(9 * 60 + 30 + 10)       // 09:40
    expect(arrivals['train']).toBeUndefined()          // hora fija: no es estimación
    expect(arrivals['d']).toBe(16 * 60 + 20 + 30 + 15) // 17:05, encadena desde la hora fija
    expect(lateFixed['train']).toBeUndefined()         // 10:30 < 16:20 → se llega de sobra
  })

  it('marca lateFixed cuando la cadena anterior llega después de la hora fija', () => {
    const places = [mk('a', null, 240), mk('b', null, 240), mk('train', '16:20', 30)]
    const { lateFixed } = estimateArrivals(places, { 'a-b': 30, 'b-train': 30 }, { defaultStartMin: 9 * 60 })
    // a 09:00-13:00, +30 → b 13:30-17:30, +30 → 18:00 > 16:20
    expect(lateFixed['train']).toBe(18 * 60)
  })

  it('en vivo no cambia: la primera sin visitar se ancla en ahora', () => {
    const places = [mk('a', null, 30), mk('train', '16:20', 30)]
    const { arrivals } = estimateArrivals(places, {}, { nowMin: 10 * 60 })
    expect(arrivals['a']).toBe(10 * 60)
  })
})
