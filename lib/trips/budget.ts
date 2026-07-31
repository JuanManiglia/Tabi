import { type DayWithPlaces, type Place } from './places'
import { type Accommodation } from './accommodations'
import { type Flight } from './flights'
import { type TripBooking, type BookingKind } from '@/app/actions/bookings'

// Matemática del presupuesto (Ronda G/H2) — antes solo sumaba `places`; ahora
// funde hospedaje, transporte y reservas, cada uno con su propio reparto
// (is_shared/split_count, migración 033) igual que ya tenían los places
// (ExpenseSheet). Módulo puro y sin 'use client'/'use server' para poder
// testearlo en Node sin montar React ni Supabase.

interface Costed {
  cost: number | null
  is_shared: boolean
  split_count: number
}

/** Mi parte de un gasto: si es compartido, cost/split_count; si no, el coste
 *  entero (es todo mío). trips.budget es PERSONAL — este es el número que
 *  cuenta contra él, nunca el coste íntegro del grupo (Ronda H2). */
function mineOf(item: Costed): number {
  if (item.cost == null) return 0
  return item.is_shared ? item.cost / Math.max(1, item.split_count || 1) : item.cost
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
  /** personalTotal + groupTotal — gasto total del viaje (vista "Viaje entero"). */
  totalSpent: number
  /** personalTotal + myGroupShare — lo que yo realmente pago (vista "Mi gasto",
   *  el número que cuenta contra trips.budget — es PERSONAL). */
  myTotal: number
  /** Por categoría (PlaceCategory) — coste ÍNTEGRO sin repartir (vista "Viaje entero"). */
  byCategory: Record<string, number>
  /** Por categoría — SOLO mi parte de cada gasto (vista "Mi gasto"). */
  byCategoryMine: Record<string, number>
  /** Por día del itinerario — coste íntegro (vista "Viaje entero"): places +
   *  estancias que hacen check-in ese día + vuelos/reservas con esa fecha. */
  byDay: Array<{ dayId: string; total: number }>
  /** Por día — mismo emparejamiento, solo mi parte de cada gasto (vista "Mi gasto"). */
  byDayMine: Array<{ dayId: string; total: number }>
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
  const byCategoryMine: Record<string, number> = {}
  const addCat = (cat: string, item: Costed) => {
    if (item.cost == null || item.cost <= 0) return
    byCategory[cat]     = (byCategory[cat] ?? 0) + item.cost
    byCategoryMine[cat] = (byCategoryMine[cat] ?? 0) + mineOf(item)
  }
  for (const p of allPlaces) addCat(p.category, p)
  for (const s of stays)     addCat('hotel', s)
  for (const f of flights)   addCat('transport', f)
  for (const b of bookings)  addCat(BOOKING_CATEGORY[b.kind] ?? 'custom', b)

  // Por día: places (como siempre) + estancias en su check-in y vuelos/
  // reservas cuya fecha coincide con la del día — mismo emparejamiento por
  // fecha que getCheckInForDay/getTransportForDay. Se acumulan las dos
  // magnitudes (íntegra y mi parte) en el mismo recorrido.
  const byDay: Array<{ dayId: string; total: number }> = []
  const byDayMine: Array<{ dayId: string; total: number }> = []
  for (const day of itinerary) {
    let total = 0, totalMine = 0
    for (const p of items[day.id] ?? []) { total += p.cost ?? 0; totalMine += mineOf(p) }
    if (day.date) {
      for (const s of stays)    if (s.check_in_date === day.date)   { total += s.cost ?? 0; totalMine += mineOf(s) }
      for (const f of flights)  if (f.departure_date === day.date)  { total += f.cost ?? 0; totalMine += mineOf(f) }
      for (const b of bookings) if (b.booking_date === day.date)    { total += b.cost ?? 0; totalMine += mineOf(b) }
    }
    byDay.push({ dayId: day.id, total })
    byDayMine.push({ dayId: day.id, total: totalMine })
  }

  return { ...acc, totalSpent, myTotal, byCategory, byCategoryMine, byDay, byDayMine }
}
