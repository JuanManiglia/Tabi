'use client'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { X, Navigation } from 'lucide-react'
import { cn } from '@/lib/utils'
import { type Place } from '@/lib/trips/places'
import { CATEGORY_CONFIG } from '@/components/itinerary/categoryConfig'

interface Props {
  place: Place | null
  dayIndex: number
  onClose: () => void
  onNavigate?: (place: Place) => void
  onSeeDetails?: (place: Place) => void
}

const EASE = [0.23, 1, 0.32, 1] as const

export function PlaceInfoCard({ place, dayIndex, onClose, onNavigate, onSeeDetails }: Props) {
  const cfg  = place ? CATEGORY_CONFIG[place.category] : null
  const Icon = cfg?.icon

  const [mounted, setMounted] = useState(false)
  useEffect(() => { setMounted(true) }, [])

  const content = (
    <AnimatePresence>
      {place && (
        <div
          data-tabi-version="place-info-card-v3"
          className="fixed left-1/2 -translate-x-1/2 z-[60] w-full max-w-[380px] px-3 pointer-events-none"
          style={{ top: 'calc(env(safe-area-inset-top, 0px) + 76px)' }}
        >
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0,   scale: 1    }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ duration: 0.24, ease: EASE }}
            className="bg-surface/97 backdrop-blur-xl rounded-2xl border border-ink/10 shadow-modal overflow-hidden pointer-events-auto"
          >
            <div className="flex items-stretch gap-3 p-3">
              {/* Photo */}
              <div className="flex-shrink-0 w-[88px] h-[88px] rounded-xl overflow-hidden bg-surface-subtle">
                {place.photo_url ? (
                  <img src={place.photo_url} alt={place.title} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center" style={{ background: `${cfg!.dot}18` }}>
                    {Icon && <Icon size={28} style={{ color: cfg!.dot }} strokeWidth={1.8} />}
                  </div>
                )}
              </div>

              {/* Content */}
              <div className="flex-1 min-w-0 flex flex-col gap-0.5 py-0.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[14px] font-semibold text-ink leading-tight line-clamp-2">{place.title}</p>
                  <button
                    onClick={onClose}
                    aria-label="Cerrar"
                    className="flex-shrink-0 p-1 -mt-0.5 -mr-0.5 rounded-md text-ink-faint hover:text-ink hover:bg-ink/[0.06] transition-colors"
                  >
                    <X size={14} />
                  </button>
                </div>
                <p className="text-[11.5px] leading-tight">
                  <span className="font-medium" style={{ color: cfg!.dot }}>{cfg!.label}</span>
                  {place.start_time && (
                    <span className="text-ink-faint">
                      <span className="text-ink-faint/40 mx-1.5">·</span>
                      {place.start_time.slice(0, 5)}
                    </span>
                  )}
                  {dayIndex >= 0 && (
                    <span className="text-ink-faint">
                      <span className="text-ink-faint/40 mx-1.5">·</span>
                      Día {dayIndex + 1}
                    </span>
                  )}
                </p>
                {place.address && (
                  <p className="text-[11px] text-ink-faint truncate mt-0.5">{place.address.split(',')[0]}</p>
                )}
                <div className="flex items-center gap-1.5 mt-auto pt-1.5">
                  <button
                    onClick={() => onNavigate?.(place)}
                    className={cn(
                      'flex-1 inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg text-[11.5px] font-semibold transition-colors',
                      'bg-brand-400 text-white hover:bg-brand-500',
                    )}
                  >
                    <Navigation size={11} />
                    Cómo llegar
                  </button>
                  {onSeeDetails && (
                    <button
                      onClick={() => onSeeDetails(place)}
                      className="flex-1 inline-flex items-center justify-center px-3 py-1.5 rounded-lg text-[11.5px] font-medium text-ink-muted hover:text-ink bg-ink/[0.04] hover:bg-ink/[0.08] transition-colors"
                    >
                      Ver detalles
                    </button>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )

  if (!mounted) return null
  return createPortal(content, document.body)
}
