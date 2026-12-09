import { describe, expect, it } from 'vitest'
import { retimeSwap, type RetimeStop } from '../retime'

const stop = (time: string, endTime: string | null = null, durationMin: number | null = null): RetimeStop => ({ time, endTime, durationMin })

describe('retimeSwap', () => {
  it('sin hora en alguna de las dos no toca nada', () => {
    expect(retimeSwap(stop('--:--'), stop('11:00'))).toBeNull()
    expect(retimeSwap(stop('10:00'), stop('--:--'))).toBeNull()
  })

  it('misma hora: nada que cambiar', () => {
    expect(retimeSwap(stop('10:00'), stop('10:00'))).toBeNull()
  })

  it('sin duraciones: intercambio simple de horas', () => {
    expect(retimeSwap(stop('10:00'), stop('11:30'))).toEqual({
      upper: { start_time: '11:30:00' },
      lower: { start_time: '10:00:00' },
    })
  })

  it('con duraciones: conserva duración de cada una y el hueco entre ambas', () => {
    // A 10:00–11:00, hueco de 30, B 11:30–13:00  →  B 10:00–11:30, A 12:00–13:00
    expect(retimeSwap(stop('10:00', '11:00'), stop('11:30', '13:00'))).toEqual({
      upper: { start_time: '12:00:00', end_time: '13:00:00' },
      lower: { start_time: '10:00:00', end_time: '11:30:00' },
    })
  })

  it('la duración estimada cuenta, pero no se inventa hora de fin', () => {
    expect(retimeSwap(stop('10:00', null, 60), stop('11:00', null, 90))).toEqual({
      upper: { start_time: '11:30:00' },
      lower: { start_time: '10:00:00' },
    })
  })

  it('paradas solapadas: sin hueco negativo', () => {
    // A 10:00–12:00, B 11:00–11:30  →  B 10:00–10:30, A 10:30–12:30
    expect(retimeSwap(stop('10:00', '12:00'), stop('11:00', '11:30'))).toEqual({
      upper: { start_time: '10:30:00', end_time: '12:30:00' },
      lower: { start_time: '10:00:00', end_time: '10:30:00' },
    })
  })

  it('horas que ya iban al revés que el orden: intercambio simple conservando duración', () => {
    expect(retimeSwap(stop('15:00', '16:00'), stop('09:00', '10:00'))).toEqual({
      upper: { start_time: '15:00:00', end_time: '16:00:00' },
      lower: { start_time: '09:00:00', end_time: '10:00:00' },
    })
  })

  it('si no cabe en el día, intercambio simple sin pasar de medianoche', () => {
    // Solapadas y largas: A 20:00–23:30, B 21:00–23:50
    const r = retimeSwap(stop('20:00', '23:30'), stop('21:00', '23:50'))!
    expect(r.lower.start_time).toBe('20:00:00')
    expect(r.upper.start_time).toBe('21:00:00')
    expect(r.upper.end_time).toBeUndefined()
  })
})
