'use client'
import { useState, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { X, Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useIsDesktop } from '@/lib/hooks/useIsDesktop'
import { useCurrency, currencySymbol } from '@/lib/context/CurrencyContext'
import { SplitModeSelector } from './SplitModeSelector'
import { normalizeSplitMemberIds } from './SplitMembersPicker'
import { effectiveSplitCount, shareOf, splitModeOf, groupCostOf, costLabelFor, type BudgetMember, type SplitMode } from '@/lib/trips/budget'

interface Props {
  cost: number | null
  isShared: boolean
  splitCount: number
  /** 1 + colaboradores aceptados — prefill del reparto al marcar "Gasto compartido". */
  tripPeopleCount: number
  saving?: boolean
  onSave: (cost: number | null, isShared: boolean, splitCount: number, paidBy: string | null, splitMemberIds: string[] | null, splitMode: SplitMode) => void
  /** Clase del trigger cuando SÍ hay coste — cada tarjeta mantiene su propio tamaño. */
  className?: string
  label?: string
  /** Ronda I — un colaborador 'viewer' ve el coste (+ el chip de reparto) pero
   *  no puede tocarlo: el trigger deja de ser un <button> y no hay "+ coste"
   *  cuando no hay ninguno todavía (nada que ofrecer para crear). */
  readOnly?: boolean
  /** Ronda O — de quién es el gasto ahora mismo (raw, puede ser null = del dueño). */
  paidBy?: string | null
  /** Dueño del viaje — fallback de paidBy. Miembros seleccionables (dueño +
   *  colaboradores aceptados); con menos de 2 no se muestra el picker (nada
   *  que elegir). Sin viewerId no hay forma de "por defecto, el usuario
   *  actual" al crear un gasto nuevo — cae al dueño en ese caso. */
  ownerId?: string
  members?: BudgetMember[]
  viewerId?: string | null
  /** Ronda S (migración 039) — participantes ya guardados (undefined/[] =
   *  sin filas, reparto dinámico entre los miembros actuales del viaje). */
  splitMemberIds?: string[] | null
  /** Ronda S2 (migración 040) — modo de reparto guardado; null/undefined =
   *  legacy, se deriva de isShared (ver splitModeOf). */
  splitMode?: SplitMode | null
}

const fmt = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 2 })

/**
 * Editor de coste + reparto para tarjetas ya guardadas (hospedaje/transporte/
 * reservas, Ronda H) — la línea de coste se vuelve tappable ("+ coste" si no
 * hay ninguno todavía). Mismo patrón que DurationEditor: popover anclado en
 * escritorio, bottom sheet portado a <body> en móvil. Un popover
 * `position:absolute` dentro de una tarjeta con overflow queda recortado en
 * pantallas estrechas — por eso el sheet móvil escapa del todo con un portal
 * en vez de intentar reposicionarse dentro de la tarjeta.
 */
export function CostEditor({ cost, isShared, splitCount, tripPeopleCount, saving, onSave, className, label = 'Coste total', readOnly, paidBy, ownerId, members = [], viewerId, splitMemberIds, splitMode }: Props) {
  const currency = useCurrency()
  const symbol   = currencySymbol(currency)
  const [open,    setOpen]    = useState(false)
  const [amount,  setAmount]  = useState('')
  const [editSplitMode, setEditSplitMode] = useState<SplitMode>('personal')
  const [split,   setSplit]   = useState(2)
  const [paidByState, setPaidByState] = useState<string | null>(null)
  // Ronda S — participantes del picker "Entre algunos" (null = "Todo el
  // grupo", reparto dinámico) — mismo estado/criterio que ExpenseSheet.
  const [editSplitIds, setEditSplitIds] = useState<string[] | null>(null)
  const [mounted, setMounted] = useState(false)
  const wrapRef  = useRef<HTMLDivElement>(null)
  const isDesktop = useIsDesktop()
  const useMemberPicker = members.length >= 2

  useEffect(() => { setMounted(true) }, [])

  useEffect(() => {
    if (!open) return
    setAmount(cost != null ? String(cost) : '')
    setEditSplitMode(splitModeOf({ cost, is_shared: isShared, split_count: splitCount, split_mode: splitMode ?? null }))
    setSplit(Math.max(1, splitCount))
    // Ronda O — gasto YA existente: respeta a quién estaba atribuido (o el
    // dueño, si nunca se guardó ninguno). Gasto NUEVO (sin coste todavía):
    // por defecto, quien lo está creando ahora mismo.
    setPaidByState(cost != null ? (paidBy ?? ownerId ?? null) : (viewerId ?? ownerId ?? null))
    // Ronda S — modo inicial del picker: filas reales que NO cubren a todos
    // los miembros actuales → "Entre algunos" con esas filas; si no → "Todo
    // el grupo" (null), mismo criterio que ExpenseSheet.
    setEditSplitIds(
      splitMemberIds && splitMemberIds.length > 0 && splitMemberIds.length < members.length
        ? splitMemberIds
        : null,
    )
  }, [open, cost, isShared, splitCount, splitMode, paidBy, ownerId, viewerId, splitMemberIds, members.length])

  // Click-outside solo aplica al popover anclado — el sheet móvil se cierra con su propio overlay.
  useEffect(() => {
    if (!open || !isDesktop) return
    const onOutside = (e: MouseEvent) => { if (!wrapRef.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', onOutside)
    return () => document.removeEventListener('mousedown', onOutside)
  }, [open, isDesktop])

  const save = () => {
    const value = amount.trim() ? parseFloat(amount) : null
    const sharedNow = editSplitMode !== 'personal'
    // Ronda S — con el picker, N = "Todo el grupo" (members.length) o "Entre
    // algunos" (marcados); si no, el contador `split` de siempre.
    const effectiveSplit = useMemberPicker ? (editSplitIds ? editSplitIds.length : members.length) : split
    onSave(
      value, value != null && sharedNow, sharedNow ? effectiveSplit : 1, paidByState,
      sharedNow && useMemberPicker ? normalizeSplitMemberIds(editSplitIds, members) : null,
      editSplitMode,
    )
    setOpen(false)
  }

  // Chip — Ronda S2: 'group' ÷N · tu parte (de siempre); 'per_person' c/u ·
  // sois N · € total en total (el número nuevo de este modo); 'personal'
  // nada. N dinámico (effectiveSplitCount) y la parte REAL del viewer
  // (shareOf), no cost/splitCount fijo para cualquiera.
  const costedNow  = { cost, is_shared: isShared, split_count: splitCount, paid_by: paidBy ?? null, split_member_ids: splitMemberIds ?? null, split_mode: splitMode ?? null }
  const chipMode   = cost != null ? splitModeOf(costedNow) : 'personal'
  const effCount   = cost != null && chipMode !== 'personal' ? effectiveSplitCount(costedNow, members) : null
  const myShare    = cost != null && chipMode === 'group' ? shareOf(costedNow, viewerId ?? null, members) : null
  const groupTotal = cost != null && chipMode === 'per_person' ? groupCostOf(costedNow, members) : null

  // Ronda I — nada que tocar y nada que crear: sin coste, un viewer no ve
  // siquiera el "+ coste" (no hay affordance de alta para quien no puede escribir).
  if (readOnly && cost == null) return null

  const form = (
    <div className="space-y-3">
      <input
        type="number"
        min="0"
        step="0.01"
        inputMode="decimal"
        autoFocus
        value={amount}
        onChange={e => setAmount(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') save() }}
        placeholder={`0 ${symbol}`}
        className="w-full px-3 py-2.5 text-lg font-semibold bg-surface-subtle border border-ink/[0.08] rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-400/30 text-ink placeholder:text-ink-faint/50 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
      />
      <SplitModeSelector
        mode={editSplitMode}
        onModeChange={setEditSplitMode}
        cost={amount.trim() ? parseFloat(amount) : null}
        members={members}
        viewerId={viewerId}
        paidBy={paidByState}
        onPaidByChange={setPaidByState}
        splitMemberIds={editSplitIds}
        onSplitMemberIdsChange={setEditSplitIds}
        splitCount={split}
        onSplitCountChange={setSplit}
      />
    </div>
  )

  return (
    <>
      <div ref={wrapRef} className="relative inline-flex items-center gap-1.5" onClick={e => e.stopPropagation()}>
        {readOnly ? (
          <span className={cn('text-left', className)}>
            {symbol} {fmt(cost!)}
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className={cn(
              'text-left',
              cost != null ? className : 'text-xs font-medium text-ink-faint hover:text-brand-400 transition-colors',
            )}
          >
            {cost != null ? `${symbol} ${fmt(cost)}` : '+ coste'}
          </button>
        )}

        {myShare != null && (
          <span className="inline-flex items-center text-[10.5px] font-semibold text-brand-500 bg-brand-50 dark:bg-brand-400/10 px-1.5 py-0.5 rounded-full whitespace-nowrap">
            ÷{effCount} · tu parte: {symbol} {fmt(myShare)}
          </span>
        )}
        {groupTotal != null && (
          <span className="inline-flex items-center text-[10.5px] font-semibold text-brand-500 bg-brand-50 dark:bg-brand-400/10 px-1.5 py-0.5 rounded-full whitespace-nowrap">
            c/u · sois {effCount} · {symbol} {fmt(groupTotal)} en total
          </span>
        )}

        {/* Popover anclado — escritorio */}
        {!readOnly && isDesktop && open && (
          <div className="absolute top-full left-0 mt-1.5 z-20 w-64 bg-surface rounded-xl border border-ink/[0.08] shadow-card p-3.5">
            <p className="text-[11px] font-semibold text-ink-muted mb-2.5">{label === 'Coste total' ? costLabelFor(editSplitMode) : label}</p>
            {form}
            <div className="flex gap-2 mt-3">
              <button
                onClick={save}
                disabled={saving}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-white bg-brand-400 rounded-lg hover:bg-brand-500 disabled:opacity-50 transition-colors"
              >
                <Check size={13} />Guardar
              </button>
              <button
                onClick={() => setOpen(false)}
                className="px-3 py-2 text-xs text-ink-muted hover:text-ink rounded-lg hover:bg-surface-subtle transition-colors"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom sheet portado a <body> — móvil */}
      {!readOnly && mounted && !isDesktop && createPortal(
        <AnimatePresence>
          {open && (
            <>
              <motion.div
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="fixed inset-0 bg-black/40 z-40" onClick={() => setOpen(false)}
              />
              <motion.div
                initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
                transition={{ type: 'spring', damping: 30, stiffness: 320 }}
                className="fixed bottom-0 inset-x-0 z-50 bg-surface rounded-t-3xl shadow-hero px-5 pt-3 max-w-xl mx-auto"
                style={{ paddingBottom: 'calc(32px + var(--tabi-safe-bottom))' }}
              >
                <div className="w-10 h-1 bg-ink/10 rounded-full mx-auto mb-4" />
                <div className="flex items-center justify-between mb-5">
                  <p className="font-semibold text-ink">{label === 'Coste total' ? costLabelFor(editSplitMode) : label}</p>
                  <button
                    onClick={() => setOpen(false)}
                    className="p-1.5 rounded-full hover:bg-surface-subtle text-ink-faint transition-colors"
                  >
                    <X size={18} />
                  </button>
                </div>
                {form}
                <button
                  onClick={save}
                  disabled={saving}
                  className="w-full flex items-center justify-center gap-2 py-3.5 mt-4 bg-brand-400 text-white font-semibold rounded-2xl hover:bg-brand-500 disabled:opacity-60 transition-colors"
                >
                  <Check size={16} />Guardar
                </button>
              </motion.div>
            </>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  )
}
