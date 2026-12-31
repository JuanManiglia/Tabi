import { describe, expect, it } from 'vitest'
import { chosenDays, cityOf } from '../cities'

describe('chosenDays', () => {
  it('suma el mínimo o el ideal de cada ciudad elegida', () => {
    expect(chosenDays([], 'minNights')).toBe(0)
    expect(chosenDays(['tokio', 'kioto'], 'minNights')).toBe(cityOf('tokio')!.minNights + cityOf('kioto')!.minNights)
    expect(chosenDays(['tokio', 'kioto'], 'idealDays')).toBe(cityOf('tokio')!.idealDays + cityOf('kioto')!.idealDays)
  })

  it('una excursión con su base elegida cuenta un día', () => {
    expect(chosenDays(['nikko', 'tokio'], 'idealDays')).toBe(cityOf('tokio')!.idealDays + 1)
    expect(chosenDays(['nara', 'osaka'], 'idealDays')).toBe(cityOf('osaka')!.idealDays + 1)
  })

  it('sin su base cuenta como una ciudad más, y lo desconocido no suma', () => {
    expect(chosenDays(['nikko'], 'idealDays')).toBe(cityOf('nikko')!.idealDays)
    expect(chosenDays(['atlantida'], 'minNights')).toBe(0)
  })
})
