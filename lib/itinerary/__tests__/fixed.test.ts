import { describe, expect, it } from 'vitest'
import { fixedStopIds, matchBookings, type FixedBooking, type FixedStop } from '../fixed'

const DATE = '2028-04-03'
const stops: FixedStop[] = [
  { id: 'a', title: 'Kiyomizu-dera', time: '09:00' },
  { id: 'b', title: 'teamLab Planets', time: '14:00' },
  { id: 'c', title: 'Paseo por Gion', time: '--:--' },
  { id: 'd', title: 'Cena', time: '20:00' },
]
const booking = (kind: string, title: string, time: string | null, date: string | null = DATE): FixedBooking => ({ kind, title, date, time })

describe('fixedStopIds', () => {
  it('sin reservas ni archivos, nada es fijo', () => {
    expect(fixedStopIds(stops, DATE, [], new Set())).toEqual(new Set())
  })

  it('una parada con archivo adjunto es fija', () => {
    expect(fixedStopIds(stops, DATE, [], new Set(['c']))).toEqual(new Set(['c']))
  })

  it('una entrada del mismo día casa por nombre, sin importar acentos ni mayúsculas', () => {
    const r = fixedStopIds(stops, DATE, [booking('ticket', 'Entrada TEAMLAB PLANETS Tokio', null)], new Set())
    expect(r).toEqual(new Set(['b']))
  })

  it('una reserva de restaurante casa por hora exacta', () => {
    const r = fixedStopIds(stops, DATE, [booking('restaurant', 'Kikunoi', '20:00:00')], new Set())
    expect(r).toEqual(new Set(['d']))
  })

  it('reservas de otro día o de otro tipo no cuentan', () => {
    const r = fixedStopIds(stops, DATE, [
      booking('ticket', 'teamLab Planets', '14:00', '2028-04-04'),
      booking('car', 'Coche de alquiler', '09:00'),
    ], new Set())
    expect(r).toEqual(new Set())
  })

  it('nombres muy cortos no casan por inclusión', () => {
    const r = fixedStopIds([{ id: 'x', title: 'Barrio de Gion', time: '--:--' }], DATE, [booking('restaurant', 'Bar', null)], new Set())
    expect(r).toEqual(new Set())
  })

  it('sin fecha del día solo cuentan los archivos', () => {
    const r = fixedStopIds(stops, null, [booking('ticket', 'teamLab Planets', '14:00')], new Set(['a']))
    expect(r).toEqual(new Set(['a']))
  })

  it('matchBookings devuelve las reservas de la parada, no las de otras', () => {
    const all = [booking('ticket', 'teamLab Planets', '14:00'), booking('restaurant', 'Kikunoi', '20:00')]
    expect(matchBookings(stops[1], DATE, all)).toEqual([all[0]])
    expect(matchBookings(stops[2], DATE, all)).toEqual([])
  })
})
