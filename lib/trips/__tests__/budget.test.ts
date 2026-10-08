import { describe, it, expect } from 'vitest'
import { computeBudgetTotals, effectiveSplitCount, shareOf, splitModeOf, groupCostOf, type BudgetMember } from '../budget'
import { type Place, type DayWithPlaces } from '../places'
import { type Flight } from '../flights'
import { type TripBooking } from '@/app/actions/bookings'

// Ronda O — gastos personales por colaborador (migración 036: paid_by en las
// 4 tablas + trip_member_budgets). Estos tests cubren la atribución nueva
// (myTotal/porPersona) sin tocar Supabase — computeBudgetTotals es puro.

const OWNER_ID = 'owner-1'
const BOB_ID   = 'bob-2'
const CARLA_ID = 'carla-3'

function makePlace(overrides: Partial<Place> = {}): Place {
  return {
    id: 'p1', trip_id: 't1', trip_day_id: 'd1', title: 'Place', category: 'food',
    notes: null, address: null, lat: null, lng: null, google_place_id: null, photo_url: null,
    start_time: null, end_time: null, duration_min: null, duration_source: null,
    cost: null, is_shared: false, split_count: 1, segment_note: null, sort_order: 0,
    starred: false, next_mode: null, paid_by: null,
    ...overrides,
  }
}

function makeDay(id: string, places: Place[]): DayWithPlaces {
  return { id, trip_id: 't1', day_number: 1, date: null, title: null, day_end_min: null, day_start_min: null, places }
}

function makeFlight(overrides: Partial<Flight> = {}): Flight {
  return {
    id: 'f1', trip_id: 't1', transport_type: 'flight',
    airline: null, flight_number: null,
    departure_airport: null, departure_city: null, departure_date: null, departure_time: null,
    arrival_airport: null, arrival_city: null, arrival_date: null, arrival_time: null,
    confirmation_no: null, cost: null, notes: null, sort_order: 0, created_at: '',
    is_shared: false, split_count: 1, paid_by: null,
    ...overrides,
  }
}

function makeBooking(overrides: Partial<TripBooking> = {}): TripBooking {
  return {
    id: 'b1', trip_id: 't1', kind: 'car', title: 'Coche', booking_date: null, booking_time: null,
    end_date: null, location: null, confirmation_no: null, cost: null, notes: null,
    is_shared: false, split_count: 1, paid_by: null,
    ...overrides,
  }
}

const MEMBERS: BudgetMember[] = [
  { id: OWNER_ID, name: 'Ana', avatarUrl: null },
  { id: BOB_ID,   name: 'Bob', avatarUrl: null },
]

const MEMBERS_3: BudgetMember[] = [
  ...MEMBERS,
  { id: CARLA_ID, name: 'Carla', avatarUrl: null },
]

describe('computeBudgetTotals — Ronda O, atribución por persona', () => {
  it('viaje en solitario: myTotal se comporta igual que antes (paid_by null cuenta al único miembro)', () => {
    const items = { d1: [makePlace({ id: 'p1', cost: 40, paid_by: null })] }
    const day   = makeDay('d1', items.d1)
    const totals = computeBudgetTotals([day], items, [], [], [], OWNER_ID, [MEMBERS[0]], OWNER_ID)
    expect(totals.myTotal).toBe(40)
    expect(totals.personalTotal).toBe(40) // el total grupal (sin atribuir) no cambia
  })

  it('gasto personal de Bob (paid_by=Bob) NO cuenta en el myTotal del dueño', () => {
    const items = {
      d1: [
        makePlace({ id: 'p1', cost: 40, paid_by: null }),   // del dueño (fallback)
        makePlace({ id: 'p2', cost: 25, paid_by: BOB_ID }), // de Bob
      ],
    }
    const day = makeDay('d1', items.d1)

    const ownerTotals = computeBudgetTotals([day], items, [], [], [], OWNER_ID, MEMBERS, OWNER_ID)
    expect(ownerTotals.myTotal).toBe(40) // solo lo suyo, no lo de Bob

    const bobTotals = computeBudgetTotals([day], items, [], [], [], OWNER_ID, MEMBERS, BOB_ID)
    expect(bobTotals.myTotal).toBe(25) // solo lo suyo, no lo del dueño

    // El total grupal (vista "Viaje entero") es independiente de quién pagó.
    expect(ownerTotals.personalTotal).toBe(65)
    expect(bobTotals.personalTotal).toBe(65)
  })

  it('gasto compartido: myGroupShare y "compartidos" por persona son el mismo valor para todos (sin lista de participantes, reparto por N dinámico = members.length)', () => {
    const items = { d1: [makePlace({ id: 'p1', cost: 100, is_shared: true, split_count: 2, paid_by: null })] }
    const day = makeDay('d1', items.d1)
    const totals = computeBudgetTotals([day], items, [], [], [], OWNER_ID, MEMBERS, OWNER_ID)

    // Ronda S — ÷N dinámico (members.length = 2), no ÷split_count guardado
    // (aquí coinciden porque hay 2 miembros, ver describe de abajo para 3).
    expect(totals.myGroupShare).toBe(50)
    expect(totals.groupTotal).toBe(100)
    const ana = totals.porPersona.find(p => p.memberId === OWNER_ID)!
    const bob = totals.porPersona.find(p => p.memberId === BOB_ID)!
    expect(ana.compartidos).toBe(50)
    expect(bob.compartidos).toBe(50) // idéntico — mismo reparto dinámico para todos
  })

  it('porPersona: personal se atribuye correctamente y total = personal + compartidos', () => {
    const items = {
      d1: [
        makePlace({ id: 'p1', cost: 40, paid_by: null }),                          // dueño
        makePlace({ id: 'p2', cost: 25, paid_by: BOB_ID }),                        // Bob
        makePlace({ id: 'p3', cost: 100, is_shared: true, split_count: 2, paid_by: null }), // compartido
      ],
    }
    const day = makeDay('d1', items.d1)
    const totals = computeBudgetTotals([day], items, [], [], [], OWNER_ID, MEMBERS, OWNER_ID)

    const ana = totals.porPersona.find(p => p.memberId === OWNER_ID)!
    const bob = totals.porPersona.find(p => p.memberId === BOB_ID)!
    expect(ana.personal).toBe(40)
    expect(bob.personal).toBe(25)
    expect(ana.total).toBe(40 + 50)
    expect(bob.total).toBe(25 + 50)
  })

  it('sin sesión (viewerId null): nada cuenta como "mío"', () => {
    const items = { d1: [makePlace({ id: 'p1', cost: 40, paid_by: null })] }
    const day = makeDay('d1', items.d1)
    const totals = computeBudgetTotals([day], items, [], [], [], OWNER_ID, MEMBERS, null)
    expect(totals.myTotal).toBe(0)
  })

  it('paid_by explícito al dueño equivale a paid_by null (mismo fallback)', () => {
    const items = {
      d1: [
        makePlace({ id: 'p1', cost: 10, paid_by: OWNER_ID }),
        makePlace({ id: 'p2', cost: 15, paid_by: null }),
      ],
    }
    const day = makeDay('d1', items.d1)
    const totals = computeBudgetTotals([day], items, [], [], [], OWNER_ID, MEMBERS, OWNER_ID)
    expect(totals.myTotal).toBe(25)
  })
})

describe('computeBudgetTotals — Ronda R (R7), reparto por participantes (migración 039)', () => {
  it('con split_member_ids: solo cuenta para quien participa, 0 para quien no', () => {
    const items = {
      d1: [makePlace({ id: 'p1', cost: 100, is_shared: true, split_count: 2, paid_by: null, split_member_ids: [OWNER_ID] })],
    }
    const day = makeDay('d1', items.d1)

    const ownerTotals = computeBudgetTotals([day], items, [], [], [], OWNER_ID, MEMBERS, OWNER_ID)
    expect(ownerTotals.myGroupShare).toBe(100) // único participante → se lo lleva entero

    const bobTotals = computeBudgetTotals([day], items, [], [], [], OWNER_ID, MEMBERS, BOB_ID)
    expect(bobTotals.myGroupShare).toBe(0) // Bob no está en split_member_ids

    // groupTotal (vista "Viaje entero") no cambia — sigue siendo el coste íntegro.
    expect(ownerTotals.groupTotal).toBe(100)
  })

  it('porPersona.compartidos difiere por miembro cuando hay participantes reales', () => {
    const items = {
      d1: [makePlace({ id: 'p1', cost: 90, is_shared: true, split_count: 3, paid_by: null, split_member_ids: [OWNER_ID, BOB_ID] })],
    }
    const day = makeDay('d1', items.d1)
    const totals = computeBudgetTotals([day], items, [], [], [], OWNER_ID, MEMBERS, OWNER_ID)

    const ana = totals.porPersona.find(p => p.memberId === OWNER_ID)!
    const bob = totals.porPersona.find(p => p.memberId === BOB_ID)!
    expect(ana.compartidos).toBe(45) // 90 / 2 participantes marcados (no split_count=3)
    expect(bob.compartidos).toBe(45)
  })

  it('split_member_ids vacío o ausente: comportamiento actual (todos, vía reparto dinámico) — compatibilidad', () => {
    const withEmptyArray = { d1: [makePlace({ id: 'p1', cost: 100, is_shared: true, split_count: 2, paid_by: null, split_member_ids: [] })] }
    const day1 = makeDay('d1', withEmptyArray.d1)
    const totals1 = computeBudgetTotals([day1], withEmptyArray, [], [], [], OWNER_ID, MEMBERS, OWNER_ID)
    expect(totals1.myGroupShare).toBe(50) // sin filas: ÷members.length (2), no 0

    const withoutField = { d1: [makePlace({ id: 'p1', cost: 100, is_shared: true, split_count: 2, paid_by: null })] }
    const day2 = makeDay('d1', withoutField.d1)
    const totals2 = computeBudgetTotals([day2], withoutField, [], [], [], OWNER_ID, MEMBERS, OWNER_ID)
    expect(totals2.myGroupShare).toBe(50)
  })
})

describe('computeBudgetTotals — Ronda S, reparto dinámico por N miembros actuales (sin participantes)', () => {
  it('gasto del grupo guardado con split_count 2 pero 3 miembros actuales: se reparte ÷3, no ÷split_count', () => {
    const items = { d1: [makePlace({ id: 'p1', cost: 90, is_shared: true, split_count: 2, paid_by: null })] }
    const day = makeDay('d1', items.d1)
    const totals = computeBudgetTotals([day], items, [], [], [], OWNER_ID, MEMBERS_3, OWNER_ID)
    expect(totals.myGroupShare).toBe(30) // 90/3, no 90/2 (split_count guardado ya no manda)
    const carla = totals.porPersona.find(p => p.memberId === CARLA_ID)!
    expect(carla.compartidos).toBe(30)
  })

  it('un gasto guardado ÷2 pasa a ÷3 al entrar un tercer miembro, SIN tocar el gasto', () => {
    const place = makePlace({ id: 'p1', cost: 90, is_shared: true, split_count: 2, paid_by: null })
    const items = { d1: [place] }
    const day = makeDay('d1', items.d1)

    const with2 = computeBudgetTotals([day], items, [], [], [], OWNER_ID, MEMBERS, OWNER_ID)
    expect(with2.myGroupShare).toBe(45) // 90/2 — solo 2 miembros todavía

    const with3 = computeBudgetTotals([day], items, [], [], [], OWNER_ID, MEMBERS_3, OWNER_ID)
    expect(with3.myGroupShare).toBe(30) // mismo `place`, el mismo split_count:2 — ahora ÷3
  })

  it('viaje en solitario (members.length 1): el gasto del grupo cae al split_count de siempre (legacy)', () => {
    const items = { d1: [makePlace({ id: 'p1', cost: 50, is_shared: true, split_count: 2, paid_by: null })] }
    const day = makeDay('d1', items.d1)
    const totals = computeBudgetTotals([day], items, [], [], [], OWNER_ID, [MEMBERS[0]], OWNER_ID)
    expect(totals.myGroupShare).toBe(25) // 50/2 — con <2 miembros manda split_count
  })

  it('con participantes reales (subconjunto estricto): el reparto NO cambia al crecer members', () => {
    const items = {
      d1: [makePlace({ id: 'p1', cost: 90, is_shared: true, split_count: 3, paid_by: null, split_member_ids: [OWNER_ID, BOB_ID] })],
    }
    const day = makeDay('d1', items.d1)
    const with2 = computeBudgetTotals([day], items, [], [], [], OWNER_ID, MEMBERS, OWNER_ID)
    const with3 = computeBudgetTotals([day], items, [], [], [], OWNER_ID, MEMBERS_3, OWNER_ID)
    expect(with2.myGroupShare).toBe(45) // 90 / 2 participantes marcados
    expect(with3.myGroupShare).toBe(45) // Carla entra al viaje pero no al reparto — sigue ÷2
    const carla = with3.porPersona.find(p => p.memberId === CARLA_ID)!
    expect(carla.compartidos).toBe(0) // no participa — 0, no una porción de los 3 "miembros"
  })

  it('effectiveSplitCount: participantes reales > miembros actuales > split_count legacy', () => {
    const withParticipants = makePlace({ cost: 90, is_shared: true, split_count: 5, split_member_ids: [OWNER_ID, BOB_ID] })
    expect(effectiveSplitCount(withParticipants, MEMBERS_3)).toBe(2) // el subconjunto manda sobre members.length y split_count

    const dynamicGroup = makePlace({ cost: 90, is_shared: true, split_count: 2 })
    expect(effectiveSplitCount(dynamicGroup, MEMBERS_3)).toBe(3) // sin filas, members.length (3) manda sobre split_count (2)

    const legacySolo = makePlace({ cost: 90, is_shared: true, split_count: 2 })
    expect(effectiveSplitCount(legacySolo, [MEMBERS[0]])).toBe(2) // <2 miembros — cae a split_count

    // shareOf exportado — mismo criterio, para quien calcula directamente la parte de alguien.
    expect(shareOf(dynamicGroup, OWNER_ID, MEMBERS_3)).toBe(30)
    expect(shareOf(dynamicGroup, 'alguien-que-ya-no-esta', MEMBERS_3)).toBe(0)
  })

  it('myPersonalTotal solo suma mis gastos personales, no los de otros ni los compartidos', () => {
    const items = {
      d1: [
        makePlace({ id: 'p1', cost: 40, paid_by: null }),                                    // dueño
        makePlace({ id: 'p2', cost: 25, paid_by: BOB_ID }),                                   // Bob
        makePlace({ id: 'p3', cost: 100, is_shared: true, split_count: 2, paid_by: null }),   // compartido
      ],
    }
    const day = makeDay('d1', items.d1)

    const ownerTotals = computeBudgetTotals([day], items, [], [], [], OWNER_ID, MEMBERS, OWNER_ID)
    expect(ownerTotals.myPersonalTotal).toBe(40)
    expect(ownerTotals.myTotal).toBe(40 + 50) // myPersonalTotal + myGroupShare

    const bobTotals = computeBudgetTotals([day], items, [], [], [], OWNER_ID, MEMBERS, BOB_ID)
    expect(bobTotals.myPersonalTotal).toBe(25)
  })
})

describe('computeBudgetTotals — Ronda S2, modo "Por persona" (migración 040)', () => {
  it('splitModeOf: NULL+is_shared false → personal; NULL+true → group; explícito → el que sea', () => {
    expect(splitModeOf({ cost: 10, is_shared: false, split_count: 1 })).toBe('personal')
    expect(splitModeOf({ cost: 10, is_shared: true,  split_count: 2 })).toBe('group')
    expect(splitModeOf({ cost: 10, is_shared: true,  split_count: 1, split_mode: 'per_person' })).toBe('per_person')
    // split_mode manda sobre is_shared si por lo que sea discreparan (no debería pasar en datos reales).
    expect(splitModeOf({ cost: 10, is_shared: true, split_count: 1, split_mode: 'personal' })).toBe('personal')
  })

  it('vuelo 910 per_person sin filas, 3 miembros: cada uno suma el entero, groupTotal = cost × 3', () => {
    const items = { d1: [makePlace({ id: 'p1', cost: 910, is_shared: true, split_mode: 'per_person', category: 'transport', paid_by: null })] }
    const day = makeDay('d1', items.d1)
    const totals = computeBudgetTotals([day], items, [], [], [], OWNER_ID, MEMBERS_3, OWNER_ID)

    expect(totals.groupTotal).toBe(2730) // 910 × 3 participantes, no 910 a secas
    expect(totals.myGroupShare).toBe(910) // Ana se lleva el importe entero, no 910/3
    for (const id of [OWNER_ID, BOB_ID, CARLA_ID]) {
      expect(totals.porPersona.find(p => p.memberId === id)!.compartidos).toBe(910)
    }
    expect(totals.byCategory.transport).toBe(2730)
    expect(totals.byCategoryMine.transport).toBe(910)
    expect(groupCostOf({ cost: 910, is_shared: true, split_count: 1, split_mode: 'per_person' }, MEMBERS_3)).toBe(2730)
  })

  it('per_person con subconjunto [owner, bob] de 3: carla no participa (0), groupTotal solo cuenta a los marcados', () => {
    const items = {
      d1: [makePlace({ id: 'p1', cost: 910, is_shared: true, split_mode: 'per_person', split_member_ids: [OWNER_ID, BOB_ID] })],
    }
    const day = makeDay('d1', items.d1)
    const totals = computeBudgetTotals([day], items, [], [], [], OWNER_ID, MEMBERS_3, OWNER_ID)

    expect(totals.groupTotal).toBe(1820) // 910 × 2 participantes marcados, no × 3 miembros del viaje
    const carla = totals.porPersona.find(p => p.memberId === CARLA_ID)!
    expect(carla.compartidos).toBe(0)
    expect(totals.porPersona.find(p => p.memberId === BOB_ID)!.compartidos).toBe(910)
  })

  it('per_person legacy en solitario (members.length 1, split_count 2): cae a split_count como cantidad anónima', () => {
    const items = { d1: [makePlace({ id: 'p1', cost: 910, is_shared: true, split_mode: 'per_person', split_count: 2 })] }
    const day = makeDay('d1', items.d1)
    const totals = computeBudgetTotals([day], items, [], [], [], OWNER_ID, [MEMBERS[0]], OWNER_ID)

    expect(totals.groupTotal).toBe(1820) // 910 × 2 (split_count, única cantidad conocida en solitario)
    expect(totals.myGroupShare).toBe(910) // el único miembro real se lleva el importe entero, no una fracción
  })

  it('mezcla group + per_person: cada uno paga su ÷N del hotel más el entero del vuelo', () => {
    const items = {
      d1: [
        makePlace({ id: 'hotel', cost: 900, is_shared: true, split_mode: 'group' }),
        makePlace({ id: 'vuelo', cost: 910, is_shared: true, split_mode: 'per_person' }),
      ],
    }
    const day = makeDay('d1', items.d1)
    const totals = computeBudgetTotals([day], items, [], [], [], OWNER_ID, MEMBERS_3, OWNER_ID)

    expect(totals.groupTotal).toBe(900 + 2730) // hotel íntegro + vuelo × 3 participantes
    expect(totals.totalSpent).toBe(900 + 2730)
    for (const id of [OWNER_ID, BOB_ID, CARLA_ID]) {
      const p = totals.porPersona.find(pp => pp.memberId === id)!
      expect(p.compartidos).toBe(300 + 910) // 900/3 del hotel + 910 entero del vuelo
      expect(p.total).toBe(1210)
    }
  })

  it('byTransportType desglosa el presupuesto de Transporte por tipo (vuelos + shinkansen + ferry + coche de alquiler)', () => {
    const flights: Flight[] = [
      makeFlight({ id: 'vuelo', transport_type: 'flight', cost: 910, is_shared: true, split_mode: 'per_person' }),           // × 3 = 2.730
      makeFlight({ id: 'tren', transport_type: 'shinkansen', cost: 120, is_shared: true, split_mode: 'per_person', split_member_ids: [OWNER_ID, BOB_ID] }), // × 2 = 240
      makeFlight({ id: 'barco', transport_type: 'ferry', cost: 15, is_shared: true, split_mode: 'per_person' }),             // × 3 = 45
    ]
    const bookings: TripBooking[] = [
      makeBooking({ id: 'coche', kind: 'car', cost: 300, is_shared: true, split_mode: 'group' }),                           // ÷3
    ]
    const day = makeDay('d1', [])
    const totals = computeBudgetTotals([day], { d1: [] }, [], flights, bookings, OWNER_ID, MEMBERS_3, OWNER_ID)

    expect(totals.byTransportType).toEqual({ flight: 2730, train: 0, shinkansen: 240, bus: 0, ferry: 45, car: 300 })
    expect(totals.byTransportTypeMine).toEqual({ flight: 910, train: 0, shinkansen: 120, bus: 0, ferry: 15, car: 100 })
  })
})
