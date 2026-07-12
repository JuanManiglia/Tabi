'use server'
import { createClient } from '@/lib/supabase/server'

// Ledger de gastos del grupo — ver supabase/migrations/023_expense_ledger.sql.
// Todas las lecturas/escrituras van con cast (sb as any): las tablas del
// ledger no están en los tipos generados todavía.

export type LedgerMember = {
  id: string
  name: string
  avatarUrl: string | null
  isOwner: boolean
}

export type LedgerExpense = {
  id: string
  place_id: string | null
  title: string
  amount: number
  paid_by: string
  participant_ids: string[]
  expense_date: string | null
  created_by: string
  created_at: string
}

export type LedgerSettlement = {
  id: string
  from_user: string
  to_user: string
  amount: number
  created_at: string
}

export type TripLedger = {
  /** false cuando la migración 023 no está aplicada aún (o sin sesión). */
  available: boolean
  me: string | null
  members: LedgerMember[]
  expenses: LedgerExpense[]
  settlements: LedgerSettlement[]
}

const EMPTY: TripLedger = { available: false, me: null, members: [], expenses: [], settlements: [] }

export async function getTripLedger(tripId: string): Promise<TripLedger> {
  const supabase = await createClient()
  const sb = supabase as any
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return EMPTY

  const [{ data: trip }, { data: collabs }, expRes, setRes] = await Promise.all([
    sb.from('trips').select('owner_id').eq('id', tripId).maybeSingle(),
    sb.from('trip_collaborators').select('user_id, email, status').eq('trip_id', tripId),
    sb.from('trip_expenses').select('*').eq('trip_id', tripId).order('created_at', { ascending: false }),
    sb.from('trip_settlements').select('*').eq('trip_id', tripId).order('created_at', { ascending: false }),
  ])
  // Tabla ausente (pre-migración) u otro error de esquema → el cliente muestra el aviso.
  if (expRes.error || setRes.error) return EMPTY

  const expenses    = (expRes.data ?? []) as LedgerExpense[]
  const settlements = (setRes.data ?? []) as LedgerSettlement[]

  // Miembros = owner + colaboradores aceptados + cualquiera que aparezca en el
  // ledger (por si alguien salió del viaje después de pagar algo).
  const emailByUser = new Map<string, string>()
  const ids = new Set<string>()
  if (trip?.owner_id) ids.add(trip.owner_id)
  ids.add(user.id)
  for (const c of (collabs ?? []) as Array<{ user_id: string | null; email: string | null; status: string }>) {
    if (c.status === 'accepted' && c.user_id) {
      ids.add(c.user_id)
      if (c.email) emailByUser.set(c.user_id, c.email)
    }
  }
  for (const e of expenses) { ids.add(e.paid_by); e.participant_ids.forEach(id => ids.add(id)) }
  for (const s of settlements) { ids.add(s.from_user); ids.add(s.to_user) }

  const { data: profiles } = await sb.from('users').select('id, name, avatar_url').in('id', Array.from(ids))
  const profileById = new Map<string, { name: string | null; avatar_url: string | null }>(
    ((profiles ?? []) as Array<{ id: string; name: string | null; avatar_url: string | null }>).map(p => [p.id, p]),
  )

  const members: LedgerMember[] = Array.from(ids).map(id => {
    const p = profileById.get(id)
    const fallback = emailByUser.get(id)?.split('@')[0]
      ?? (id === trip?.owner_id ? 'Organizador' : 'Viajero')
    return {
      id,
      name:      p?.name ?? fallback,
      avatarUrl: p?.avatar_url ?? null,
      isOwner:   id === trip?.owner_id,
    }
  })

  return { available: true, me: user.id, members, expenses, settlements }
}

export async function addTripExpense(input: {
  tripId: string
  title: string
  amount: number
  paidBy: string
  participantIds: string[]
  expenseDate?: string | null
}): Promise<{ ok: boolean }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { ok: false }
  if (!input.title.trim() || !(input.amount > 0) || input.participantIds.length === 0) return { ok: false }

  const { error } = await (supabase as any).from('trip_expenses').insert({
    trip_id:         input.tripId,
    title:           input.title.trim(),
    amount:          Math.round(input.amount * 100) / 100,
    paid_by:         input.paidBy,
    participant_ids: input.participantIds,
    expense_date:    input.expenseDate ?? null,
  })
  return { ok: !error }
}

export async function deleteTripExpense(expenseId: string, tripId: string): Promise<{ ok: boolean }> {
  const supabase = await createClient()
  const { error } = await (supabase as any)
    .from('trip_expenses').delete().eq('id', expenseId).eq('trip_id', tripId)
  return { ok: !error }
}

export async function addTripSettlement(input: {
  tripId: string
  fromUser: string
  toUser: string
  amount: number
}): Promise<{ ok: boolean }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { ok: false }
  if (!(input.amount > 0) || input.fromUser === input.toUser) return { ok: false }

  const { error } = await (supabase as any).from('trip_settlements').insert({
    trip_id:   input.tripId,
    from_user: input.fromUser,
    to_user:   input.toUser,
    amount:    Math.round(input.amount * 100) / 100,
  })
  return { ok: !error }
}

export async function deleteTripSettlement(settlementId: string, tripId: string): Promise<{ ok: boolean }> {
  const supabase = await createClient()
  const { error } = await (supabase as any)
    .from('trip_settlements').delete().eq('id', settlementId).eq('trip_id', tripId)
  return { ok: !error }
}
