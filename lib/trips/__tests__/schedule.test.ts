import { describe, it, expect } from 'vitest'
import { haversineKm, approxTravelMin } from '../schedule'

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
