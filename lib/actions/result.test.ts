import { describe, it, expect, vi } from 'vitest'
import { actionResult, dbError } from './result'

vi.mock('next/cache', () => ({ revalidatePath: () => {} }))

// Cliente de Supabase de pega: cualquier cadena .from().select().eq()... se
// resuelve (await) con el mismo { data, error }.
function fakeClient(error: { message: string; code?: string } | null) {
  const chain: unknown = new Proxy({}, {
    get: (_t, prop) => (prop === 'then'
      ? (resolve: (v: unknown) => void) => resolve({ data: error ? null : { id: 'x' }, error })
      : () => chain),
  })
  return { from: () => chain }
}

describe('actionResult', () => {
  it('envuelve el valor en { ok: true, data }', async () => {
    expect(await actionResult(async () => 42)).toEqual({ ok: true, data: 42 })
  })

  it('convierte un lanzamiento en { ok: false, error } con el mensaje tal cual', async () => {
    const res = await actionResult(async () => { throw new Error('value too long for type character varying(10)') })
    expect(res).toEqual({ ok: false, error: 'value too long for type character varying(10)' })
  })
})

describe('dbError', () => {
  it('deja el mensaje de Supabase intacto', () => {
    expect(dbError({ message: 'permission denied', code: '42501' }).message).toBe('permission denied')
  })
  it('añade la pista de migración cuando falta una columna', () => {
    expect(dbError({ message: 'column "amount_original" does not exist', code: '42703' }).message)
      .toBe('column "amount_original" does not exist. Falta aplicar una migración en Supabase')
    expect(dbError({ message: "Could not find the 'x' column", code: 'PGRST204' }).message).toContain('Falta aplicar una migración')
  })
})

describe('server actions de guardado devuelven el error en vez de lanzar', () => {
  it('createFlight con el VARCHAR(10) de la 041 devuelve el mensaje de Postgres', async () => {
    vi.resetModules()
    vi.doMock('@/lib/supabase/server', () => ({
      createClient: async () => fakeClient({ message: 'value too long for type character varying(10)', code: '22001' }),
    }))
    const { createFlight } = await import('@/app/actions/flights')
    const res = await createFlight({ tripId: 't1', arrivalAirport: 'Hakone-Yumoto' })
    expect(res).toEqual({ ok: false, error: 'value too long for type character varying(10)' })
  })

  it('updateTripBooking con la columna ausente añade la pista de migración', async () => {
    vi.resetModules()
    vi.doMock('@/lib/supabase/server', () => ({
      createClient: async () => fakeClient({ message: 'column "split_mode" does not exist', code: '42703' }),
    }))
    const { updateTripBooking } = await import('@/app/actions/bookings')
    const res = await updateTripBooking('b1', 't1', { cost: 5, isShared: false, splitCount: 1 })
    expect(res).toEqual({ ok: false, error: 'column "split_mode" does not exist. Falta aplicar una migración en Supabase' })
  })

  it('un guardado correcto devuelve ok', async () => {
    vi.resetModules()
    vi.doMock('@/lib/supabase/server', () => ({ createClient: async () => fakeClient(null) }))
    const { updateFlight } = await import('@/app/actions/flights')
    expect(await updateFlight('f1', 't1', { cost: 5, isShared: false, splitCount: 1 })).toEqual({ ok: true, data: undefined })
  })
})
