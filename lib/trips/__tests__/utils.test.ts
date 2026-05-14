import { describe, it, expect } from 'vitest'
import { deriveStatus, generateDays } from '../utils'

describe('deriveStatus', () => {
  it('returns planning when start_date is in the future', () => {
    const future = new Date()
    future.setDate(future.getDate() + 10)
    expect(deriveStatus(future.toISOString().split('T')[0], future.toISOString().split('T')[0])).toBe('planning')
  })

  it('returns past when end_date is in the past', () => {
    expect(deriveStatus('2020-01-01', '2020-01-10')).toBe('past')
  })

  it('returns active when today is between start and end', () => {
    const yesterday = new Date()
    yesterday.setDate(yesterday.getDate() - 1)
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    expect(deriveStatus(
      yesterday.toISOString().split('T')[0],
      tomorrow.toISOString().split('T')[0]
    )).toBe('active')
  })

  it('returns planning when dates are null', () => {
    expect(deriveStatus(null, null)).toBe('planning')
  })
})

describe('generateDays', () => {
  it('generates correct number of days', () => {
    const days = generateDays('trip-1', '2026-06-01', '2026-06-05')
    expect(days).toHaveLength(5)
  })

  it('assigns correct dates to each day', () => {
    const days = generateDays('trip-1', '2026-06-01', '2026-06-03')
    expect(days[0].date).toBe('2026-06-01')
    expect(days[1].date).toBe('2026-06-02')
    expect(days[2].date).toBe('2026-06-03')
  })

  it('assigns sequential day numbers', () => {
    const days = generateDays('trip-1', '2026-06-01', '2026-06-03')
    expect(days.map(d => d.day_number)).toEqual([1, 2, 3])
  })

  it('returns empty array when dates are null', () => {
    expect(generateDays('trip-1', null, null)).toEqual([])
  })

  it('returns exactly one day for a single-day trip', () => {
    const days = generateDays('trip-1', '2026-06-01', '2026-06-01')
    expect(days).toHaveLength(1)
    expect(days[0].date).toBe('2026-06-01')
    expect(days[0].day_number).toBe(1)
  })

  it('returns empty array when endDate is before startDate', () => {
    expect(generateDays('trip-1', '2026-06-10', '2026-06-01')).toEqual([])
  })
})
