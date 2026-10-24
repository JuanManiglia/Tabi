// Formatos de "Comparar versiones" (Ronda S7). Todo en español, con coma decimal.

import { type TravelMode } from '@/lib/trips/routes'
import { fmtHM } from '@/lib/trips/schedule'

/** 42 → "42 min"; 70 → "1h 10min"; 60 → "1h". */
export function fmtMin(m: number): string {
  const r = Math.round(m)
  if (r < 60) return `${r} min`
  const h = Math.floor(r / 60), mm = r % 60
  return mm ? `${h}h ${mm}min` : `${h}h`
}

/** Duración de visita corta de la tarjeta: "45 min", "1h 30", "1h". */
export function fmtStay(m: number): string {
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60), mm = m % 60
  return mm ? `${h}h ${mm}` : `${h}h`
}

export function fmtKm(km: number): string {
  return `${km.toLocaleString('es', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`
}

/** Diferencia con signo ("−28", "+5", "−1h 35"); el menos tipográfico, no el guion. */
export function fmtSigned(delta: number, kind: 'min' | 'km' | 'count'): string {
  if (delta === 0) return '0'
  const sign = delta < 0 ? '−' : '+'
  const abs = Math.abs(delta)
  if (kind === 'km') return `${sign}${abs.toLocaleString('es', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`
  if (kind === 'count') return `${sign}${abs}`
  if (abs < 60) return `${sign}${Math.round(abs)}`
  const h = Math.floor(abs / 60), mm = Math.round(abs % 60)
  return mm ? `${sign}${h}h ${mm}` : `${sign}${h}h`
}

export function fmtEnd(endMin: number | null): string {
  return endMin == null ? 'Fin sin estimar' : `Fin ~${fmtHM(endMin)}`
}

export function fmtWarnings(n: number): string {
  return `${n} ${n === 1 ? 'aviso' : 'avisos'}`
}

export function fmtStops(n: number): string {
  return `${n} ${n === 1 ? 'parada' : 'paradas'}`
}

export const MODE_LABEL: Record<TravelMode, string> = {
  WALKING: 'a pie',
  BICYCLING: 'bici',
  TRANSIT: 'bus',
  TRANSIT_RAIL: 'tren',
  SHINKANSEN: 'shinkansen',
  DRIVING: 'coche',
}

const WEEKDAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']

/** "Mar 3": día de la semana (si hay fecha) + número de día del viaje. */
export function dayChipLabel(date: string | null, dayNumber: number): string {
  if (!date) return `Día ${dayNumber}`
  const [y, m, d] = date.split('-').map(Number)
  if (!y || !m || !d) return `Día ${dayNumber}`
  return `${WEEKDAYS[new Date(y, m - 1, d).getDay()]} ${dayNumber}`
}
