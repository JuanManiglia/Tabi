import { describe, expect, it } from 'vitest'
import { proposeDaySwap, type SwapDay } from '../daySwap'

const KYOTO = { lat: 35.0, lng: 135.77 }
const TOKYO = { lat: 35.68, lng: 139.76 }
const TODAY = '2028-04-10'

const day = (number: number, over: Partial<SwapDay> = {}): SwapDay => ({
  id: `d${number}`, number, date: `2028-04-${10 + number}`, locked: false, center: KYOTO, outdoor: 0, rainy: false, ...over,
})

describe('proposeDaySwap', () => {
  const rainyDay = day(2, { rainy: true, outdoor: 3 })

  it('propone un día seco de la misma zona', () => {
    expect(proposeDaySwap(rainyDay, 3, [rainyDay, day(3), day(4, { rainy: true })], TODAY)?.id).toBe('d3')
  })

  it('sin paradas mojadas, o con el día actual comprometido o pasado, no propone', () => {
    expect(proposeDaySwap(rainyDay, 0, [day(3)], TODAY)).toBeNull()
    expect(proposeDaySwap({ ...rainyDay, locked: true }, 3, [day(3)], TODAY)).toBeNull()
    expect(proposeDaySwap({ ...rainyDay, date: '2028-04-09' }, 3, [day(3)], TODAY)).toBeNull()
  })

  it('descarta días comprometidos, pasados, sin previsión, lluviosos o de otra ciudad', () => {
    const others = [
      day(3, { locked: true }),
      day(4, { date: '2028-04-01' }),
      day(5, { rainy: null }),
      day(6, { rainy: true }),
      day(7, { center: TOKYO }),
      day(8, { center: null }),
    ]
    expect(proposeDaySwap(rainyDay, 3, others, TODAY)).toBeNull()
  })

  it('no propone un día que se mojaría igual o más', () => {
    expect(proposeDaySwap(rainyDay, 2, [day(3, { outdoor: 2 })], TODAY)).toBeNull()
    expect(proposeDaySwap(rainyDay, 2, [day(3, { outdoor: 1 })], TODAY)?.id).toBe('d3')
  })

  it('prefiere el que menos se moja y, en empate, el más cercano en fecha', () => {
    expect(proposeDaySwap(rainyDay, 3, [day(5, { outdoor: 0 }), day(3, { outdoor: 1 })], TODAY)?.id).toBe('d5')
    expect(proposeDaySwap(rainyDay, 3, [day(6), day(3), day(1)], TODAY)?.id).toBe('d1')
  })
})

describe('proposeDaySwap con horarios', () => {
  it('descarta el día si alguna parada caería cerrada', () => {
    const rainy = day(2, { rainy: true })
    expect(proposeDaySwap(rainy, 2, [day(3, { hoursClash: true })], TODAY)).toBeNull()
    expect(proposeDaySwap(rainy, 2, [day(3, { hoursClash: true }), day(5)], TODAY)?.id).toBe('d5')
  })
})
