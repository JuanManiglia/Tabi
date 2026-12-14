import { describe, expect, it } from 'vitest'
import { legMode, planDay, type PlanStop } from '../dayPlan'

// Sensō-ji y Nakamise están a unos 300 m; el Skytree, a kilómetro y medio largo.
const stop = (id: string, extra: Partial<PlanStop> = {}): PlanStop => ({
  id, title: id.toUpperCase(), startTime: null, durationMin: null, category: 'attraction',
  lat: null, lng: null, nextMode: null, visited: false, ...extra,
})
const senso = { lat: 35.7148, lng: 139.7967 }
const nakamise = { lat: 35.7118, lng: 139.7965 }
const shibuya = { lat: 35.6595, lng: 139.7005 }

describe('legMode', () => {
  it('a pie lo cercano, en tren lo lejano, y respeta el modo elegido', () => {
    expect(legMode(stop('a', senso), stop('b', nakamise))).toBe('WALKING')
    expect(legMode(stop('a', senso), stop('b', shibuya))).toBe('TRANSIT_RAIL')
    expect(legMode(stop('a', { ...senso, nextMode: 'DRIVING' }), stop('b', nakamise))).toBe('DRIVING')
    expect(legMode(stop('a', senso), stop('b'))).toBeNull()
  })
})

describe('planDay', () => {
  it('encadena desde la hora de salida: visita más traslado', () => {
    const p = planDay([
      stop('a', { durationMin: 60 }),
      stop('b', { durationMin: 30 }),
      stop('c'),
    ], { startMin: 9 * 60, realTimes: { 'a-b': 20, 'b-c': 10 } })
    expect(p.rows.a).toMatchObject({ time: '09:00', estimated: true, stayMin: 60, stayAuto: false, travelMin: 20, travelReal: true })
    expect(p.rows.b.time).toBe('10:20')
    expect(p.rows.c).toMatchObject({ time: '11:00', stayMin: 45, stayAuto: true, travelMin: null })
    expect(p.endMin).toBe(11 * 60 + 45)
  })

  it('cambiar la hora de salida recoloca todo el día', () => {
    const stops = [stop('a', { durationMin: 60 }), stop('b')]
    expect(planDay(stops, { startMin: 8 * 60, realTimes: { 'a-b': 15 } }).rows.b.time).toBe('09:15')
    expect(planDay(stops, { startMin: 10 * 60 + 30, realTimes: { 'a-b': 15 } }).rows.b.time).toBe('11:45')
  })

  it('una hora fija manda y la cadena sigue desde ella', () => {
    const p = planDay([
      stop('a', { durationMin: 60 }),
      stop('b', { startTime: '13:00', durationMin: 90 }),
      stop('c'),
    ], { startMin: 9 * 60, realTimes: { 'a-b': 15, 'b-c': 30 } })
    expect(p.rows.b).toMatchObject({ time: '13:00', estimated: false, lateAt: null })
    expect(p.rows.c.time).toBe('15:00')
  })

  it('avisa si no se llega a una hora fija', () => {
    const p = planDay([
      stop('a', { durationMin: 180 }),
      stop('b', { startTime: '11:00' }),
    ], { startMin: 9 * 60, realTimes: { 'a-b': 30 } })
    expect(p.rows.b.lateAt).toBe('12:30')
  })

  it('sin tiempo real usa el aproximado por distancia y lo marca', () => {
    const p = planDay([stop('a', senso), stop('b', shibuya)], { startMin: 9 * 60 })
    expect(p.rows.a.travelReal).toBe(false)
    expect(p.rows.a.mode).toBe('TRANSIT_RAIL')
    expect(p.rows.a.travelMin).toBeGreaterThan(15)
  })

  it('hoy encadena desde ahora lo que queda por visitar', () => {
    const p = planDay([
      stop('a', { visited: true }),
      stop('b', { durationMin: 30 }),
      stop('c'),
    ], { startMin: 9 * 60, nowMin: 15 * 60, realTimes: { 'b-c': 10 } })
    expect(p.rows.b.time).toBe('15:00')
    expect(p.rows.c.time).toBe('15:40')
  })

  it('marca la parada que coincide con un tren reservado', () => {
    const p = planDay([
      stop('a', { durationMin: 60 }),
      stop('b', { durationMin: 120 }),
      stop('c', { startTime: '18:00' }),
    ], {
      startMin: 12 * 60, realTimes: { 'a-b': 10, 'b-c': 10 },
      transports: [{ label: 'SHINKANSEN 14:10', departMin: 14 * 60 + 10, arriveMin: 16 * 60 + 25, marginMin: 20 }],
    })
    expect(p.rows.a.clash).toBeNull()
    expect(p.rows.b.clash).toBe('SHINKANSEN 14:10')
    expect(p.rows.c.clash).toBeNull()
  })

  it('marca lo que cae después del final del día', () => {
    const p = planDay([stop('a', { durationMin: 300 }), stop('b')], { startMin: 18 * 60, realTimes: { 'a-b': 30 } })
    expect(p.rows.b.overflow).toBe(true)
  })
})
