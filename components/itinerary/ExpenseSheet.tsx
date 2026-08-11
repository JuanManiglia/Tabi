'use client'
import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { X, User, Users, ScanLine } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/Button'
import { useCurrency, currencySymbol, CURRENCIES } from '@/lib/context/CurrencyContext'
import { getRate, convertAmount } from '@/lib/currency/rates'
import { scanReceipt } from '@/app/actions/ai'
import { toast } from 'sonner'
import { type BudgetMember } from '@/lib/trips/budget'
import { PaidBySelector } from '@/components/trips/PaidBySelector'

interface Props {
  open: boolean
  placeTitle: string
  initialCost: number | null
  initialIsShared: boolean
  initialSplitCount: number
  saving?: boolean
  onClose: () => void
  onSave: (cost: number | null, isShared: boolean, splitCount: number, paidBy: string | null, splitMemberIds: string[] | null) => void
  /** Ronda O — de quién es el gasto ahora mismo (raw, puede ser null = del dueño). */
  paidBy?: string | null
  /** Dueño del viaje (fallback) + miembros seleccionables (mismo criterio que CostEditor). */
  ownerId?: string
  members?: BudgetMember[]
  viewerId?: string | null
  /** Ronda R (R7, migración 039) — participantes ya guardados (undefined/[] =
   *  sin filas, reparto de siempre entre todos). */
  initialSplitMemberIds?: string[] | null
}

async function resizeToBase64(file: File, maxPx = 1200): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      const scale = Math.min(1, maxPx / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width  = Math.round(img.width  * scale)
      canvas.height = Math.round(img.height * scale)
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
      resolve(canvas.toDataURL('image/jpeg', 0.85).split(',')[1])
    }
    img.onerror = reject
    img.src = url
  })
}

export function ExpenseSheet({
  open, placeTitle, initialCost, initialIsShared, initialSplitCount,
  saving, onClose, onSave, paidBy, ownerId, members = [], viewerId, initialSplitMemberIds,
}: Props) {
  const currency = useCurrency()
  const symbol   = currencySymbol(currency)

  const [amount,    setAmount]    = useState('')
  const [isShared,  setIsShared]  = useState(false)
  const [split,     setSplit]     = useState(2)
  const [paidByState, setPaidByState] = useState<string | null>(null)
  // Ronda R (R7) — con 2+ miembros del viaje, "Grupal" se reparte con
  // checkboxes reales (por defecto todos) en vez del contador +/-; split
  // pasa a DERIVARSE del nº de marcados. Con <2 miembros (solitario, o el
  // otro colaborador aún no aceptó) no hay nadie que marcar — se mantiene el
  // contador de siempre (sirve para repartir con gente que no usa Tabi).
  const useMemberPicker = members.length >= 2
  const [splitMembers, setSplitMembers] = useState<string[]>([])
  const [scanning,  setScanning]  = useState(false)
  const [mounted,   setMounted]   = useState(false)
  // Expense can be typed in another currency (a ramen in ¥ on a EUR trip);
  // it converts on save so the budget keeps summing a single currency.
  const [expCurrency, setExpCurrency] = useState(currency)
  const [rate,        setRate]        = useState<number | null>(1)
  const [rateLoading, setRateLoading] = useState(false)

  const fileRef  = useRef<HTMLInputElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => { setMounted(true) }, [])

  useEffect(() => {
    if (!open) return
    setAmount(initialCost != null ? String(initialCost) : '')
    setIsShared(initialIsShared)
    setSplit(Math.max(2, initialSplitCount))
    setExpCurrency(currency)
    // Ronda O — gasto YA existente: respeta a quién estaba atribuido (o el
    // dueño, si nunca se guardó ninguno). Gasto NUEVO (sin coste todavía):
    // por defecto, quien lo está creando ahora mismo.
    setPaidByState(initialCost != null ? (paidBy ?? ownerId ?? null) : (viewerId ?? ownerId ?? null))
    // Ronda R (R7) — participantes: si ya había filas reales, respétalas;
    // si no (gasto nuevo, o compartido "de siempre" sin filas), por defecto
    // TODOS los miembros — mismo criterio "por defecto todos" del spec.
    setSplitMembers(
      initialSplitMemberIds && initialSplitMemberIds.length > 0
        ? initialSplitMemberIds
        : members.map(m => m.id),
    )
    setTimeout(() => inputRef.current?.focus(), 120)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  // Refresh the conversion rate when the expense currency changes. null rate =
  // no exchange data (offline or unsupported currency) → save unconverted.
  useEffect(() => {
    if (!open) return
    if (expCurrency === currency) { setRate(1); setRateLoading(false); return }
    let alive = true
    setRate(null)
    setRateLoading(true)
    getRate(expCurrency, currency).then(r => { if (alive) { setRate(r); setRateLoading(false) } })
    return () => { alive = false }
  }, [expCurrency, currency, open])

  const raw       = amount.trim() ? parseFloat(amount) : null
  const foreign   = expCurrency !== currency
  const converted = raw != null && foreign && rate != null ? convertAmount(raw, rate) : null
  /** What actually gets saved — always in the trip currency when possible. */
  const cost = foreign ? (converted ?? raw) : raw
  // Ronda R (R7) — con checkboxes, el reparto real es el nº de marcados, no
  // el contador `split` (que ni se muestra en ese modo).
  const effectiveSplit = useMemberPicker ? Math.max(1, splitMembers.length) : split
  const perPerson = cost != null && isShared && effectiveSplit > 1 ? cost / effectiveSplit : null

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''
    setScanning(true)
    try {
      const base64 = await resizeToBase64(file)
      const result  = await scanReceipt(base64)
      if (result.amount != null) {
        setAmount(String(result.amount))
        const detected = result.currency?.toUpperCase()
        if (detected && CURRENCIES.includes(detected)) setExpCurrency(detected)
        toast.success(detected ? `Importe detectado (${detected})` : 'Importe detectado')
      } else {
        toast.error('No se detectó el importe en el ticket')
      }
    } catch {
      toast.error('Error al escanear el ticket')
    } finally {
      setScanning(false)
    }
  }

  const sheet = (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 z-40"
            onClick={onClose}
          />
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 320 }}
            className="fixed bottom-0 inset-x-0 z-50 bg-surface rounded-t-3xl shadow-hero px-5 pt-3 max-w-xl mx-auto"
            style={{ paddingBottom: 'calc(40px + var(--tabi-safe-bottom))' }}
          >
            {/* Handle */}
            <div className="w-10 h-1 bg-ink/10 rounded-full mx-auto mb-4" />

            {/* Header */}
            <div className="flex items-center justify-between mb-6">
              <p className="font-semibold text-ink truncate flex-1 mr-3">{placeTitle}</p>
              <button
                onClick={onClose}
                className="p-1.5 rounded-full hover:bg-surface-subtle text-ink-faint transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Amount input */}
            <div className="flex items-baseline gap-3 mb-2 px-1">
              <select
                value={expCurrency}
                onChange={e => setExpCurrency(e.target.value)}
                aria-label="Moneda del gasto"
                className="text-2xl font-bold text-ink-muted bg-transparent border-none outline-none cursor-pointer appearance-none"
              >
                {CURRENCIES.map(c => (
                  <option key={c} value={c}>{currencySymbol(c)} {c}</option>
                ))}
              </select>
              <input
                ref={inputRef}
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={amount}
                onChange={e => setAmount(e.target.value)}
                placeholder="0"
                className="flex-1 text-5xl font-bold text-ink bg-transparent border-none outline-none focus:ring-0 placeholder:text-ink/15 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
            </div>

            {/* Conversion preview */}
            <div className="mb-4 px-1 min-h-[18px]">
              {foreign && raw != null && (
                converted != null ? (
                  <p className="text-sm text-ink-muted">
                    ≈ <span className="font-semibold text-ink">{symbol} {converted.toLocaleString('es-ES')}</span>
                    <span className="text-ink-faint"> · se guarda en {currency}</span>
                  </p>
                ) : rateLoading ? (
                  <p className="text-sm text-ink-faint">Buscando tipo de cambio…</p>
                ) : (
                  <p className="text-sm text-amber-600 dark:text-amber-400">
                    Sin tipo de cambio {expCurrency}→{currency} — se guardará sin convertir
                  </p>
                )
              )}
            </div>

            {/* Personal / Grupal */}
            <div className="grid grid-cols-2 gap-2 mb-3">
              {([
                { value: false, label: 'Personal', Icon: User  },
                { value: true,  label: 'Grupal',   Icon: Users },
              ] as const).map(({ value, label, Icon }) => (
                <button
                  key={label}
                  onClick={() => {
                    setIsShared(value)
                    if (value && useMemberPicker && splitMembers.length === 0) setSplitMembers(members.map(m => m.id))
                    if (value && !useMemberPicker && split < 2) setSplit(2)
                  }}
                  className={cn(
                    'flex items-center justify-center gap-2 py-3.5 rounded-2xl font-semibold text-sm transition-all',
                    isShared === value
                      ? 'bg-brand-400 text-white shadow-sm'
                      : 'bg-surface-subtle text-ink-muted hover:bg-surface-subtle/80'
                  )}
                >
                  <Icon size={16} />
                  {label}
                </button>
              ))}
            </div>

            {/* "Es un gasto de…" — Ronda O: solo si NO es compartido (compartido
                sigue repartiéndose ÷split entre todos, el picker no aplica). */}
            {!isShared && (
              <div className="mb-3">
                <PaidBySelector members={members} value={paidByState} onChange={setPaidByState} />
              </div>
            )}

            {/* Split — Ronda R (R7): con 2+ miembros del viaje, checkboxes reales
                (split se DERIVA de los marcados); si no, el contador +/- de
                siempre (repartir con gente que no tiene cuenta en Tabi). */}
            {isShared && useMemberPicker && (
              <div className="bg-surface-subtle rounded-2xl px-4 py-3.5 mb-3 space-y-2">
                <p className="text-xs font-medium text-ink-faint px-0.5">Entre quiénes se reparte</p>
                <div className="space-y-1">
                  {members.map(m => {
                    const checked = splitMembers.includes(m.id)
                    return (
                      <label
                        key={m.id}
                        className="flex items-center gap-2.5 py-1.5 px-1 rounded-xl cursor-pointer hover:bg-surface/60 transition-colors"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => setSplitMembers(prev =>
                            checked ? prev.filter(id => id !== m.id) : [...prev, m.id]
                          )}
                          className="w-4 h-4 rounded accent-brand-400"
                        />
                        <span className="text-sm text-ink flex-1 truncate">{m.id === viewerId ? 'Tú' : m.name}</span>
                      </label>
                    )
                  })}
                </div>
              </div>
            )}
            {isShared && !useMemberPicker && (
              <div className="flex items-center justify-between bg-surface-subtle rounded-2xl px-5 py-3.5 mb-3">
                <p className="text-sm font-medium text-ink">Personas</p>
                <div className="flex items-center gap-5">
                  <button
                    onClick={() => setSplit(c => Math.max(2, c - 1))}
                    className="w-9 h-9 rounded-full bg-surface flex items-center justify-center text-xl font-bold text-ink-muted hover:bg-surface-subtle shadow-sm transition-colors"
                  >−</button>
                  <span className="text-2xl font-bold text-ink w-8 text-center tabular-nums">{split}</span>
                  <button
                    onClick={() => setSplit(c => Math.min(20, c + 1))}
                    className="w-9 h-9 rounded-full bg-surface flex items-center justify-center text-xl font-bold text-ink-muted hover:bg-surface-subtle shadow-sm transition-colors"
                  >+</button>
                </div>
              </div>
            )}

            {/* Per-person preview */}
            {perPerson != null && (
              <p className="text-center text-sm text-ink-muted mb-3">
                {symbol} {perPerson.toFixed(2)} por persona
              </p>
            )}

            {/* Scan receipt */}
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
            <button
              onClick={() => fileRef.current?.click()}
              disabled={scanning}
              className="w-full flex items-center justify-center gap-2 py-3 mb-3 rounded-2xl border border-ink/[0.08] text-sm text-ink-muted hover:bg-surface-subtle transition-colors disabled:opacity-50"
            >
              {scanning
                ? <span className="w-4 h-4 rounded-full border-2 border-brand-400/30 border-t-brand-400 animate-spin" />
                : <ScanLine size={16} />}
              {scanning ? 'Leyendo ticket…' : 'Escanear ticket'}
            </button>

            {/* Save */}
            <Button
              variant="primary" size="lg" fullWidth loading={saving}
              onClick={() => onSave(
                cost, isShared, isShared ? effectiveSplit : 1, paidByState,
                isShared && useMemberPicker ? splitMembers : null,
              )}
            >
              Guardar gasto
            </Button>

            {/* Delete — only when there's an existing expense */}
            {initialCost != null && (
              <button
                onClick={() => onSave(null, false, 1, paidByState, null)}
                disabled={saving}
                className="w-full py-3 text-sm text-red-400 hover:text-red-500 transition-colors disabled:opacity-50"
              >
                Eliminar gasto
              </button>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )

  if (!mounted) return null
  return createPortal(sheet, document.body)
}
