'use client'
import { useEffect } from 'react'
import { track } from '@/lib/analytics'

// El recap es un server component; este hijo diminuto registra la visita
// (incluye visitantes anónimos — es la métrica del loop de crecimiento).
export function RecapTracker() {
  useEffect(() => { track('recap_viewed') }, [])
  return null
}
