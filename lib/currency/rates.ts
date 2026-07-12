// Exchange rates via frankfurter.dev (ECB reference rates) — free, no API key.
// Rates refresh once per working day, so a 12h device cache is plenty. Note:
// the ECB list covers ~30 majors (EUR/USD/JPY/GBP/CHF/MXN/BRL…); currencies
// outside it (ARS, CLP, COP) simply return null and callers save unconverted.

import { cacheGet, cacheSet } from '@/lib/cache/clientStore'

const TTL_MS = 12 * 60 * 60 * 1000

const inflight = new Map<string, Promise<Record<string, number> | null>>()

/** Rates FROM `base` to every supported currency (base itself included as 1). */
export async function getRates(base: string): Promise<Record<string, number> | null> {
  const cached = cacheGet<Record<string, number>>('fx', base)
  if (cached) return cached

  const pending = inflight.get(base)
  if (pending) return pending

  const request = (async () => {
    try {
      const res = await fetch(`https://api.frankfurter.dev/v1/latest?base=${encodeURIComponent(base)}`)
      if (!res.ok) return null // unsupported currency or network hiccup
      const data = await res.json()
      if (!data?.rates) return null
      const rates: Record<string, number> = { ...data.rates, [base]: 1 }
      cacheSet('fx', base, rates, TTL_MS)
      return rates
    } catch {
      return null
    } finally {
      inflight.delete(base)
    }
  })()

  inflight.set(base, request)
  return request
}

/** Rate to convert `from` → `to`, or null when either side is unsupported. */
export async function getRate(from: string, to: string): Promise<number | null> {
  if (from === to) return 1
  const rates = await getRates(from)
  return rates?.[to] ?? null
}

export function convertAmount(amount: number, rate: number): number {
  return Math.round(amount * rate * 100) / 100
}
