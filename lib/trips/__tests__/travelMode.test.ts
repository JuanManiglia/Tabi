import { describe, expect, it } from 'vitest'
import { TRAVEL_MODE_CONFIG } from '../routes'
import { TRAVEL_MODE_IDS } from '../travelMode'

// TRAVEL_MODE_IDS (puro, lo usa el motor y la app nativa) es una copia de los
// ids de TRAVEL_MODE_CONFIG (con iconos, solo web). tsc no avisa si una de las
// dos listas se queda corta, así que lo vigila este test.
describe('TRAVEL_MODE_IDS', () => {
  it('coincide con los ids de TRAVEL_MODE_CONFIG', () => {
    expect([...TRAVEL_MODE_IDS].sort()).toEqual(TRAVEL_MODE_CONFIG.map(c => c.id).sort())
  })
})
