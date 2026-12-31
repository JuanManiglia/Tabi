import { describe, expect, it } from 'vitest'
import { pickFeaturedTrip, tripTiming } from '../featured'

const trip = (id: string, start_date: string | null, end_date: string | null = start_date) => ({ id, start_date, end_date })
const TODAY = '2026-12-31'

describe('tripTiming', () => {
  it('cuenta los días que faltan cruzando el año', () => {
    expect(tripTiming(trip('a', '2027-01-01', '2027-01-03'), TODAY)).toEqual({ phase: 'next', totalDays: 3, daysLeft: 1 })
  })

  it('el primer y el último día están en curso', () => {
    expect(tripTiming(trip('a', TODAY, '2027-01-02'), TODAY)).toEqual({ phase: 'now', totalDays: 3, dayNumber: 1 })
    expect(tripTiming(trip('a', '2026-12-29', TODAY), TODAY)).toEqual({ phase: 'now', totalDays: 3, dayNumber: 3 })
  })

  it('sin fecha de fin dura un día; sin fecha de inicio no cuenta', () => {
    expect(tripTiming(trip('a', '2026-12-30', null), TODAY)).toEqual({ phase: 'past', totalDays: 1 })
    expect(tripTiming(trip('a', null, '2027-01-02'), TODAY)).toEqual({ phase: 'undated', totalDays: null })
  })

  it('no pierde un día en el cambio de hora', () => {
    expect(tripTiming(trip('a', '2027-04-01'), '2027-03-01')).toMatchObject({ daysLeft: 31 })
  })
})

describe('pickFeaturedTrip', () => {
  it('prefiere el viaje en curso al próximo', () => {
    const trips = [trip('proximo', '2027-01-02'), trip('curso', '2026-12-28', '2027-01-05')]
    expect(pickFeaturedTrip(trips, TODAY)?.id).toBe('curso')
  })

  it('sin viaje en curso, el que antes sale', () => {
    const trips = [trip('marzo', '2027-03-10'), trip('enero', '2027-01-10'), trip('hecho', '2026-05-01')]
    expect(pickFeaturedTrip(trips, TODAY)?.id).toBe('enero')
  })

  it('ninguno si todo es pasado o no tiene fecha', () => {
    expect(pickFeaturedTrip([trip('hecho', '2026-05-01'), trip('sin', null)], TODAY)).toBeNull()
    expect(pickFeaturedTrip([], TODAY)).toBeNull()
  })
})
