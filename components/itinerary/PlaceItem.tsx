'use client'
import { useState, useRef } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical, Trash2, Clock } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { type Place } from '@/lib/trips/places'
import { deletePlace, updatePlaceNotes, updatePlaceExpense } from '@/app/actions/places'
import { CATEGORY_CONFIG } from './categoryConfig'
import { useCurrency, currencySymbol } from '@/lib/context/CurrencyContext'
import { ExpenseSheet } from './ExpenseSheet'

interface PlaceItemProps {
  place: Place
  tripId: string
  overlay?: boolean
  orderNumber?: number
  dayColor?: string
  onFocus?: (place: Place) => void
  onDelete?: (placeId: string) => void
  onExpenseChange?: (placeId: string, cost: number | null, isShared: boolean, splitCount: number) => void
}

const fmtCost = (n: number) =>
  new Intl.NumberFormat('es-ES', { minimumFractionDigits: n % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 }).format(n)

export function PlaceItem({
  place, tripId, overlay, orderNumber, dayColor,
  onFocus, onDelete, onExpenseChange,
}: PlaceItemProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: place.id })

  const [notesValue,    setNotesValue]   = useState(place.notes ?? '')
  const [editingNotes,  setEditingNotes]  = useState(false)
  const [savingNotes,   setSavingNotes]   = useState(false)
  const [costValue,     setCostValue]     = useState<number | null>(place.cost)
  const [isShared,      setIsShared]      = useState(place.is_shared ?? false)
  const [splitCount,    setSplitCount]    = useState(place.split_count ?? 1)
  const [sheetOpen,     setSheetOpen]     = useState(false)
  const [savingExpense, setSavingExpense] = useState(false)

  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const currency    = useCurrency()
  const symbol      = currencySymbol(currency)
  const style       = { transform: CSS.Transform.toString(transform), transition }
  const config      = CATEGORY_CONFIG[place.category]
  const Icon        = config.icon
  const accent      = dayColor ?? '#ff6b6b'

  const handleDelete = async () => {
    try { await deletePlace(place.id, tripId); onDelete?.(place.id) }
    catch { toast.error('No se pudo eliminar') }
  }

  const startEditNotes = () => {
    if (overlay) return
    setEditingNotes(true)
    setTimeout(() => textareaRef.current?.focus(), 0)
  }

  const saveNotes = async () => {
    setEditingNotes(false)
    const trimmed = notesValue.trim()
    if (trimmed === (place.notes ?? '').trim()) return
    setSavingNotes(true)
    try { await updatePlaceNotes(place.id, trimmed, tripId) }
    catch { toast.error('Error al guardar'); setNotesValue(place.notes ?? '') }
    finally { setSavingNotes(false) }
  }

  const handleSheetSave = async (cost: number | null, shared: boolean, count: number) => {
    setSavingExpense(true)
    const prev = { cost: costValue, shared: isShared, count: splitCount }
    setCostValue(cost); setIsShared(shared); setSplitCount(count)
    onExpenseChange?.(place.id, cost, shared, count)
    try { await updatePlaceExpense(place.id, cost, shared, count, tripId); setSheetOpen(false) }
    catch {
      toast.error('Error al guardar gasto')
      setCostValue(prev.cost); setIsShared(prev.shared); setSplitCount(prev.count)
      onExpenseChange?.(place.id, prev.cost, prev.shared, prev.count)
    } finally { setSavingExpense(false) }
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn('flex items-start gap-3', isDragging && !overlay && 'opacity-40')}
    >
      {/* ── Timeline dot ── */}
      <div className="flex-shrink-0 pt-3.5 flex flex-col items-center">
        <div
          className="relative z-10 w-8 h-8 rounded-full flex items-center justify-center shadow ring-[3px] ring-white"
          style={{ background: accent }}
        >
          <span className="text-[11px] font-bold text-white leading-none">{orderNumber ?? '·'}</span>
        </div>
      </div>

      {/* ── Card ── */}
      <div
        className={cn(
          'flex-1 min-w-0 bg-white rounded-2xl overflow-hidden group transition-shadow duration-200',
          overlay ? 'shadow-modal rotate-1 cursor-grabbing' : 'shadow-sm hover:shadow-md border border-ink/[0.07]',
        )}
      >
        {/* Card inner: content + photo side-by-side */}
        <div className="flex min-h-[90px]">

          {/* ── Left: content ── */}
          <div className="flex-1 min-w-0 px-4 py-3.5 flex flex-col justify-between">

            {/* Top: title row */}
            <div>
              {/* Category label — subtle, above title */}
              <div className="flex items-center justify-between mb-1">
                <span className={cn('text-[10px] font-semibold uppercase tracking-wide', config.text)}>
                  <span className="inline-flex items-center gap-1">
                    <Icon size={9} />
                    {config.label}
                  </span>
                </span>

                {/* Actions — visible on hover */}
                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    {...attributes} {...listeners}
                    className="p-1 rounded-lg text-ink-faint hover:text-ink hover:bg-surface-subtle cursor-grab active:cursor-grabbing touch-none"
                  >
                    <GripVertical size={13} />
                  </button>
                  {!overlay && (
                    <button
                      onClick={handleDelete}
                      className="p-1 rounded-lg text-ink-faint hover:text-red-500 hover:bg-red-50 transition-colors"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>

              {/* Title — larger, like Wanderlog */}
              <p
                className={cn(
                  'text-[15px] font-bold text-ink leading-snug',
                  !overlay && onFocus && 'cursor-pointer hover:text-brand-400 transition-colors',
                )}
                onClick={() => !overlay && onFocus?.(place)}
              >
                {place.title}
              </p>

              {/* Time */}
              {place.start_time && (
                <div className="flex items-center gap-1 mt-1.5">
                  <Clock size={11} className="text-ink-faint" />
                  <span className="text-[12px] text-ink-faint">
                    {place.start_time.slice(0, 5)}
                    {place.end_time && ` — ${place.end_time.slice(0, 5)}`}
                  </span>
                </div>
              )}
            </div>

            {/* Notes — big visible placeholder like Wanderlog */}
            {!overlay && (
              <div className={cn('mt-2.5', savingNotes && 'opacity-50')}>
                {editingNotes ? (
                  <textarea
                    ref={textareaRef}
                    value={notesValue}
                    onChange={e => setNotesValue(e.target.value)}
                    onBlur={saveNotes}
                    onKeyDown={e => {
                      if (e.key === 'Escape') { setEditingNotes(false); setNotesValue(place.notes ?? '') }
                    }}
                    rows={2}
                    placeholder="Notas, enlaces, horarios…"
                    className="w-full text-sm text-ink bg-surface-subtle border border-brand-400/30 rounded-xl px-3 py-2 resize-none focus:outline-none focus:ring-2 focus:ring-brand-400/30 placeholder:text-ink-faint"
                  />
                ) : notesValue ? (
                  <button onClick={startEditNotes} className="w-full text-left">
                    <p className="text-[13px] text-ink-muted leading-relaxed line-clamp-2 hover:text-ink transition-colors">
                      {notesValue}
                    </p>
                  </button>
                ) : (
                  <button
                    onClick={startEditNotes}
                    className="text-[13px] text-ink-faint/70 hover:text-ink-faint transition-colors text-left"
                  >
                    Añadir notas, enlaces, etc aquí
                  </button>
                )}
              </div>
            )}

            {/* Cost */}
            {!overlay && costValue != null && (
              <button onClick={() => setSheetOpen(true)} className="mt-2.5">
                <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full ring-1 ring-emerald-200 hover:bg-emerald-100 transition-colors">
                  {symbol} {fmtCost(costValue)}
                  {isShared && <span className="font-normal text-emerald-500">÷{splitCount}</span>}
                </span>
              </button>
            )}

            {!overlay && costValue == null && (
              <button onClick={() => setSheetOpen(true)} className="mt-2.5">
                <span className="text-[12px] text-ink-faint/50 hover:text-ink-faint transition-colors">
                  + añadir gasto
                </span>
              </button>
            )}
          </div>

          {/* ── Right: photo — full height column ── */}
          {place.photo_url && (
            <div className="flex-shrink-0 w-[100px] relative overflow-hidden">
              <img
                src={place.photo_url}
                alt={place.title}
                className="absolute inset-0 w-full h-full object-cover"
                loading="lazy"
              />
            </div>
          )}

          {/* Placeholder when no photo — keeps consistent height */}
          {!place.photo_url && (
            <div
              className="flex-shrink-0 w-2 self-stretch rounded-r-2xl"
              style={{ background: `${accent}25` }}
            />
          )}
        </div>
      </div>

      {!overlay && (
        <ExpenseSheet
          open={sheetOpen}
          placeTitle={place.title}
          initialCost={costValue}
          initialIsShared={isShared}
          initialSplitCount={splitCount}
          saving={savingExpense}
          onClose={() => setSheetOpen(false)}
          onSave={handleSheetSave}
        />
      )}
    </div>
  )
}
