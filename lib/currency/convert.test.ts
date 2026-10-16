import { describe, it, expect } from 'vitest'
import { resolveAmount, originalForWrite, savedOriginalOf, formatMoney, formatCostWithOriginal, parseAmount } from './convert'

describe('resolveAmount', () => {
  it('misma moneda que el viaje: guarda tal cual y sin original', () => {
    const r = resolveAmount('45.5', 'EUR', 'EUR', 1)
    expect(r).toMatchObject({ raw: 45.5, foreign: false, cost: 45.5, original: null, converted: null })
  })

  it('3450 JPY en un viaje en EUR: convierte y conserva el original', () => {
    const r = resolveAmount('3450', 'JPY', 'EUR', 0.00623)
    expect(r.cost).toBe(21.49)
    expect(r.original).toEqual({ amount: 3450, currency: 'JPY' })
  })

  it('moneda ajena sin tipo de cambio: guarda sin convertir y sin original', () => {
    const r = resolveAmount('3450', 'JPY', 'EUR', null)
    expect(r).toMatchObject({ cost: 3450, original: null, converted: null, foreign: true })
  })

  it('importe vacío o inválido: nada que guardar', () => {
    expect(resolveAmount('', 'JPY', 'EUR', 0.006).cost).toBeNull()
    expect(resolveAmount('abc', 'EUR', 'EUR', 1).cost).toBeNull()
  })

  it('sin tocar importe ni moneda conserva el coste guardado aunque cambie el tipo', () => {
    const saved = { cost: 21.5, original: { amount: 3450, currency: 'JPY' } }
    const r = resolveAmount('3450', 'JPY', 'EUR', 0.007, saved)
    expect(r.cost).toBe(21.5)
    expect(r.original).toBe(saved.original)
  })

  it('si cambia el importe respecto al guardado, reconvierte', () => {
    const saved = { cost: 21.5, original: { amount: 3450, currency: 'JPY' } }
    expect(resolveAmount('5000', 'JPY', 'EUR', 0.006, saved).cost).toBe(30)
  })
})

describe('originalForWrite', () => {
  it('manda el nuevo, borra el previo con null y no toca si no hay ninguno', () => {
    const o = { amount: 10, currency: 'USD' }
    expect(originalForWrite(o, false)).toBe(o)
    expect(originalForWrite(null, true)).toBeNull()
    expect(originalForWrite(null, false)).toBeUndefined()
  })
})

describe('savedOriginalOf', () => {
  it('ignora originales vacíos o de la misma moneda del viaje', () => {
    expect(savedOriginalOf({}, 'EUR')).toBeNull()
    expect(savedOriginalOf({ amount_original: 20, currency_original: 'EUR' }, 'EUR')).toBeNull()
    expect(savedOriginalOf({ amount_original: 3450, currency_original: 'JPY' }, 'EUR')).toEqual({ amount: 3450, currency: 'JPY' })
  })
})

describe('formato', () => {
  it('agrupa miles y fija dos decimales solo si hay decimales', () => {
    expect(formatMoney(3450)).toBe('3.450')
    expect(formatMoney(21.5)).toBe('21,50')
    expect(formatMoney(1234567.8)).toBe('1.234.567,80')
    expect(formatMoney(12)).toBe('12')
  })
  it('compone el texto con original y coste guardado', () => {
    expect(formatCostWithOriginal(21.5, { amount: 3450, currency: 'JPY' }, 'EUR')).toBe('¥ 3.450 · € 21,50')
  })
  it('parseAmount tolera espacios', () => {
    expect(parseAmount(' 12.5 ')).toBe(12.5)
    expect(parseAmount('')).toBeNull()
  })
})
