import { describe, it, expect } from 'vitest'
import { isTripExportData, pickKeys, exportRowForInsert, PLACE_EXPORT_KEYS, FLIGHT_EXPORT_KEYS } from '../export'

const baseV1 = {
  version: 1,
  exported_at: '2026-10-01T00:00:00.000Z',
  trip: { title: 'Japón' },
  destinations: [],
  days: [],
  accommodations: [],
  flights: [],
}

describe('isTripExportData', () => {
  it('acepta un JSON antiguo sin los campos nuevos', () => {
    expect(isTripExportData(baseV1)).toBe(true)
    expect(isTripExportData({ ...baseV1, wishlist: [] })).toBe(true)
  })

  it('acepta un JSON nuevo con reservas y horario por día', () => {
    expect(isTripExportData({
      ...baseV1,
      trip: { title: 'Japón', day_start_min: 540, day_end_min: 1320 },
      days: [{ day_number: 1, date: null, title: null, day_start_min: null, day_end_min: 1380, places: [] }],
      bookings: [{ kind: 'tour', title: 'teamLab' }],
    })).toBe(true)
  })

  it('rechaza versión distinta, formas rotas y reservas que no son lista', () => {
    expect(isTripExportData({ ...baseV1, version: 2 })).toBe(false)
    expect(isTripExportData(null)).toBe(false)
    expect(isTripExportData({ ...baseV1, days: 'x' })).toBe(false)
    expect(isTripExportData({ ...baseV1, bookings: {} })).toBe(false)
  })
})

describe('pickKeys', () => {
  it('copia solo las claves presentes y descarta ids y ajenas', () => {
    const out = pickKeys({ id: 'x', trip_id: 't', title: 'A', split_mode: undefined, cost: null }, PLACE_EXPORT_KEYS)
    expect(out).toEqual({ title: 'A', cost: null })
  })
})

describe('exportRowForInsert', () => {
  it('saca el importe original aparte del insert principal', () => {
    const { row, original } = exportRowForInsert(
      { title: 'Cena', cost: 21.5, amount_original: 3450, currency_original: 'JPY' }, PLACE_EXPORT_KEYS, 'u1')
    expect(row).toEqual({ title: 'Cena', cost: 21.5 })
    expect(original).toEqual({ amount: 3450, currency: 'JPY' })
  })

  it('sin importe original devuelve null', () => {
    expect(exportRowForInsert({ title: 'A' }, PLACE_EXPORT_KEYS, 'u1').original).toBeNull()
  })

  it('conserva paid_by/added_by propios y anula los de otra persona', () => {
    const mine = exportRowForInsert({ title: 'A', paid_by: 'u1', added_by: 'u1' }, PLACE_EXPORT_KEYS, 'u1').row
    expect(mine).toMatchObject({ paid_by: 'u1', added_by: 'u1' })
    const other = exportRowForInsert({ title: 'A', paid_by: 'u2', added_by: 'u2' }, PLACE_EXPORT_KEYS, 'u1').row
    expect(other).toMatchObject({ paid_by: null, added_by: null })
  })

  it('conserva tipo de transporte y reparto de un vuelo', () => {
    const { row } = exportRowForInsert(
      { airline: 'JAL', transport_type: 'train', is_shared: true, split_count: 3, split_mode: 'per_person', id: 'z' }, FLIGHT_EXPORT_KEYS, 'u1')
    expect(row).toEqual({ airline: 'JAL', transport_type: 'train', is_shared: true, split_count: 3, split_mode: 'per_person' })
  })
})
