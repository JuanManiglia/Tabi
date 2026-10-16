'use client'
import { useEffect, useMemo, useState } from 'react'
import { getRate } from '@/lib/currency/rates'
import { resolveAmount, type ResolvedAmount, type SavedAmount } from '@/lib/currency/convert'

export type AmountConversion = ResolvedAmount & {
  rate: number | null
  rateLoading: boolean
  /** Moneda ajena con el tipo de cambio todavía en camino: guardar ahora
   *  guardaría sin convertir — los botones de guardar se bloquean mientras. */
  pending: boolean
}

/**
 * Conversión de un importe tecleado (Ronda S4) — única fuente para todos los
 * editores de coste (ExpenseSheet, CostEditor, alta de transporte/hospedaje/
 * reservas). `cost`/`original` son lo que hay que guardar.
 */
export function useAmountConversion(
  amountStr: string,
  expCurrency: string,
  tripCurrency: string,
  opts: { enabled?: boolean; saved?: SavedAmount | null } = {},
): AmountConversion {
  const { enabled = true, saved = null } = opts
  const [rate, setRate] = useState<number | null>(expCurrency === tripCurrency ? 1 : null)
  const [rateLoading, setRateLoading] = useState(false)

  // Refresca el tipo al cambiar la moneda. rate null = sin datos (offline o
  // moneda fuera de la lista del BCE) → se guarda sin convertir.
  useEffect(() => {
    if (!enabled) return
    if (expCurrency === tripCurrency) { setRate(1); setRateLoading(false); return }
    let alive = true
    setRate(null)
    setRateLoading(true)
    getRate(expCurrency, tripCurrency).then(r => { if (alive) { setRate(r); setRateLoading(false) } })
    return () => { alive = false }
  }, [expCurrency, tripCurrency, enabled])

  const resolved = useMemo(
    () => resolveAmount(amountStr, expCurrency, tripCurrency, rate, saved),
    [amountStr, expCurrency, tripCurrency, rate, saved],
  )
  const pending = resolved.foreign && resolved.raw != null && rateLoading && !(saved && resolved.original === saved.original)
  return { ...resolved, rate, rateLoading, pending }
}
