export type TransportType = 'flight' | 'train' | 'bus' | 'shinkansen'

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
}

/** Transports departing on `dayDate` — surfaced inline in that day's itinerary. */
export function getTransportForDay(flights: Flight[], dayDate: string | null): Flight[] {
  if (!dayDate) return []
  return flights.filter(f => f.departure_date === dayDate)
}
