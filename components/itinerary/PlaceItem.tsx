'use client'
import { useState, useRef } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical, Trash2, Clock, MapPin } from 'lucide-react'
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
      <div className="flex-shrink-0 pt-3 flex flex-col items-center">
        <div
          className="relative z-10 w-8 h-8 rounded-full flex items-center justify-center shadow-sm ring-[3px] ring-surface"
          style={{ background: accent }}
        >
          <span className="text-[11px] font-bold text-white leading-none">{orderNumber ?? '·'}</span>
        </div>
      </div>

      {/* ── Card ── */}
      <div
        className={cn(
          'flex-1 min-w-0 bg-surface rounded-2xl overflow-hidden group transition-shadow duration-200',
          overlay ? 'shadow-modal rotate-1 cursor-grabbing' : 'shadow-sm hover:shadow-md border border-ink/[0.07]',
        )}
      >
        <div className="flex min-h-[100px]">

          {/* ── Left: photo strip ── */}
          {place.photo_url ? (
            <div className="flex-shrink-0 w-[108px] relative overflow-hidden">
              <img
                src={place.photo_url}
                alt={place.title}
                className="absolute inset-0 w-full h-full object-cover"
                loading="lazy"
              />
              {/* subtle gradient over photo for readability */}
              <div className="absolute inset-0 bg-gradient-to-r from-black/10 to-transparent" />
            </div>
          ) : (
            /* Color accent bar when no photo */
            <div
              className="flex-shrink-0 w-1.5 self-stretch"
              style={{ background: accent }}
            />
          )}

          {/* ── Right: content ── */}
          <div className="flex-1 min-w-0 px-3.5 py-3 flex flex-col gap-1">

            {/* Row 1: category chip + actions */}
            <div className="flex items-center justify-between gap-2">
              <span className={cn(
                'inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full',
                config.bg, config.text,
              )}>
                <Icon size={9} />
                {config.label}
              </span>

              {/* Actions */}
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

            {/* Row 2: title */}
            <p
              className={cn(
                'text-[14px] font-bold text-ink leading-snug',
                !overlay && onFocus && 'cursor-pointer hover:text-brand-400 transition-colors',
              )}
              onClick={() => !overlay && onFocus?.(place)}
            >
              {place.title}
            </p>

            {/* Row 3: address */}
            {place.address && (
              <div className="flex items-center gap-1">
                <MapPin size={10} className="text-ink-faint flex-shrink-0" />
                {place.google_place_id ? (
                  <a
                    href={`https://www.google.com/maps/place/?q=place_id:${place.google_place_id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] text-ink-faint truncate hover:text-brand-400 transition-colors"
                    onClick={e => e.stopPropagation()}
                  >
                    {place.address}
                  </a>
                ) : (
                  <p className="text-[11px] text-ink-faint truncate">{place.address}</p>
                )}
              </div>
            )}

            {/* Row 4: time + duration */}
            {(place.start_time || place.duration_min) && (
              <div className="flex items-center gap-2 flex-wrap">
                {place.start_time && (
                  <div className="flex items-center gap-1">
                    <Clock size={10} className="text-ink-faint" />
                    <span className="text-[11px] text-ink-faint">
                      {place.start_time.slice(0, 5)}
                      {place.end_time && ` — ${place.end_time.slice(0, 5)}`}
                    </span>
                  </div>
                )}
                {place.duration_min && (
                  <span className="text-[11px] text-ink-faint/70">
                    ~{fmtDuration(place.duration_min)}
                  </span>
                )}
              </div>
            )}

            {/* Row 5: notes */}
            {!overlay && (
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
                    className="w-full text-sm text-ink bg-surface-subtle border border-brand-400/30 rounded-xl px-3 py-2 resize-none focus:outline-none focus:ring-2 focus:ring-brand-400/30 placeholder:text-ink-faint"
                  />
                ) : notesValue ? (
                  <button onClick={startEditNotes} className="w-full text-left">
                    <p className="text-[12px] text-ink-muted leading-relaxed line-clamp-2 hover:text-ink transition-colors">
                      {notesValue}
                    </p>
                  </button>
                ) : (
                  <button
                    onClick={startEditNotes}
                    className="text-[12px] text-ink-faint/50 hover:text-ink-faint transition-colors text-left"
                  >
                    Añadir notas…
                  </button>
                )}
              </div>
            )}

            {/* Row 6: cost */}
            {!overlay && (
              <div className="mt-auto pt-1">
                {costValue != null ? (
                  <button onClick={() => setSheetOpen(true)}>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full ring-1 ring-emerald-200 hover:bg-emerald-100 transition-colors">
                      {symbol} {fmtCost(costValue)}
                      {isShared && <span className="font-normal text-emerald-500">÷{splitCount}</span>}
                    </span>
                  </button>
                ) : (
                  <button onClick={() => setSheetOpen(true)}>
                    <span className="text-[11px] text-ink-faint/40 hover:text-ink-faint transition-colors">
                      + gasto
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>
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
