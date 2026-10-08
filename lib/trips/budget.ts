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
  /** Ronda R (R7, migración 039) — ids de quienes participan en este gasto
   *  compartido (expense_split_members). undefined/[] = sin filas → reparto
   *  de siempre (÷split_count entre TODOS, ver shareOf). */
  split_member_ids?: string[] | null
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
  /** Su parte de los gastos compartidos (shareOf sumado). Ronda R (R7,
   *  migración 039): con participantes reales, SOLO cuenta lo de los gastos en
   *  los que este miembro está marcado — puede ser distinto por persona. Sin
   *  filas en expense_split_members (gasto antiguo o pre-039), cae al mismo
   *  cost/split_count para todos, como antes de esta ronda. */
  compartidos: number
  total: number
}

/** Nº de personas entre las que se divide un gasto COMPARTIDO ahora mismo
 *  (Ronda S) — SIEMPRE recalculado, nunca el valor congelado al guardar:
 *  1) con filas reales en expense_split_members, su número (subconjunto
 *     estricto — "Entre algunos"); 2) si no y el viaje tiene 2+ miembros
 *     ACTUALES, `members.length` ("Del grupo" dinámico — un colaborador que
 *     se une o se va recalcula el reparto sin tocar el gasto); 3) legacy
 *     (viaje en solitario o colaborador aún sin aceptar): `split_count` de
 *     siempre, el contador +/- para repartir con gente sin cuenta en Tabi. */
export function effectiveSplitCount(item: Costed, members: BudgetMember[]): number {
  if (item.split_member_ids && item.split_member_ids.length > 0) return item.split_member_ids.length
  if (members.length >= 2) return members.length
  return Math.max(1, item.split_count || 1)
}

/** Parte de un gasto COMPARTIDO que le toca a `memberId` (Ronda R/S). Con
 *  filas reales en expense_split_members ("Entre algunos"): solo si
 *  `memberId` participa, cost/nº de participantes — 0 si no participa. Sin
 *  filas y 2+ miembros ACTUALES ("Del grupo" dinámico, Ronda S): cost/
 *  members.length — 0 si `memberId` es null o ya no es miembro del viaje (se
 *  fue, o nunca lo fue). Sin filas y <2 miembros (legacy: solitario, o el
 *  otro colaborador aún no aceptó): el mismo cost/split_count de siempre,
 *  para cualquiera — compatibilidad explícita con gastos ya existentes. */
export function shareOf(item: Costed, memberId: string | null, members: BudgetMember[]): number {
  if (item.cost == null || !item.is_shared) return 0
  if (item.split_member_ids && item.split_member_ids.length > 0) {
    return memberId != null && item.split_member_ids.includes(memberId)
      ? item.cost / item.split_member_ids.length
      : 0
  }
  if (members.length >= 2) {
    if (memberId == null || !members.some(m => m.id === memberId)) return 0
    return item.cost / members.length
  }
  return item.cost / Math.max(1, item.split_count || 1)
}

/** Mi parte de un gasto para la vista "Mi gasto": si es compartido, shareOf
 *  (N dinámico — participantes reales, si no, miembros actuales del viaje, si
 *  no, split_count legacy); si no, el coste entero SOLO si el gasto es mío —
 *  `paid_by ?? ownerId === viewerId` (Ronda O). Antes se asumía que TODO
 *  gasto no compartido era del viewer (válido en solitario, incorrecto con
 *  colaboradores con gastos propios). */
function mineOf(item: Costed, ownerId: string, viewerId: string | null, members: BudgetMember[]): number {
  if (item.cost == null) return 0
  if (item.is_shared) return shareOf(item, viewerId, members)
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
  /** Ronda S — suma de gastos NO compartidos atribuidos SOLO a mí (paid_by ??
   *  ownerId === viewerId). Ya se calculaba internamente para `myTotal`; se
   *  expone para que BudgetTab muestre "Personal" como lo mío en vista "Mi gasto". */
  myPersonalTotal: number
}

function foldPersonalGroup(
  items: Costed[],
  acc: { personalTotal: number; groupTotal: number; myGroupShare: number },
  /** Ronda R/S — myGroupShare ya no es cost/split_count fijo: con
   *  participantes reales o miembros actuales del viaje, depende de si
   *  viewerId está dentro (shareOf, N dinámico). */
  viewerId: string | null,
  members: BudgetMember[],
) {
  for (const item of items) {
    if (item.cost == null) continue
    if (item.is_shared) {
      acc.groupTotal   += item.cost
      acc.myGroupShare += shareOf(item, viewerId, members)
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
  foldPersonalGroup(allPlaces, acc, viewerId, members)
  foldPersonalGroup(stays, acc, viewerId, members)
  foldPersonalGroup(flights, acc, viewerId, members)
  foldPersonalGroup(bookings, acc, viewerId, members)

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
    byCategoryMine[cat] = (byCategoryMine[cat] ?? 0) + mineOf(item, ownerId, viewerId, members)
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
    for (const p of items[day.id] ?? []) { total += p.cost ?? 0; totalMine += mineOf(p, ownerId, viewerId, members) }
    if (day.date) {
      for (const s of stays)    if (s.check_in_date === day.date)   { total += s.cost ?? 0; totalMine += mineOf(s, ownerId, viewerId, members) }
      for (const f of flights)  if (f.departure_date === day.date)  { total += f.cost ?? 0; totalMine += mineOf(f, ownerId, viewerId, members) }
      for (const b of bookings) if (b.booking_date === day.date)    { total += b.cost ?? 0; totalMine += mineOf(b, ownerId, viewerId, members) }
    }
    byDay.push({ dayId: day.id, total })
    byDayMine.push({ dayId: day.id, total: totalMine })
  }

  // Ronda O/R7 — desglose por persona: "personal" es lo atribuido a CADA
  // miembro (paid_by ?? ownerId === member.id); "compartidos" es shareOf(item,
  // member.id) sumado — con participantes reales (039), DISTINTO por persona
  // (solo cuenta si el miembro está dentro); sin ellos, el mismo cost/
  // split_count de siempre para todos (ver shareOf).
  const porPersona: PersonBudget[] = members.map(m => {
    let personal = 0
    let compartidos = 0
    for (const item of allCosted) {
      if (item.cost == null) continue
      if (item.is_shared) { compartidos += shareOf(item, m.id, members); continue }
      if ((item.paid_by ?? ownerId) === m.id) personal += item.cost
    }
    return { memberId: m.id, personal, compartidos, total: personal + compartidos }
  })

  return { ...acc, totalSpent, myTotal, byCategory, byCategoryMine, byDay, byDayMine, porPersona, myPersonalTotal }
}
