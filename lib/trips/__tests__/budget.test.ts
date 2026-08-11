import { describe, it, expect } from 'vitest'
import { computeBudgetTotals, type BudgetMember } from '../budget'
import { type Place, type DayWithPlaces } from '../places'

// Ronda O — gastos personales por colaborador (migración 036: paid_by en las
// 4 tablas + trip_member_budgets). Estos tests cubren la atribución nueva
// (myTotal/porPersona) sin tocar Supabase — computeBudgetTotals es puro.

const OWNER_ID = 'owner-1'
const BOB_ID   = 'bob-2'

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

const MEMBERS: BudgetMember[] = [
  { id: OWNER_ID, name: 'Ana', avatarUrl: null },
  { id: BOB_ID,   name: 'Bob', avatarUrl: null },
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

  it('gasto compartido: myGroupShare y "compartidos" por persona son el mismo valor para todos (sin lista de participantes en el esquema)', () => {
    const items = { d1: [makePlace({ id: 'p1', cost: 100, is_shared: true, split_count: 2, paid_by: null })] }
    const day = makeDay('d1', items.d1)
    const totals = computeBudgetTotals([day], items, [], [], [], OWNER_ID, MEMBERS, OWNER_ID)

    expect(totals.myGroupShare).toBe(50)
    expect(totals.groupTotal).toBe(100)
    const ana = totals.porPersona.find(p => p.memberId === OWNER_ID)!
    const bob = totals.porPersona.find(p => p.memberId === BOB_ID)!
    expect(ana.compartidos).toBe(50)
    expect(bob.compartidos).toBe(50) // idéntico — misma limitación que myGroupShare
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

  it('split_member_ids vacío o ausente: comportamiento actual (todos, vía split_count) — compatibilidad', () => {
    const withEmptyArray = { d1: [makePlace({ id: 'p1', cost: 100, is_shared: true, split_count: 2, paid_by: null, split_member_ids: [] })] }
    const day1 = makeDay('d1', withEmptyArray.d1)
    const totals1 = computeBudgetTotals([day1], withEmptyArray, [], [], [], OWNER_ID, MEMBERS, OWNER_ID)
    expect(totals1.myGroupShare).toBe(50) // legacy: cost/split_count, no 0

    const withoutField = { d1: [makePlace({ id: 'p1', cost: 100, is_shared: true, split_count: 2, paid_by: null })] }
    const day2 = makeDay('d1', withoutField.d1)
    const totals2 = computeBudgetTotals([day2], withoutField, [], [], [], OWNER_ID, MEMBERS, OWNER_ID)
    expect(totals2.myGroupShare).toBe(50)
  })
})
