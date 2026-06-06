'use client'
import { useState, useRef, useEffect } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical, Trash2, Clock, Check } from 'lucide-react'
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

  // "Visitado" toggle (Wanderlog-style). Persisted per-device in localStorage so
  // it survives reloads without a schema change; can graduate to a DB column later.
  const visitedKey = `tabi:visited:${place.id}`
  const [visited, setVisited] = useState(false)
  useEffect(() => {
    if (typeof window !== 'undefined') setVisited(window.localStorage.getItem(visitedKey) === '1')
  }, [visitedKey])
  const toggleVisited = () => {
    setVisited(prev => {
      const next = !prev
      try { window.localStorage.setItem(visitedKey, next ? '1' : '0') } catch { /* ignore */ }
      return next
    })
  }

  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const currency    = useCurrency()
  const symbol      = currencySymbol(currency)
  const style       = { transform: CSS.Transform.toString(transform), transition }
  const config      = CATEGORY_CONFIG[place.category]
  const Icon        = config.icon
  const dotColor    = config.dot
  // Numbered badge is colour-coded by day (same within a day, distinct between
  // days). Category is still legible via the coloured label + photo.
  const badgeColor  = dayColor ?? dotColor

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
      <div className="flex-shrink-0 pt-3">
        <div
          className="relative z-10 w-10 h-10 rounded-full flex items-center justify-center ring-[3px] ring-surface shadow-sm"
          style={{ background: badgeColor }}
        >
          {orderNumber != null ? (
            <span className="text-[14px] font-bold text-white leading-none tabular-nums">{orderNumber}</span>
          ) : (
            <Icon size={16} className="text-white" strokeWidth={2.4} />
          )}
        </div>
      </div>

      {/* Row body — a defined card with a full-height photo flush right */}
      <div className={cn(
        'flex-1 min-w-0 my-1.5 flex items-stretch rounded-2xl overflow-hidden',
        'bg-surface-muted border border-ink/[0.06] transition-[box-shadow,opacity] duration-200',
        overlay
          ? 'shadow-modal rotate-1 cursor-grabbing'
          : 'shadow-[0_1px_2px_rgba(26,23,20,0.04)] group-hover:shadow-card-hover',
        visited && !overlay && 'opacity-55',
      )}>

        {/* Content */}
        <div className="flex-1 min-w-0 flex flex-col gap-1 py-3 pl-3.5 pr-3">

          {/* Title + actions */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0">
              {!overlay && (
                <button
                  onClick={toggleVisited}
                  aria-label={visited ? 'Marcar como no visitado' : 'Marcar como visitado'}
                  title={visited ? 'Visitado' : 'Marcar como visitado'}
                  className={cn(
                    'flex-shrink-0 mt-[3px] w-[18px] h-[18px] rounded-full border-2 flex items-center justify-center transition-colors',
                    visited
                      ? 'bg-brand-400 border-brand-400 text-white'
                      : 'border-ink/25 text-transparent hover:border-brand-400',
                  )}
                >
                  <Check size={11} strokeWidth={3.5} />
                </button>
              )}
              <p
                className={cn(
                  'text-[15px] font-semibold leading-tight line-clamp-2',
                  visited ? 'line-through text-ink-faint' : 'text-ink',
                  !overlay && onFocus && 'cursor-pointer hover:text-brand-400 transition-colors',
                )}
                onClick={() => !overlay && onFocus?.(place)}
              >
                {place.title}
              </p>
            </div>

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

          {/* Notes — Wanderlog-style: always shows text or a faint placeholder */}
          {!overlay && (
            editingNotes ? (
              <div className={cn('mt-0.5', savingNotes && 'opacity-50')}>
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
              </div>
            ) : notesValue ? (
              <button onClick={startEditNotes} className="mt-0.5 w-full text-left">
                <p className="text-[12px] text-ink-muted italic leading-snug line-clamp-2 hover:text-ink transition-colors">
                  {notesValue}
                </p>
              </button>
            ) : (
              <button onClick={startEditNotes} className="mt-0.5 w-full text-left">
                <p className="text-[12px] text-ink-faint/55 leading-snug hover:text-ink-faint transition-colors">
                  Añadir notas, enlaces, etc. aquí
                </p>
              </button>
            )
          )}

          {/* + gasto — discreet hover affordance when no cost yet */}
          {!overlay && costValue == null && (
            <button
              onClick={() => setSheetOpen(true)}
              className="mt-0.5 self-start text-[11px] text-ink-faint/55 hover:text-ink opacity-0 group-hover:opacity-100 transition-[color,opacity]"
            >
              + gasto
            </button>
          )}
        </div>

        {/* Full-height photo flush to the card's right edge */}
        <button
          type="button"
          onClick={() => !overlay && onFocus?.(place)}
          className="flex-shrink-0 w-[116px] self-stretch min-h-[84px] overflow-hidden bg-surface-subtle group/photo relative"
          aria-label={place.photo_url ? 'Ver detalles' : undefined}
        >
          {place.photo_url ? (
            <>
              <img
                src={place.photo_url}
                alt={place.title}
                className="w-full h-full object-cover transition-transform duration-[400ms] ease-[cubic-bezier(0.4,0,0.2,1)] group-hover/photo:scale-105"
                loading="lazy"
              />
              <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 py-1 text-[10px] font-semibold text-white bg-ink/45 backdrop-blur-sm opacity-0 group-hover/photo:opacity-100 transition-opacity">
                Ver fotos
              </span>
            </>
          ) : (
            <div
              className="w-full h-full flex items-center justify-center"
              style={{ background: `${dotColor}14` }}
            >
              <Icon size={26} style={{ color: dotColor }} strokeWidth={1.7} />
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
