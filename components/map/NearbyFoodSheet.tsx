'use client'
import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { X, Plus, Star, Loader2, Utensils, Check, ChevronDown } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { type DayWithPlaces, type Place } from '@/lib/trips/places'
import { searchNearbyFood, type FoodSuggestion } from '@/app/actions/ai'
import { createPlace, afterPlaceCreated } from '@/app/actions/places'
import { cacheGet, cacheSet } from '@/lib/cache/clientStore'

const FOOD_NS  = 'nearbyfood'
const FOOD_TTL = 7 * 24 * 60 * 60 * 1000

interface Props {
  open: boolean
  center: { lat: number; lng: number } | null
  days: DayWithPlaces[]
  tripId: string
  /** When set, places are added to this day (per-day mode, no day picker). */
  fixedDayId?: string
  onClose: () => void
  onAdded: (dayId: string, place: Place) => void
}

export function NearbyFoodSheet({ open, center, days, tripId, fixedDayId, onClose, onAdded }: Props) {
  const [mounted, setMounted] = useState(false)
  const [loading, setLoading] = useState(false)
  const [results, setResults] = useState<FoodSuggestion[]>([])
  const [dayId,   setDayId]   = useState(fixedDayId ?? days[0]?.id ?? '')
  const [adding,  setAdding]  = useState<string | null>(null)
  const [added,   setAdded]   = useState<Set<string>>(new Set())

  useEffect(() => { setMounted(true) }, [])
  useEffect(() => { if (fixedDayId) setDayId(fixedDayId) }, [fixedDayId])

  useEffect(() => {
    if (!open || !center) return
    setAdded(new Set())
    // Device cache hit → no Nearby Search call.
    const key = `${center.lat.toFixed(3)},${center.lng.toFixed(3)}`
    const cached = cacheGet<FoodSuggestion[]>(FOOD_NS, key)
    if (cached) { setResults(cached); setLoading(false); return }
    setLoading(true); setResults([])
    searchNearbyFood(center.lat, center.lng)
      .then(r => { setResults(r); if (r.length) cacheSet(FOOD_NS, key, r, FOOD_TTL) })
      .catch(() => toast.error('No se pudo buscar restaurantes'))
      .finally(() => setLoading(false))
  }, [open, center?.lat, center?.lng]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleAdd = async (f: FoodSuggestion) => {
    const target = days.find(d => d.id === dayId) ?? days[0]
    if (!target) { toast.error('No hay días en el viaje'); return }
    setAdding(f.placeId)
    const maxSort = target.places.length ? Math.max(...target.places.map(p => p.sort_order)) : 0
    try {
      const { id } = await createPlace({
        tripId, dayId: target.id, title: f.name, category: 'food', maxSortOrder: maxSort,
        address: f.address, lat: f.lat, lng: f.lng, googlePlaceId: f.placeId, photoUrl: f.photoUrl ?? undefined,
      })
      // XP/insignias/plantilla fuera del camino crítico (sin esperar).
      afterPlaceCreated(tripId).catch(() => {})
      onAdded(target.id, {
        id, trip_id: tripId, trip_day_id: target.id, title: f.name, category: 'food',
        notes: null, address: f.address, lat: f.lat, lng: f.lng, google_place_id: f.placeId, photo_url: f.photoUrl,
        start_time: null, end_time: null, duration_min: null, duration_source: null, cost: null, is_shared: false, split_count: 1, paid_by: null,
        segment_note: null, starred: false, next_mode: null, sort_order: maxSort + 1,
      })
      setAdded(prev => new Set(prev).add(f.placeId))
      toast.success(`"${f.name}" añadido`)
    } catch (e) {
      const msg = e instanceof Error ? e.message : ''
      toast.error(msg.startsWith('UPGRADE_REQUIRED') ? 'Has alcanzado el límite de lugares' : 'No se pudo añadir')
    } finally {
      setAdding(null)
    }
  }

  const sheet = (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 z-40" onClick={onClose}
          />
          <motion.div
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 320 }}
            className="fixed bottom-0 inset-x-0 z-50 bg-surface rounded-t-3xl shadow-hero max-w-xl mx-auto max-h-[85vh] flex flex-col"
          >
            {/* Header */}
            <div className="flex-shrink-0 px-5 pt-3 pb-3 border-b border-ink/[0.06]">
              <div className="w-10 h-1 bg-ink/10 rounded-full mx-auto mb-3" />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Utensils size={16} className="text-brand-400 flex-shrink-0" />
                  <p className="font-semibold text-ink">Comer cerca</p>
                </div>
                <button onClick={onClose} className="p-1.5 rounded-full hover:bg-surface-subtle text-ink-faint"><X size={18} /></button>
              </div>
              {/* Day picker (only when not anchored to a specific day) */}
              {!fixedDayId && days.length > 0 && (
                <div className="relative mt-3">
                  <select
                    value={dayId}
                    onChange={e => setDayId(e.target.value)}
                    className="w-full appearance-none pl-3 pr-8 py-2 text-[13px] bg-surface-subtle border border-ink/[0.08] rounded-xl text-ink focus:outline-none focus:ring-2 focus:ring-brand-400/30"
                  >
                    {days.map((d, i) => (
                      <option key={d.id} value={d.id}>
                        Añadir al Día {i + 1}{d.date ? ` · ${new Date(d.date + 'T00:00:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })}` : ''}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-faint pointer-events-none" />
                </div>
              )}
            </div>

            {/* List */}
            <div className="flex-1 overflow-y-auto px-3 py-3">
              {loading ? (
                <div className="flex items-center justify-center py-12 text-ink-faint">
                  <Loader2 size={18} className="animate-spin mr-2" /><span className="text-sm">Buscando restaurantes…</span>
                </div>
              ) : results.length === 0 ? (
                <p className="text-center text-sm text-ink-faint py-12">No se encontraron restaurantes cerca.</p>
              ) : (
                <div className="space-y-2">
                  {results.map(f => {
                    const isAdded = added.has(f.placeId)
                    return (
                      <div key={f.placeId} className="flex items-stretch gap-3 p-2 rounded-2xl border border-ink/[0.06] bg-surface">
                        <div className="flex-shrink-0 w-16 h-16 rounded-xl overflow-hidden bg-surface-subtle">
                          {f.photoUrl
                            ? <img src={f.photoUrl} alt={f.name} className="w-full h-full object-cover" loading="lazy" />
                            : <div className="w-full h-full flex items-center justify-center"><Utensils size={20} className="text-ink-faint" /></div>}
                        </div>
                        <div className="flex-1 min-w-0 flex flex-col justify-center gap-0.5">
                          <p className="text-[13.5px] font-semibold text-ink leading-tight line-clamp-1">{f.name}</p>
                          <p className="flex items-center gap-1.5 text-[11.5px] text-ink-faint flex-wrap">
                            {f.rating != null && (
                              <span className="inline-flex items-center gap-0.5 text-amber-500 font-medium">
                                <Star size={10} fill="currentColor" />{f.rating.toFixed(1)}
                                {f.ratingCount != null && <span className="text-ink-faint font-normal">({f.ratingCount.toLocaleString('es-ES')})</span>}
                              </span>
                            )}
                            {f.priceLevel && <span>· {f.priceLevel}</span>}
                            {f.cuisine && <span className="truncate">· {f.cuisine}</span>}
                          </p>
                          <div className="flex items-center gap-2 mt-0.5">
                            <a
                              href={`https://www.google.com/search?q=${encodeURIComponent(f.name + ' tabelog')}`}
                              target="_blank" rel="noopener noreferrer"
                              className="text-[11px] font-medium text-orange-600 dark:text-orange-300 hover:underline"
                            >
                              🍜 Tabelog
                            </a>
                          </div>
                        </div>
                        <button
                          onClick={() => handleAdd(f)}
                          disabled={isAdded || adding === f.placeId}
                          className={cn(
                            'flex-shrink-0 self-center inline-flex items-center gap-1 px-3 py-2 rounded-xl text-[12px] font-semibold transition-colors',
                            isAdded ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300' : 'bg-brand-400 text-white hover:bg-brand-500',
                          )}
                        >
                          {adding === f.placeId ? <Loader2 size={13} className="animate-spin" />
                            : isAdded ? <><Check size={13} />Añadido</>
                            : <><Plus size={13} />Añadir</>}
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )

  if (!mounted) return null
  return createPortal(sheet, document.body)
}
