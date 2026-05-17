export interface Flight {
  id: string
  trip_id: string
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
}
