import { type ElementType } from 'react'
import { Plane, TrainFront, TrainFrontTunnel, Bus, Ship } from 'lucide-react'

export type { TransportType, Flight } from './flightTypes'
import { type TransportType, type Flight } from './flightTypes'

/** Ronda S2 — metadatos (icono/color/tile) de cada tipo de transporte, ÚNICA
 *  fuente para el picker de alta (FlightsSection), las tarjetas de vuelo, el
 *  banner del itinerario (DayColumn), el Modo Hoy (TodaySection) y el
 *  sub-desglose de "Por categoría" (BudgetTab) — antes vivía duplicado como
 *  `TRANSPORT` en FlightsSection y `TRANSPORT_META` en DayColumn, cada uno
 *  sin ferry. */
export const TRANSPORT_CONFIG: Record<TransportType, { label: string; icon: ElementType; tile: string; color: string }> = {
  flight:     { label: 'Vuelo',      icon: Plane,            tile: 'bg-sky-100 dark:bg-sky-500/15',     color: 'text-sky-600 dark:text-sky-300' },
  train:      { label: 'Tren',       icon: TrainFront,       tile: 'bg-emerald-100 dark:bg-emerald-500/15', color: 'text-emerald-600 dark:text-emerald-300' },
  shinkansen: { label: 'Shinkansen', icon: TrainFrontTunnel, tile: 'bg-rose-100 dark:bg-rose-500/15',   color: 'text-rose-600 dark:text-rose-300' },
  bus:        { label: 'Bus',        icon: Bus,              tile: 'bg-amber-100 dark:bg-amber-500/15', color: 'text-amber-600 dark:text-amber-300' },
  ferry:      { label: 'Ferry',      icon: Ship,             tile: 'bg-cyan-100 dark:bg-cyan-500/15',   color: 'text-cyan-600 dark:text-cyan-300' },
}


/** Transports departing on `dayDate` — surfaced inline in that day's itinerary. */
export function getTransportForDay(flights: Flight[], dayDate: string | null): Flight[] {
  if (!dayDate) return []
  return flights.filter(f => f.departure_date === dayDate)
}
