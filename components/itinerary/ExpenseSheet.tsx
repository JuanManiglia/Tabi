'use client'
import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { X, ScanLine } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useCurrency, currencySymbol, CURRENCIES } from '@/lib/context/CurrencyContext'
import { useAmountConversion } from '@/lib/hooks/useAmountConversion'
import { type AmountOriginal } from '@/lib/currency/convert'
import { readPreferredCurrency, writePreferredCurrency } from '@/lib/currency/preferred'
import { scanReceipt } from '@/app/actions/ai'
import { toast } from 'sonner'
import { type BudgetMember, type SplitMode } from '@/lib/trips/budget'
import { SplitModeSelector } from '@/components/trips/SplitModeSelector'
import { normalizeSplitMemberIds } from '@/components/trips/SplitMembersPicker'

interface Props {
  open: boolean
  placeTitle: string
  initialCost: number | null
  initialSplitCount: number
  saving?: boolean
  onClose: () => void
  /** `original` (Ronda S4): importe tal como se tecleó si era de otra moneda que la
   *  del viaje; null = en la del viaje (o gasto eliminado). */
  onSave: (cost: number | null, isShared: boolean, splitCount: number, paidBy: string | null, splitMemberIds: string[] | null, splitMode: SplitMode, original: AmountOriginal | null) => void
  /** Ronda S4 — para recordar por viaje la última moneda elegida. */
  tripId?: string
  /** Ronda S4 (migración 042) — importe original ya guardado (el input
   *  arranca con él, no con el coste convertido). */
  initialOriginal?: AmountOriginal | null
  /** Ronda O — de quién es el gasto ahora mismo (raw, puede ser null = del dueño). */
  paidBy?: string | null
  /** Dueño del viaje (fallback) + miembros seleccionables (mismo criterio que CostEditor). */
  ownerId?: string
  members?: BudgetMember[]
  viewerId?: string | null
  /** Ronda R (R7, migración 039) — participantes ya guardados (undefined/[] =
   *  sin filas, reparto de siempre entre todos). */
  initialSplitMemberIds?: string[] | null
  /** Ronda S2 (migración 040) — modo de reparto ya resuelto (splitModeOf del
   *  llamador) — 'personal' por defecto para un gasto nuevo. */
  initialSplitMode: SplitMode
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
  open, placeTitle, initialCost, initialSplitCount,
  saving, onClose, onSave, tripId, initialOriginal, paidBy, ownerId, members = [], viewerId, initialSplitMemberIds, initialSplitMode,
}: Props) {
  const currency = useCurrency()
  const symbol   = currencySymbol(currency)

  const [amount,    setAmount]    = useState('')
  const [splitMode, setSplitMode] = useState<SplitMode>('personal')
  const [split,     setSplit]     = useState(2)
  const [paidByState, setPaidByState] = useState<string | null>(null)
  // Ronda S — con 2+ miembros del viaje, "Del grupo"/"Por persona" tienen dos
  // modos: "Todo el grupo" (null → sin filas en expense_split_members,
  // reparto DINÁMICO entre los miembros ACTUALES del viaje, recalculado en
  // cada render — ver shareOf/effectiveSplitCount) o "Entre algunos"
  // (subconjunto estricto, congelado hasta que alguien lo cambie a mano).
  // Con <2 miembros (solitario, o el otro colaborador aún no aceptó) no hay
  // nadie que marcar — se mantiene el contador +/- de siempre (repartir con
  // gente que no usa Tabi).
  const useMemberPicker = members.length >= 2
  const [splitMemberIds, setSplitMemberIds] = useState<string[] | null>(null)
  const isShared = splitMode !== 'personal'
  const [scanning,  setScanning]  = useState(false)
  const [mounted,   setMounted]   = useState(false)
  // Expense can be typed in another currency (a ramen in ¥ on a EUR trip);
  // it converts on save so the budget keeps summing a single currency.
  const [expCurrency, setExpCurrency] = useState(currency)

  const fileRef  = useRef<HTMLInputElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => { setMounted(true) }, [])

  useEffect(() => {
    if (!open) return
    // Gasto con original (¥ tecleado en un viaje en €): el input arranca con lo
    // que se escribió. Gasto nuevo: la última moneda usada en este viaje.
    setAmount(initialOriginal ? String(initialOriginal.amount) : initialCost != null ? String(initialCost) : '')
    setSplitMode(initialSplitMode)
    setSplit(Math.max(2, initialSplitCount))
    setExpCurrency(initialOriginal ? initialOriginal.currency : initialCost != null ? currency : readPreferredCurrency(tripId, currency))
    // Ronda O — gasto YA existente: respeta a quién estaba atribuido (o el
    // dueño, si nunca se guardó ninguno). Gasto NUEVO (sin coste todavía):
    // por defecto, quien lo está creando ahora mismo.
    setPaidByState(initialCost != null ? (paidBy ?? ownerId ?? null) : (viewerId ?? ownerId ?? null))
    // Ronda S — modo inicial: si ya había filas reales y NO cubren a todos
    // los miembros actuales → "Entre algunos" con esas filas; en cualquier
    // otro caso (sin filas, o filas que ya cubrían a todos) → "Todo el
    // grupo" (null), el reparto dinámico por defecto.
    setSplitMemberIds(
      initialSplitMemberIds && initialSplitMemberIds.length > 0 && initialSplitMemberIds.length < members.length
        ? initialSplitMemberIds
        : null,
    )
    setTimeout(() => inputRef.current?.focus(), 120)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  // Conversión compartida con el resto de editores de coste (useAmountConversion):
  // `cost` es lo que se guarda — siempre en la moneda del viaje si hay tipo de cambio.
  const conv = useAmountConversion(amount, expCurrency, currency, {
    enabled: open,
    saved: initialOriginal && initialCost != null ? { cost: initialCost, original: initialOriginal } : null,
  })
  const { raw, foreign, converted, cost, rateLoading } = conv
  // Ronda S — con el picker, el reparto real es "Todo el grupo" (N =
  // members.length) o "Entre algunos" (N = marcados) — nunca el contador
  // `split` (que ni se muestra en ese modo).
  const effectiveSplit = useMemberPicker ? (splitMemberIds ? splitMemberIds.length : members.length) : split
  // Ronda S2 — "Del grupo": € X por persona (cost/N, igual que siempre).
  // "Por persona": € cost por persona (el importe tal cual, SIN dividir) ·
  // € total en total (cost × N) — el número nuevo/sorprendente de este modo.
  const perPerson  = cost != null && isShared && effectiveSplit > 0
    ? (splitMode === 'per_person' ? cost : cost / effectiveSplit)
    : null
  const totalGroup = cost != null && splitMode === 'per_person' ? cost * effectiveSplit : null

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

            {/* Modo de reparto — Ronda S2 (Personal/Del grupo/Por persona) */}
            <div className="mb-3">
              <SplitModeSelector
                mode={splitMode}
                onModeChange={mode => {
                  setSplitMode(mode)
                  if (mode !== 'personal' && !useMemberPicker && split < 2) setSplit(2)
                }}
                cost={cost}
                members={members}
                viewerId={viewerId}
                paidBy={paidByState}
                onPaidByChange={setPaidByState}
                splitMemberIds={splitMemberIds}
                onSplitMemberIdsChange={setSplitMemberIds}
                splitCount={split}
                onSplitCountChange={setSplit}
              />
            </div>

            {/* Preview — "Del grupo": € X por persona. "Por persona": € cost
                por persona · € total en total (el número nuevo de este modo). */}
            {perPerson != null && (
              <p className="text-center text-sm text-ink-muted mb-3">
                {symbol} {perPerson.toFixed(2)} por persona
                {totalGroup != null && <> · {symbol} {totalGroup.toLocaleString('es-ES', { maximumFractionDigits: 2 })} en total</>}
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
              disabled={conv.pending}
              onClick={() => {
                if (cost != null) writePreferredCurrency(tripId, expCurrency)
                onSave(
                  cost, isShared, isShared ? effectiveSplit : 1, paidByState,
                  isShared && useMemberPicker ? normalizeSplitMemberIds(splitMemberIds, members) : null,
                  splitMode, conv.original,
                )
              }}
            >
              Guardar gasto
            </Button>

            {/* Delete — only when there's an existing expense */}
            {initialCost != null && (
              <button
                onClick={() => onSave(null, false, 1, paidByState, null, 'personal', null)}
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
