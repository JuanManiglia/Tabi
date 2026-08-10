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
}

/** Transports departing on `dayDate` — surfaced inline in that day's itinerary. */
export function getTransportForDay(flights: Flight[], dayDate: string | null): Flight[] {
  if (!dayDate) return []
  return flights.filter(f => f.departure_date === dayDate)
}
