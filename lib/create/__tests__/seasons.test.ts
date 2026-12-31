import { describe, expect, it } from 'vitest'
import { CITIES } from '../cities'
import { citySeason, monthRanges, tripPeriods } from '../seasons'

describe('monthRanges', () => {
  it('agrupa meses seguidos', () => {
    expect(monthRanges([3, 4, 5, 10, 11])).toBe('MAR–MAY · OCT–NOV')
    expect(monthRanges([5])).toBe('MAY')
    expect(monthRanges([])).toBe('')
  })
  it('un tramo puede cruzar el fin de año', () => {
    expect(monthRanges([4, 5, 10, 11, 12, 1, 2])).toBe('ABR–MAY · OCT–FEB')
    expect(monthRanges([12, 1, 2, 7])).toBe('JUL · DIC–FEB')
  })
})

describe('datos de las ciudades', () => {
  it('lo ideal nunca es menos que lo mínimo y ningún mes es bueno y malo a la vez', () => {
    for (const c of CITIES) {
      expect(c.idealDays).toBeGreaterThanOrEqual(c.minNights)
      expect(c.bestMonths.filter(m => c.hardMonths.indexOf(m) >= 0)).toEqual([])
      expect(c.seasonNote.length).toBeGreaterThan(0)
    }
  })
  it('citySeason distingue mes bueno, difícil y normal', () => {
    expect(citySeason('kioto', 4)).toEqual({ kind: 'best', note: null })
    expect(citySeason('kioto', 8).kind).toBe('hard')
    expect(citySeason('kioto', 8).note).toContain('calor')
    expect(citySeason('kioto', 1)).toEqual({ kind: 'plain', note: null })
    expect(citySeason('desconocida', 4)).toEqual({ kind: 'plain', note: null })
  })
})

describe('tripPeriods', () => {
  const keys = (start: string | null, days: number) => tripPeriods(start, days).map(p => p.key)
  it('sin fecha o con fecha mal escrita no dice nada', () => {
    expect(keys(null, 10)).toEqual([])
    expect(keys('12/11/2027', 10)).toEqual([])
  })
  it('detecta los periodos que pisa el viaje', () => {
    expect(keys('2027-03-28', 10)).toEqual(['sakura'])
    expect(keys('2027-04-25', 14)).toEqual(['golden'])
    expect(keys('2027-08-10', 7)).toEqual(['tifones', 'obon'])
    expect(keys('2027-10-05', 10)).toEqual([])
  })
  it('Año Nuevo cruza el cambio de año', () => {
    expect(keys('2027-12-27', 10)).toEqual(['newyear'])
    expect(keys('2028-01-03', 5)).toEqual(['newyear'])
    expect(keys('2028-01-05', 5)).toEqual([])
  })
})
