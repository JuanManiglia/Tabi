'use client'
import { createContext, useContext } from 'react'

export const CurrencyContext = createContext('EUR')
export const useCurrency = () => useContext(CurrencyContext)

export const CURRENCY_SYMBOLS: Record<string, string> = {
  EUR: '€', USD: '$', GBP: '£', JPY: '¥', MXN: '$',
  BRL: 'R$', ARS: '$', CLP: '$', COP: '$', CHF: 'Fr',
}

export function currencySymbol(code: string): string {
  return CURRENCY_SYMBOLS[code] ?? code
}

export const CURRENCIES = ['EUR', 'USD', 'GBP', 'JPY', 'MXN', 'BRL', 'ARS', 'CLP', 'COP', 'CHF']
