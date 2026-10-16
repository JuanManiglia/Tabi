import { type ElementType } from 'react'
import { Plane, TrainFront, TrainFrontTunnel, Bus, Ship } from 'lucide-react'

export type TransportType = 'flight' | 'train' | 'bus' | 'shinkansen' | 'ferry'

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

export interface Flight {
  id: string
  trip_id: string
  transport_type?: TransportType | null
  airline: string | null
  flight_number: string | null
  departure_airport: string | null
  departure_city: string | null
  departure_date: string | null
  departure_time: string | null
  arrival_airport: string | null
  arrival_city: string | null
  arrival_date: string | null
  arrival_time: string | null
  confirmation_no: string | null
  cost: number | null
  notes: string | null
  sort_order: number
  created_at: string
  /** Gasto compartido entre split_count personas (ver migración 033) — mismo
   *  significado que en `places` (ExpenseSheet). */
  is_shared: boolean
  split_count: number
  /** De quién es este gasto NO compartido (Ronda O, migración 036) — null =
   *  del dueño del viaje. Mismo significado que en `places`. */
  paid_by: string | null
  /** Ronda S (migración 039) — ids de quienes participan en este gasto
   *  compartido (expense_split_members, parent_type='flight'). undefined/[]
   *  = sin filas → reparto dinámico entre los miembros actuales del viaje
   *  (ver lib/trips/budget.ts). Best-effort: pre-039 queda undefined. */
  split_member_ids?: string[] | null
  /** Ronda S2 (migración 040) — modo de reparto explícito ('personal'|
   *  'group'|'per_person'). null/undefined = legacy, se deriva de is_shared
   *  (ver splitModeOf en lib/trips/budget.ts). */
  split_mode?: 'personal' | 'group' | 'per_person' | null
  /** Ronda S4 (migración 042) — importe tal como se tecleó si era de otra
   *  moneda que la del viaje ("¥ 3.450" → cost guardado ya convertido).
   *  undefined/null = tecleado en la moneda del viaje. Best-effort. */
  amount_original?: number | null
  currency_original?: string | null
}

/** Transports departing on `dayDate` — surfaced inline in that day's itinerary. */
export function getTransportForDay(flights: Flight[], dayDate: string | null): Flight[] {
  if (!dayDate) return []
  return flights.filter(f => f.departure_date === dayDate)
}
