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
  /** Ronda O (migración 036) — de quién es este gasto NO compartido. null =
   *  del dueño del viaje (gastos antiguos sin backfill, o creados sin picker). */
  paid_by?: string | null
}

/** Miembro del viaje (dueño o colaborador aceptado) para el desglose por
 *  persona — mismo shape mínimo que necesita la UI (avatar/nombre). */
export interface BudgetMember {
  id: string
  name: string
  avatarUrl: string | null
}

export interface PersonBudget {
  memberId: string
  /** Suma de gastos NO compartidos atribuidos a este miembro (paid_by ?? ownerId === memberId). */
  personal: number
  /** Su parte de los gastos compartidos — mismo cálculo que myGroupShare
   *  (cost/split_count sumado), IDÉNTICO para todos los miembros: el esquema
   *  no guarda QUIÉN participa en cada reparto, solo cuántos (split_count),
   *  así que no hay forma de atribuir un compartido a personas concretas.
   *  Es la mejor aproximación disponible sin cambiar el modelo de datos. */
  compartidos: number
  total: number
}

/** Mi parte de un gasto para la vista "Mi gasto": si es compartido,
 *  cost/split_count (el reparto es igual para todos, independiente de quién
 *  pagó); si no, el coste entero SOLO si el gasto es mío — `paid_by ??
 *  ownerId === viewerId` (Ronda O). Antes se asumía que TODO gasto no
 *  compartido era del viewer (válido en solitario, incorrecto con
 *  colaboradores con gastos propios). */
function mineOf(item: Costed, ownerId: string, viewerId: string | null): number {
  if (item.cost == null) return 0
  if (item.is_shared) return item.cost / Math.max(1, item.split_count || 1)
  return (item.paid_by ?? ownerId) === viewerId ? item.cost : 0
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
  /** Ronda O — desglose por persona (dueño + colaboradores aceptados), mismo orden que `members`. */
  porPersona: PersonBudget[]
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
  /** Ronda O — id del dueño del viaje, fallback de paid_by en gastos sin atribuir. */
  ownerId: string,
  /** Ronda O — dueño + colaboradores aceptados, para el desglose por persona. */
  members: BudgetMember[],
  /** Ronda O — quién está mirando (para "Mi gasto"/myTotal). null sin sesión: nada es "mío". */
  viewerId: string | null,
): BudgetTotals {
  const allPlaces = itinerary.flatMap(d => items[d.id] ?? [])
  const allCosted: Costed[] = [...allPlaces, ...stays, ...flights, ...bookings]

  const acc = { personalTotal: 0, groupTotal: 0, myGroupShare: 0 }
  foldPersonalGroup(allPlaces, acc)
  foldPersonalGroup(stays, acc)
  foldPersonalGroup(flights, acc)
  foldPersonalGroup(bookings, acc)

  const totalSpent = acc.personalTotal + acc.groupTotal
  // Ronda O — "mi" gasto personal ya no es "todo lo no-compartido" (asunción
  // válida solo en solitario): es lo que YO pagué (paid_by ?? ownerId ===
  // viewerId). myGroupShare no cambia — el reparto es igual para cualquiera.
  let myPersonalTotal = 0
  for (const item of allCosted) {
    if (item.cost == null || item.is_shared) continue
    if ((item.paid_by ?? ownerId) === viewerId) myPersonalTotal += item.cost
  }
  const myTotal = myPersonalTotal + acc.myGroupShare

  const byCategory: Record<string, number> = {}
  const byCategoryMine: Record<string, number> = {}
  const addCat = (cat: string, item: Costed) => {
    if (item.cost == null || item.cost <= 0) return
    byCategory[cat]     = (byCategory[cat] ?? 0) + item.cost
    byCategoryMine[cat] = (byCategoryMine[cat] ?? 0) + mineOf(item, ownerId, viewerId)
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
    for (const p of items[day.id] ?? []) { total += p.cost ?? 0; totalMine += mineOf(p, ownerId, viewerId) }
    if (day.date) {
      for (const s of stays)    if (s.check_in_date === day.date)   { total += s.cost ?? 0; totalMine += mineOf(s, ownerId, viewerId) }
      for (const f of flights)  if (f.departure_date === day.date)  { total += f.cost ?? 0; totalMine += mineOf(f, ownerId, viewerId) }
      for (const b of bookings) if (b.booking_date === day.date)    { total += b.cost ?? 0; totalMine += mineOf(b, ownerId, viewerId) }
    }
    byDay.push({ dayId: day.id, total })
    byDayMine.push({ dayId: day.id, total: totalMine })
  }

  // Ronda O — desglose por persona: "personal" es lo atribuido a CADA miembro
  // (paid_by ?? ownerId === member.id); "compartidos" es myGroupShare, el
  // MISMO valor para todos (ver PersonBudget — el esquema no distingue quién
  // participa en cada reparto, solo cuántos).
  const porPersona: PersonBudget[] = members.map(m => {
    let personal = 0
    for (const item of allCosted) {
      if (item.cost == null || item.is_shared) continue
      if ((item.paid_by ?? ownerId) === m.id) personal += item.cost
    }
    return { memberId: m.id, personal, compartidos: acc.myGroupShare, total: personal + acc.myGroupShare }
  })

  return { ...acc, totalSpent, myTotal, byCategory, byCategoryMine, byDay, byDayMine, porPersona }
}
