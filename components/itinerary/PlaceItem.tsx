'use client'
import { useState, useRef } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical, Trash2, MapPin, Clock } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { type Place } from '@/lib/trips/places'
import { deletePlace, updatePlaceNotes, updatePlaceExpense } from '@/app/actions/places'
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

const toLetter = (n: number) =>
  n <= 26 ? String.fromCharCode(64 + n) : String(n)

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
  const accent      = dayColor ?? '#ff6b6b'
  const letter      = toLetter(orderNumber ?? 1)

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
      className={cn(
        'flex items-start gap-3 group',
        isDragging && !overlay && 'opacity-40',
      )}
    >
      {/* ── Letter bubble on the timeline line ── */}
      <div className="flex-shrink-0 flex flex-col items-center pt-1 z-10">
        <div
          className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold text-white flex-shrink-0"
          style={{ background: accent }}
        >
          {overlay ? '·' : letter}
        </div>
      </div>

      {/* ── Row content ── */}
      <div
        className={cn(
          'flex-1 min-w-0 flex items-start gap-3 rounded-xl transition-colors duration-150 py-2 pl-1 pr-2 -ml-1',
          !overlay && 'hover:bg-white cursor-pointer',
          overlay && 'bg-white shadow-modal rotate-1 cursor-grabbing px-3',
        )}
      >
        {/* Text content */}
        <div className="flex-1 min-w-0">
          {/* Title */}
          <p
            className={cn(
              'text-[14px] font-semibold text-ink leading-snug',
              !overlay && onFocus && 'hover:text-brand-400 transition-colors',
            )}
            onClick={() => !overlay && onFocus?.(place)}
          >
            {place.title}
          </p>

          {/* Address */}
          {place.address && (
            <p className="text-[12px] text-ink-faint mt-0.5 truncate">{place.address}</p>
          )}

          {/* Time */}
          {place.start_time && (
            <p className="text-[12px] text-ink-faint mt-0.5">
              {place.start_time.slice(0, 5)}
              {place.end_time && ` — ${place.end_time.slice(0, 5)}`}
            </p>
          )}

          {/* Notes */}
          {!overlay && (
            <div className={cn('mt-1', savingNotes && 'opacity-50')}>
              {editingNotes ? (
                <textarea
                  ref={textareaRef}
                  value={notesValue}
                  onChange={e => setNotesValue(e.target.value)}
                  onBlur={saveNotes}
                  onKeyDown={e => {
                    if (e.key === 'Escape') { setEditingNotes(false); setNotesValue(place.notes ?? '') }
                    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); saveNotes() }
                  }}
                  rows={2}
                  placeholder="Añadir nota…"
                  className="w-full text-[12px] text-ink bg-surface-subtle border border-brand-400/30 rounded-lg px-2.5 py-1.5 resize-none focus:outline-none focus:ring-2 focus:ring-brand-400/30 placeholder:text-ink-faint"
                  onClick={e => e.stopPropagation()}
                />
              ) : notesValue ? (
                <p
                  className="text-[12px] text-ink-muted leading-relaxed line-clamp-2 italic hover:text-ink transition-colors"
                  onClick={e => { e.stopPropagation(); startEditNotes() }}
                >
                  {notesValue}
                </p>
              ) : (
                <p
                  className="text-[12px] text-ink-faint/40 opacity-0 group-hover:opacity-100 transition-opacity italic"
                  onClick={e => { e.stopPropagation(); startEditNotes() }}
                >
                  Añadir nota…
                </p>
              )}
            </div>
          )}

          {/* Cost */}
          {!overlay && costValue != null && (
            <button
              onClick={e => { e.stopPropagation(); setSheetOpen(true) }}
              className="mt-1 text-[12px] font-semibold text-emerald-600 hover:text-emerald-700 transition-colors"
            >
              {symbol} {fmtCost(costValue)}
              {isShared && <span className="font-normal text-emerald-500"> ÷{splitCount}</span>}
            </button>
          )}
          {!overlay && costValue == null && (
            <button
              onClick={e => { e.stopPropagation(); setSheetOpen(true) }}
              className="mt-1 text-[11px] text-ink-faint/40 opacity-0 group-hover:opacity-100 transition-opacity"
            >
              + añadir gasto
            </button>
          )}
        </div>

        {/* Actions */}
        <div className="flex-shrink-0 flex flex-col items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity self-start mt-0.5">
          <button
            {...attributes} {...listeners}
            className="p-1 rounded text-ink-faint hover:text-ink cursor-grab active:cursor-grabbing touch-none"
          >
            <GripVertical size={13} />
          </button>
          {!overlay && (
            <button
              onClick={e => { e.stopPropagation(); handleDelete() }}
              className="p-1 rounded text-ink-faint hover:text-red-500 transition-colors"
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>

        {/* Photo — right side, no border, no shadow */}
        {place.photo_url && (
          <div className="flex-shrink-0 w-[68px] h-[68px] rounded-xl overflow-hidden">
            <img
              src={place.photo_url}
              alt={place.title}
              className="w-full h-full object-cover"
              loading="lazy"
            />
          </div>
        )}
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
