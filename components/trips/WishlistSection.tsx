'use client'
import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Heart, Plus, X, Trash2, CalendarDays, ChevronDown, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { type Place, type PlaceCategory, type DayWithPlaces } from '@/lib/trips/places'
import { addToWishlist, assignWishlistToDay, deleteWishlistPlace } from '@/app/actions/wishlist'
import { CATEGORY_CONFIG, CATEGORIES } from '@/components/itinerary/categoryConfig'

interface Props {
  tripId: string
  initialWishlist: Place[]
  itinerary: DayWithPlaces[]
  onAssignedToDay: (place: Place, dayId: string) => void
}

export function WishlistSection({ tripId, initialWishlist, itinerary, onAssignedToDay }: Props) {
  const [wishlist, setWishlist] = useState<Place[]>(initialWishlist)
  const [sheetOpen, setSheet]  = useState(false)

  const handleCreated = (place: Place) => {
    setWishlist(prev => [...prev, place])
    setSheet(false)
  }

  const handleAssign = async (place: Place, dayId: string) => {
    setWishlist(prev => prev.filter(p => p.id !== place.id))
    try {
      await assignWishlistToDay(place.id, dayId, tripId)
      const day = itinerary.find(d => d.id === dayId)
      const dayLabel = day?.date
        ? new Date(day.date + 'T00:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
        : `Día ${day?.day_number}`
      onAssignedToDay({ ...place, trip_day_id: dayId }, dayId)
      toast.success(`"${place.title}" añadido al ${dayLabel}`)
    } catch {
      toast.error('No se pudo asignar')
      setWishlist(prev => [...prev, place])
    }
  }

  const handleDelete = async (id: string) => {
    setWishlist(prev => prev.filter(p => p.id !== id))
    try {
      await deleteWishlistPlace(id, tripId)
    } catch {
      toast.error('No se pudo eliminar')
    }
  }

  return (
    <div className="max-w-xl space-y-3">
      {wishlist.length === 0 ? (
        <div className="flex flex-col items-center text-center py-12">
          <div className="w-14 h-14 rounded-2xl bg-surface-subtle flex items-center justify-center mb-4">
            <Heart size={24} className="text-ink-faint" />
          </div>
          <p className="font-display text-display-xs text-ink font-semibold">Lista de deseos vacía</p>
          <p className="text-ink-muted text-sm mt-2 text-balance">
            Guarda lugares que quieras visitar. La IA los tendrá en cuenta al sugerir actividades.
          </p>
        </div>
      ) : (
        wishlist.map(place => (
          <WishCard
            key={place.id}
            place={place}
            itinerary={itinerary}
            onAssign={dayId => handleAssign(place, dayId)}
            onDelete={() => handleDelete(place.id)}
          />
        ))
      )}

      <button
        onClick={() => setSheet(true)}
        className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl border-2 border-dashed border-ink/[0.08] hover:border-brand-400/40 text-sm text-ink-muted hover:text-brand-400 transition-colors"
      >
        <Plus size={16} />
        Añadir lugar
      </button>

      <AddWishSheet
        open={sheetOpen}
        tripId={tripId}
        onClose={() => setSheet(false)}
        onCreated={handleCreated}
      />
    </div>
  )
}

// ─── Wish card ────────────────────────────────────────────────────────────────

function WishCard({ place, itinerary, onAssign, onDelete }: {
  place: Place
  itinerary: DayWithPlaces[]
  onAssign: (dayId: string) => void
  onDelete: () => void
}) {
  const [dayPicker, setDayPicker] = useState(false)
  const [assigning, setAssigning] = useState(false)
  const cfg  = CATEGORY_CONFIG[place.category] ?? CATEGORY_CONFIG.custom
  const Icon = cfg.icon

  const handleAssign = async (dayId: string) => {
    setAssigning(true)
    setDayPicker(false)
    await onAssign(dayId)
    setAssigning(false)
  }

  return (
    <div className="bg-surface rounded-2xl border border-ink/[0.06] shadow-card overflow-hidden group">
      <div className="flex items-start gap-3 p-4">
        <div className={cn('w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5', cfg.bg)}>
          <Icon size={16} className={cfg.text} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-sm text-ink leading-tight truncate">{place.title}</p>
          {place.address && <p className="text-xs text-ink-faint mt-0.5 truncate">{place.address}</p>}
          {place.notes && <p className="text-xs text-ink-muted mt-1 line-clamp-2 leading-relaxed">{place.notes}</p>}
        </div>
        <button
          onClick={onDelete}
          className="p-1.5 rounded-lg text-ink-faint hover:text-red-500 opacity-0 group-hover:opacity-100 transition-[opacity,color] duration-150 flex-shrink-0"
          aria-label="Eliminar"
        >
          <Trash2 size={15} />
        </button>
      </div>

      <div className="border-t border-ink/[0.06] px-4 py-2.5">
        <button
          onClick={() => setDayPicker(v => !v)}
          disabled={assigning}
          className="flex items-center gap-1.5 text-xs text-brand-400 font-medium hover:text-brand-500 transition-colors disabled:opacity-50"
        >
          {assigning
            ? <Loader2 size={12} className="animate-spin" />
            : <CalendarDays size={12} />
          }
          {assigning ? 'Asignando…' : 'Añadir al itinerario'}
          {!assigning && (
            <ChevronDown size={11} className={cn('transition-transform', dayPicker && 'rotate-180')} />
          )}
        </button>

        <AnimatePresence>
          {dayPicker && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="overflow-hidden"
            >
              <div className="flex flex-wrap gap-1.5 mt-2 pb-0.5">
                {itinerary.map(day => (
                  <button
                    key={day.id}
                    onClick={() => handleAssign(day.id)}
                    className="text-xs px-2.5 py-1 rounded-xl bg-surface-subtle hover:bg-brand-50 text-ink-muted hover:text-brand-500 border border-ink/[0.06] hover:border-brand-400/30 transition-colors"
                  >
                    {day.date
                      ? new Date(day.date + 'T00:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
                      : `Día ${day.day_number}`
                    }
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

// ─── Add sheet ────────────────────────────────────────────────────────────────

function AddWishSheet({ open, tripId, onClose, onCreated }: {
  open: boolean
  tripId: string
  onClose: () => void
  onCreated: (place: Place) => void
}) {
  const [name,     setName]     = useState('')
  const [category, setCategory] = useState<PlaceCategory>('attraction')
  const [notes,    setNotes]    = useState('')
  const [saving,   setSaving]   = useState(false)
  const [mounted,  setMounted]  = useState(false)

  useEffect(() => { setMounted(true) }, [])

  const reset = () => { setName(''); setCategory('attraction'); setNotes('') }

  const handleClose = () => { reset(); onClose() }

  const handleSave = async () => {
    if (!name.trim()) { toast.error('Escribe el nombre del lugar'); return }
    setSaving(true)
    try {
      const result = await addToWishlist({
        tripId,
        title: name.trim(),
        category,
        notes: notes.trim() || null,
      })
      onCreated({
        id:              result.id,
        trip_id:         tripId,
        trip_day_id:     null,
        title:           name.trim(),
        category,
        notes:           notes.trim() || null,
        address:         null,
        lat:             null,
        lng:             null,
        google_place_id: null,
        photo_url:       null,
        start_time:      null,
        end_time:        null,
        duration_min:    null,
        cost:            null,
        is_shared:       false,
        split_count:     1,
        segment_note:    null,
        sort_order:      result.sort_order,
      })
      reset()
      toast.success('Lugar guardado en la lista de deseos')
    } catch {
      toast.error('No se pudo guardar')
    } finally {
      setSaving(false)
    }
  }

  const visibleCategories = CATEGORIES.filter(([k]) => k !== 'custom')

  const sheet = (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 z-40"
            onClick={handleClose}
          />
          <motion.div
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 320 }}
            className="fixed bottom-0 inset-x-0 z-50 bg-surface rounded-t-3xl shadow-hero max-w-xl mx-auto max-h-[90vh] flex flex-col"
          >
            {/* Handle + header */}
            <div className="flex-shrink-0 px-5 pt-3 pb-4 border-b border-ink/[0.06]">
              <div className="w-10 h-1 bg-ink/10 rounded-full mx-auto mb-4" />
              <div className="flex items-center justify-between">
                <p className="font-semibold text-ink">Añadir a lista de deseos</p>
                <button onClick={handleClose} className="p-1.5 rounded-full hover:bg-surface-subtle text-ink-faint">
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-ink-muted">Nombre del lugar *</span>
                <input
                  type="text"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleSave()}
                  placeholder="Sagrada Família, Ramen Ichiran…"
                  autoFocus
                  className="w-full px-3 py-2.5 text-sm bg-surface-subtle border border-ink/[0.08] rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-400/30 text-ink"
                />
              </label>

              <div className="space-y-1.5">
                <span className="text-xs font-medium text-ink-muted">Categoría</span>
                <div className="flex flex-wrap gap-2">
                  {visibleCategories.map(([k, cfg]) => {
                    const Icon = cfg.icon
                    return (
                      <button
                        key={k}
                        onClick={() => setCategory(k)}
                        className={cn(
                          'flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium transition-all border',
                          category === k
                            ? cn(cfg.bg, cfg.text, 'border-transparent')
                            : 'bg-surface-subtle text-ink-muted border-ink/[0.06] hover:border-brand-400/30',
                        )}
                      >
                        <Icon size={12} />
                        {cfg.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-ink-muted">Nota (opcional)</span>
                <textarea
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  rows={3}
                  placeholder="Por qué quieres visitar este lugar…"
                  className="w-full text-sm text-ink bg-surface-subtle border border-ink/[0.08] rounded-xl px-3 py-2.5 resize-none focus:outline-none focus:ring-2 focus:ring-brand-400/30 placeholder:text-ink-faint"
                />
              </label>
            </div>

            {/* Footer */}
            <div className="flex-shrink-0 px-5 pb-8 pt-3 border-t border-ink/[0.06]">
              <button
                onClick={handleSave}
                disabled={saving || !name.trim()}
                className="w-full py-4 bg-brand-400 text-white font-semibold rounded-2xl hover:bg-brand-500 disabled:opacity-60 transition-colors"
              >
                {saving ? 'Guardando…' : 'Guardar en lista de deseos'}
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )

  if (!mounted) return null
  return createPortal(sheet, document.body)
}
