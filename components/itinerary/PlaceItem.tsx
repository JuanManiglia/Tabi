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

const fmtDuration = (min: number) =>
  min >= 60
    ? `${Math.floor(min / 60)}h${min % 60 > 0 ? ` ${min % 60}min` : ''}`
    : `${min} min`

export function PlaceItem({
  place, tripId, overlay, orderNumber,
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
  const dotColor    = config.dot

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

  const timeLabel = place.start_time
    ? place.start_time.slice(0, 5) + (place.end_time ? ` – ${place.end_time.slice(0, 5)}` : '')
    : null
  const durLabel  = place.duration_min ? fmtDuration(place.duration_min) : null

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn('flex items-stretch gap-3 group', isDragging && !overlay && 'opacity-40')}
    >
      {/* Numbered category badge (sits on timeline rail) */}
      <div className="flex-shrink-0 pt-2.5">
        <div
          className="relative z-10 w-10 h-10 rounded-full flex items-center justify-center ring-[3px] ring-surface shadow-sm"
          style={{ background: dotColor }}
        >
          {orderNumber != null ? (
            <span className="text-[14px] font-bold text-white leading-none tabular-nums">{orderNumber}</span>
          ) : (
            <Icon size={16} className="text-white" strokeWidth={2.4} />
          )}
        </div>
      </div>

      {/* Row body */}
      <div className={cn(
        'flex-1 min-w-0 py-3 flex items-stretch gap-3 border-b border-ink/[0.06]',
        overlay && 'bg-surface rounded-2xl px-3 border border-ink/[0.10] shadow-modal rotate-1 cursor-grabbing',
      )}>

        {/* Content */}
        <div className="flex-1 min-w-0 flex flex-col gap-1 py-0.5">

          {/* Title + actions */}
          <div className="flex items-start justify-between gap-2">
            <p
              className={cn(
                'text-[15px] font-semibold text-ink leading-tight line-clamp-2',
                !overlay && onFocus && 'cursor-pointer hover:text-brand-400 transition-colors',
              )}
              onClick={() => !overlay && onFocus?.(place)}
            >
              {place.title}
            </p>

            {!overlay && (
              <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
                <button
                  {...attributes} {...listeners}
                  className="p-1 rounded-md text-ink-faint hover:text-ink hover:bg-surface-subtle cursor-grab active:cursor-grabbing touch-none"
                  aria-label="Reordenar"
                >
                  <GripVertical size={13} />
                </button>
                <button
                  onClick={handleDelete}
                  className="p-1 rounded-md text-ink-faint hover:text-red-500 hover:bg-red-500/10 transition-[color,background-color]"
                  aria-label="Eliminar"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            )}
          </div>

          {/* Category + address (in-app focus, no external links) */}
          <p className="text-[12px] leading-tight">
            <span className="font-medium" style={{ color: dotColor }}>{config.label}</span>
            {place.address && (
              <button
                type="button"
                onClick={() => !overlay && onFocus?.(place)}
                className="text-ink-faint hover:text-brand-400 transition-colors text-left"
              >
                <span className="text-ink-faint/40 mx-1.5">·</span>
                <span className="line-clamp-1 inline">{place.address.split(',')[0]}</span>
              </button>
            )}
          </p>

          {/* Hours / duration */}
          {(timeLabel || durLabel) && (
            <p className="flex items-center gap-1.5 text-[11.5px] text-ink-muted leading-tight">
              <Clock size={11} className="text-ink-faint flex-shrink-0" />
              {timeLabel && <span className="tabular-nums">{timeLabel}</span>}
              {timeLabel && durLabel && <span className="text-ink-faint/40">·</span>}
              {durLabel && <span>{durLabel}</span>}
            </p>
          )}

          {/* Cost — visible when set */}
          {!overlay && costValue != null && (
            <div className="mt-0.5">
              <button onClick={() => setSheetOpen(true)}>
                <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 dark:bg-emerald-500/15 px-2 py-0.5 rounded-md hover:bg-emerald-500/15 dark:hover:bg-emerald-500/20 transition-colors">
                  {symbol}{fmtCost(costValue)}
                  {isShared && <span className="font-normal opacity-70 ml-0.5">÷{splitCount}</span>}
                </span>
              </button>
            </div>
          )}

          {/* Notes — show only when set or editing */}
          {!overlay && (notesValue || editingNotes) && (
            <div className={cn('mt-0.5', savingNotes && 'opacity-50')}>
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
                  className="w-full text-[12px] text-ink bg-surface-subtle border border-brand-400/30 rounded-lg px-2.5 py-1.5 resize-none focus:outline-none focus:ring-2 focus:ring-brand-400/30 placeholder:text-ink-faint"
                />
              ) : (
                <button onClick={startEditNotes} className="w-full text-left">
                  <p className="text-[12px] text-ink-muted italic leading-snug line-clamp-2 hover:text-ink transition-colors">
                    {notesValue}
                  </p>
                </button>
              )}
            </div>
          )}

          {/* Hover ghost actions: + gasto / + notas (only when empty) */}
          {!overlay && costValue == null && !notesValue && !editingNotes && (
            <div className="mt-0.5 flex items-center gap-3 opacity-0 group-hover:opacity-100 transition-opacity">
              <button
                onClick={() => setSheetOpen(true)}
                className="text-[11px] text-ink-faint/60 hover:text-ink transition-colors"
              >
                + gasto
              </button>
              <button
                onClick={startEditNotes}
                className="text-[11px] text-ink-faint/60 hover:text-ink transition-colors"
              >
                + notas
              </button>
            </div>
          )}
        </div>

        {/* Large landscape photo on the right */}
        <button
          type="button"
          onClick={() => !overlay && onFocus?.(place)}
          className="flex-shrink-0 w-[104px] aspect-[4/3] rounded-xl overflow-hidden bg-surface-subtle self-start mt-0.5 transition-[transform] duration-200 active:scale-[0.98]"
          aria-label={place.photo_url ? 'Ver en el mapa' : undefined}
        >
          {place.photo_url ? (
            <img
              src={place.photo_url}
              alt={place.title}
              className="w-full h-full object-cover"
              loading="lazy"
            />
          ) : (
            <div
              className="w-full h-full flex items-center justify-center"
              style={{ background: `${dotColor}18` }}
            >
              <Icon size={28} style={{ color: dotColor }} strokeWidth={1.8} />
            </div>
          )}
        </button>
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
