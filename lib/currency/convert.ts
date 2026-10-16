// Lógica PURA de conversión de importes (Ronda S4) — sin React ni red, para
// poder testearla. El hook useAmountConversion y los editores de coste la
// comparten: un importe tecleado en otra moneda se guarda convertido a la del
// viaje (el presupuesto suma una sola) y se conserva el original para mostrarlo.

import { convertAmount } from './rates'
import { currencySymbol } from '@/lib/context/CurrencyContext'

export type AmountOriginal = { amount: number; currency: string }

/** Coste ya guardado + el original con el que se tecleó (para no reconvertir
 *  al cambio de hoy un importe que la persona no ha tocado). */
export type SavedAmount = { cost: number; original: AmountOriginal }

export type ResolvedAmount = {
  /** Lo que se teclea, ya numérico (null si está vacío o no es un número). */
  raw: number | null
  foreign: boolean
  /** Importe convertido a la moneda del viaje (null si no aplica o no hay tipo). */
  converted: number | null
  /** Lo que se guarda en `cost`: siempre en la moneda del viaje si se pudo. */
  cost: number | null
  /** Original a persistir; null = tecleado en la moneda del viaje o sin tipo de cambio. */
  original: AmountOriginal | null
}

export function parseAmount(input: string): number | null {
  const t = input.trim()
  if (!t) return null
  const n = parseFloat(t)
  return Number.isFinite(n) ? n : null
}

export function resolveAmount(
  amountStr: string,
  expCurrency: string,
  tripCurrency: string,
  rate: number | null,
  saved?: SavedAmount | null,
): ResolvedAmount {
  const raw = parseAmount(amountStr)
  const foreign = expCurrency !== tripCurrency
  if (raw == null) return { raw, foreign, converted: null, cost: null, original: null }
  if (!foreign) return { raw, foreign, converted: null, cost: raw, original: null }

  // Sin tocar importe ni moneda: se conserva el coste guardado (sin deriva por
  // el cambio del día cada vez que se reabre el editor para otra cosa).
  if (saved && raw === saved.original.amount && expCurrency === saved.original.currency) {
    return { raw, foreign, converted: saved.cost, cost: saved.cost, original: saved.original }
  }

  if (rate == null) return { raw, foreign, converted: null, cost: raw, original: null } // sin tipo: se guarda sin convertir
  const converted = convertAmount(raw, rate)
  return { raw, foreign, converted, cost: converted, original: { amount: raw, currency: expCurrency } }
}

/** Qué mandar al servidor como `original`: el nuevo si lo hay; null para
 *  BORRAR uno previo; undefined (no tocar nada) si ni antes ni ahora hay. */
export function originalForWrite(next: AmountOriginal | null, previousHadOne: boolean): AmountOriginal | null | undefined {
  return next ?? (previousHadOne ? null : undefined)
}

/** Original guardado en una fila, si lo tiene y es de otra moneda que la del viaje. */
export function savedOriginalOf(
  row: { amount_original?: number | null; currency_original?: string | null },
  tripCurrency: string,
): AmountOriginal | null {
  return row.amount_original != null && row.currency_original && row.currency_original !== tripCurrency
    ? { amount: Number(row.amount_original), currency: row.currency_original }
    : null
}

/** 3450 → "3.450" · 21.5 → "21,50" · 1234.5 → "1.234,50" (siempre agrupa miles,
 *  a diferencia de es-ES nativo que no agrupa los de 4 cifras). */
export function formatMoney(n: number): string {
  const fixed = Number.isInteger(n) ? String(n) : n.toFixed(2)
  const [int, dec] = fixed.split('.')
  const sign = int.startsWith('-') ? '-' : ''
  const digits = sign ? int.slice(1) : int
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${sign}${grouped}${dec ? `,${dec}` : ''}`
}

/** "¥ 3.450 · € 21,50" — importe original junto al guardado en la moneda del viaje. */
export function formatCostWithOriginal(cost: number, original: AmountOriginal, tripCurrency: string): string {
  return `${currencySymbol(original.currency)} ${formatMoney(original.amount)} · ${currencySymbol(tripCurrency)} ${formatMoney(cost)}`
}
