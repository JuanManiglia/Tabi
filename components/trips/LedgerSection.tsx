'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowRight, Check, Plus, Receipt, Trash2, Users } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { useCurrency, currencySymbol } from '@/lib/context/CurrencyContext'
import {
  getTripLedger, addTripExpense, deleteTripExpense, addTripSettlement, deleteTripSettlement,
  type TripLedger, type LedgerMember,
} from '@/app/actions/expenses'
import { computeNets, simplifyDebts, type Transfer } from '@/lib/trips/ledgerMath'
import { track } from '@/lib/analytics'

// Saldos del grupo (estilo Splitwise): quién pagó qué → neto por persona →
// transferencias sugeridas → "marcar pagado" (liquidación). Se calcula todo en
// el cliente a partir del ledger; el tab Presupuesto sigue mostrando el PLAN.

const fmt2 = (n: number) =>
  new Intl.NumberFormat('es-ES', { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(n)

export function LedgerSection({ tripId, canEdit }: { tripId: string; canEdit: boolean }) {
  const currency = useCurrency()
  const symbol   = currencySymbol(currency)

  const [ledger,  setLedger]  = useState<TripLedger | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy,    setBusy]    = useState(false)
  const [adding,  setAdding]  = useState(false)

  // Add-expense form
  const [title,  setTitle]  = useState('')
  const [amount, setAmount] = useState('')
  const [paidBy, setPaidBy] = useState('')
  const [participants, setParticipants] = useState<Set<string>>(new Set())

  const reload = useCallback(async () => {
    try { setLedger(await getTripLedger(tripId)) }
    catch { setLedger(null) }
    finally { setLoading(false) }
  }, [tripId])

  useEffect(() => { reload() }, [reload])

  const memberById = useMemo(() => {
    const m = new Map<string, LedgerMember>()
    ledger?.members.forEach(x => m.set(x.id, x))
    return m
  }, [ledger])

  const nameOf = useCallback((id: string) => {
    if (id === ledger?.me) return 'Tú'
    return memberById.get(id)?.name ?? 'Viajero'
  }, [ledger, memberById])

  const nets      = useMemo(() => (ledger ? computeNets(ledger.expenses, ledger.settlements) : new Map<string, number>()), [ledger])
  const transfers = useMemo(() => simplifyDebts(nets), [nets])

  if (loading) return null
  if (!ledger) return null

  if (!ledger.available) {
    return (
      <div className="bg-surface rounded-2xl border border-dashed border-ink/[0.12] p-5">
        <p className="text-sm font-semibold text-ink">Saldos del grupo</p>
        <p className="text-xs text-ink-muted mt-1">
          Esta función necesita la migración <span className="font-mono">023_expense_ledger.sql</span> en Supabase.
        </p>
      </div>
    )
  }

  const soloTrip = ledger.members.length < 2
  if (soloTrip && ledger.expenses.length === 0) {
    return (
      <div className="bg-surface rounded-2xl border border-ink/[0.06] shadow-card p-5 flex items-start gap-3">
        <div className="w-8 h-8 rounded-xl bg-surface-subtle flex items-center justify-center flex-shrink-0">
          <Users size={15} className="text-ink-faint" />
        </div>
        <div>
          <p className="text-sm font-semibold text-ink">Saldos del grupo</p>
          <p className="text-xs text-ink-muted mt-0.5 text-balance">
            Invita a colaboradores en la sección <span className="font-semibold">Gente</span> y registra aquí quién pagó cada cosa: Tabi calcula quién debe cuánto a quién.
          </p>
        </div>
      </div>
    )
  }

  const openAddForm = () => {
    setTitle('')
    setAmount('')
    setPaidBy(ledger.me ?? ledger.members[0]?.id ?? '')
    setParticipants(new Set(ledger.members.map(m => m.id)))
    setAdding(true)
  }

  const toggleParticipant = (id: string) =>
    setParticipants(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id); else next.add(id)
      return next
    })

  const submitExpense = async () => {
    const value = parseFloat(amount)
    if (!title.trim() || !(value > 0) || participants.size === 0) {
      toast.error('Completa título, importe y al menos un participante')
      return
    }
    setBusy(true)
    const { ok } = await addTripExpense({
      tripId, title, amount: value, paidBy,
      participantIds: Array.from(participants),
    })
    setBusy(false)
    if (!ok) { toast.error('No se pudo guardar el gasto'); return }
    setAdding(false)
    track('ledger_expense_added', { participants: participants.size })
    toast.success('Gasto registrado')
    reload()
  }

  const settle = async (t: Transfer) => {
    setBusy(true)
    const { ok } = await addTripSettlement({ tripId, fromUser: t.from, toUser: t.to, amount: t.amount })
    setBusy(false)
    if (!ok) { toast.error('No se pudo registrar el pago'); return }
    track('ledger_settled')
    toast.success('Pago registrado')
    reload()
  }

  const removeExpense = async (id: string) => {
    const { ok } = await deleteTripExpense(id, tripId)
    if (!ok) { toast.error('No se pudo eliminar'); return }
    reload()
  }

  const removeSettlement = async (id: string) => {
    const { ok } = await deleteTripSettlement(id, tripId)
    if (!ok) { toast.error('No se pudo eliminar'); return }
    reload()
  }

  return (
    <div className="space-y-4">
      {/* ── Saldos ─────────────────────────────────────────────────────── */}
      <div className="bg-surface rounded-2xl border border-ink/[0.06] shadow-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold text-ink">Saldos del grupo</p>
          {canEdit && (
            <button
              onClick={openAddForm}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-brand-400 text-white text-xs font-semibold rounded-lg hover:bg-brand-500 transition-colors"
            >
              <Plus size={13} />
              Añadir gasto
            </button>
          )}
        </div>

        {/* Add-expense form */}
        {canEdit && adding && (
          <div className="bg-surface-subtle rounded-xl p-4 space-y-3">
            <div className="flex gap-2">
              <input
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="Cena, taxi, entradas…"
                autoFocus
                className="flex-1 px-3 py-2 text-sm bg-surface border border-ink/[0.08] rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-400/30 text-ink placeholder:text-ink-faint"
              />
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={amount}
                onChange={e => setAmount(e.target.value)}
                placeholder={`0 ${symbol}`}
                className="w-28 px-3 py-2 text-sm bg-surface border border-ink/[0.08] rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-400/30 text-ink placeholder:text-ink-faint tabular-nums"
              />
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-medium text-ink-faint">Pagó</span>
              <select
                value={paidBy}
                onChange={e => setPaidBy(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-semibold bg-surface border border-ink/[0.08] rounded-lg focus:outline-none text-ink"
              >
                {ledger.members.map(m => (
                  <option key={m.id} value={m.id}>{m.id === ledger.me ? 'Tú' : m.name}</option>
                ))}
              </select>
              <span className="text-[11px] font-medium text-ink-faint ml-2">entre</span>
              <div className="flex gap-1.5 flex-wrap">
                {ledger.members.map(m => {
                  const on = participants.has(m.id)
                  return (
                    <button
                      key={m.id}
                      onClick={() => toggleParticipant(m.id)}
                      className={cn(
                        'px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors',
                        on ? 'bg-brand-400 text-white border-brand-400' : 'bg-surface text-ink-muted border-ink/[0.08]',
                      )}
                    >
                      {m.id === ledger.me ? 'Tú' : m.name}
                    </button>
                  )
                })}
              </div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={submitExpense}
                disabled={busy}
                className="flex items-center gap-1.5 px-4 py-2 bg-brand-400 text-white text-xs font-semibold rounded-xl hover:bg-brand-500 transition-colors disabled:opacity-50"
              >
                <Check size={13} />Guardar
              </button>
              <button
                onClick={() => setAdding(false)}
                className="px-3 py-2 text-xs text-ink-muted hover:text-ink rounded-xl hover:bg-surface transition-colors"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        {/* Net per member */}
        {ledger.expenses.length === 0 ? (
          <p className="text-xs text-ink-faint">
            Registra el primer gasto del grupo y verás aquí quién debe cuánto a quién.
          </p>
        ) : (
          <div className="space-y-2">
            {ledger.members.map(m => {
              const net = nets.get(m.id) ?? 0
              const settled = Math.abs(net) < 0.005
              return (
                <div key={m.id} className="flex items-center gap-2.5">
                  <MemberAvatar member={m} />
                  <span className="flex-1 text-sm font-medium text-ink truncate">
                    {m.id === ledger.me ? 'Tú' : m.name}
                  </span>
                  <span className={cn(
                    'text-sm font-bold tabular-nums',
                    settled ? 'text-ink-faint' : net > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500',
                  )}>
                    {settled ? 'al día' : `${net > 0 ? '+' : '−'}${symbol} ${fmt2(Math.abs(net))}`}
                  </span>
                </div>
              )
            })}
          </div>
        )}

        {/* Suggested transfers */}
        {transfers.length > 0 && (
          <div className="border-t border-ink/[0.06] pt-3 space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">Para quedar en paz</p>
            {transfers.map((t, i) => (
              <div key={i} className="flex items-center gap-2 text-sm">
                <span className="font-medium text-ink truncate">{nameOf(t.from)}</span>
                <ArrowRight size={13} className="text-ink-faint flex-shrink-0" />
                <span className="font-medium text-ink truncate">{nameOf(t.to)}</span>
                <span className="ml-auto font-bold tabular-nums text-ink">{symbol} {fmt2(t.amount)}</span>
                {canEdit && (
                  <button
                    onClick={() => settle(t)}
                    disabled={busy}
                    title="Registrar este pago como hecho"
                    className="px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-emerald-300 dark:border-emerald-500/40 text-emerald-600 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 transition-colors disabled:opacity-50"
                  >
                    Pagado
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Movimientos ───────────────────────────────────────────────── */}
      {(ledger.expenses.length > 0 || ledger.settlements.length > 0) && (
        <div className="bg-surface rounded-2xl border border-ink/[0.06] shadow-card p-5 space-y-3">
          <p className="text-sm font-semibold text-ink">Movimientos</p>
          <div className="space-y-1">
            {ledger.expenses.map(e => (
              <div key={e.id} className="flex items-center gap-2.5 py-1.5 border-b border-ink/[0.04] last:border-0 group">
                <div className="w-7 h-7 rounded-lg bg-surface-subtle flex items-center justify-center flex-shrink-0">
                  <Receipt size={13} className="text-ink-faint" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-ink truncate">{e.title}</p>
                  <p className="text-[11px] text-ink-faint">
                    pagó {nameOf(e.paid_by)} · entre {e.participant_ids.length}
                  </p>
                </div>
                <span className="text-sm font-semibold tabular-nums text-ink">{symbol} {fmt2(e.amount)}</span>
                {canEdit && (
                  <button
                    onClick={() => removeExpense(e.id)}
                    title="Eliminar gasto"
                    className="p-1.5 rounded-lg text-ink-faint/50 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors opacity-0 group-hover:opacity-100 focus:opacity-100"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            ))}
            {ledger.settlements.map(s => (
              <div key={s.id} className="flex items-center gap-2.5 py-1.5 border-b border-ink/[0.04] last:border-0 group">
                <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 flex items-center justify-center flex-shrink-0">
                  <Check size={13} className="text-emerald-600 dark:text-emerald-300" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-ink truncate">
                    {nameOf(s.from_user)} pagó a {nameOf(s.to_user)}
                  </p>
                  <p className="text-[11px] text-ink-faint">liquidación</p>
                </div>
                <span className="text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">{symbol} {fmt2(s.amount)}</span>
                {canEdit && (
                  <button
                    onClick={() => removeSettlement(s.id)}
                    title="Eliminar liquidación"
                    className="p-1.5 rounded-lg text-ink-faint/50 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors opacity-0 group-hover:opacity-100 focus:opacity-100"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function MemberAvatar({ member }: { member: LedgerMember }) {
  if (member.avatarUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={member.avatarUrl} alt="" className="w-7 h-7 rounded-full object-cover flex-shrink-0" referrerPolicy="no-referrer" />
  }
  return (
    <div className="w-7 h-7 rounded-full bg-brand-400/15 text-brand-500 flex items-center justify-center text-[11px] font-bold flex-shrink-0">
      {member.name.slice(0, 1).toUpperCase()}
    </div>
  )
}
