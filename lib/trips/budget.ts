import { type DayWithPlaces, type Place } from './places'
import { type Accommodation } from './accommodations'
import { type Flight } from './flights'
import { type TripBooking, type BookingKind } from '@/app/actions/bookings'

// Matemática del presupuesto (Ronda G) — antes solo sumaba `places`; ahora
// funde hospedaje, transporte y reservas, cada uno con su propio reparto
// (is_shared/split_count, migración 033) igual que ya tenían los places
// (ExpenseSheet). Módulo puro y sin 'use client'/'use server' para poder
// testearlo en Node sin montar React ni Supabase.

interface Costed {
  cost: number | null
  is_shared: boolean
  split_count: number
}

/** Bucket de categoría (CATEGORY_CONFIG) al que se funde cada tipo de reserva. */
const BOOKING_CATEGORY: Record<BookingKind, string> = {
  car:        'transport',
  restaurant: 'food',
  tour:       'attraction',
  ticket:     'attraction',
  other:      'custom',
}

export interface BudgetTotals {
  /** Suma de gastos NO compartidos (places + stays + flights + bookings). */
  personalTotal: number
  /** Suma COMPLETA de gastos compartidos (lo que paga el grupo entero). */
  groupTotal: number
  /** Mi parte de los gastos compartidos (cost / split_count de cada uno). */
  myGroupShare: number
  /** personalTotal + groupTotal — gasto total del viaje. */
  totalSpent: number
  /** personalTotal + myGroupShare — lo que yo realmente pago. */
  myTotal: number
  /** Por categoría (PlaceCategory) — coste íntegro sin repartir, mismo
   *  criterio que ya tenía el desglose de places: distribución del gasto
   *  total del grupo, no "mi parte". */
  byCategory: Record<string, number>
  /** Por día del itinerario — places + estancias que hacen check-in ese día +
   *  vuelos/reservas con esa fecha. */
  byDay: Array<{ dayId: string; total: number }>
}

function foldPersonalGroup(items: Costed[], acc: { personalTotal: number; groupTotal: number; myGroupShare: number }) {
  for (const item of items) {
    if (item.cost == null) continue
    if (item.is_shared) {
      acc.groupTotal   += item.cost
      acc.myGroupShare += item.cost / Math.max(1, item.split_count || 1)
    } else {
      acc.personalTotal += item.cost
    }
  }
}

export function computeBudgetTotals(
  itinerary: DayWithPlaces[],
  items: Record<string, Place[]>,
  stays: Accommodation[],
  flights: Flight[],
  bookings: TripBooking[],
): BudgetTotals {
  const allPlaces = itinerary.flatMap(d => items[d.id] ?? [])

  const acc = { personalTotal: 0, groupTotal: 0, myGroupShare: 0 }
  foldPersonalGroup(allPlaces, acc)
  foldPersonalGroup(stays, acc)
  foldPersonalGroup(flights, acc)
  foldPersonalGroup(bookings, acc)

  const totalSpent = acc.personalTotal + acc.groupTotal
  const myTotal    = acc.personalTotal + acc.myGroupShare

  const byCategory: Record<string, number> = {}
  const addCat = (cat: string, cost: number | null) => {
    if (cost == null || cost <= 0) return
    byCategory[cat] = (byCategory[cat] ?? 0) + cost
  }
  for (const p of allPlaces) addCat(p.category, p.cost)
  for (const s of stays)     addCat('hotel', s.cost)
  for (const f of flights)   addCat('transport', f.cost)
  for (const b of bookings)  addCat(BOOKING_CATEGORY[b.kind] ?? 'custom', b.cost)

  // Por día: places (como siempre) + estancias en su check-in y vuelos/
  // reservas cuya fecha coincide con la del día — mismo emparejamiento por
  // fecha que getCheckInForDay/getTransportForDay.
  const byDay = itinerary.map(day => {
    let total = (items[day.id] ?? []).reduce((s, p) => s + (p.cost ?? 0), 0)
    if (day.date) {
      for (const s of stays)    if (s.check_in_date === day.date) total += s.cost ?? 0
      for (const f of flights)  if (f.departure_date === day.date) total += f.cost ?? 0
      for (const b of bookings) if (b.booking_date === day.date) total += b.cost ?? 0
    }
    return { dayId: day.id, total }
  })

  return { ...acc, totalSpent, myTotal, byCategory, byDay }
}
