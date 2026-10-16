// Moneda con la que se teclean los gastos de un viaje: la última elegida (por
// viaje, en este dispositivo). Si no hay ninguna, la del viaje. Solo una
// comodidad por dispositivo, así que localStorage basta y nunca debe romper.

import { CURRENCIES } from '@/lib/context/CurrencyContext'

const key = (tripId: string) => `tabi:expCurrency:${tripId}`

export function readPreferredCurrency(tripId: string | undefined, fallback: string): string {
  if (!tripId) return fallback
  try {
    const v = window.localStorage.getItem(key(tripId))
    return v && CURRENCIES.includes(v) ? v : fallback
  } catch { return fallback }
}

export function writePreferredCurrency(tripId: string | undefined, code: string): void {
  if (!tripId) return
  try { window.localStorage.setItem(key(tripId), code) } catch { /* modo privado / sin cuota */ }
}
