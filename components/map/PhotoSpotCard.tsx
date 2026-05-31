'use client'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { X, Camera, MapPin, Flag, CheckCircle2 } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { type PhotoSpot, markPhotoSpotVisited, reportPhotoSpot } from '@/app/actions/photoSpots'

interface Props {
  spot: PhotoSpot | null
  onClose: () => void
}

const EASE = [0.23, 1, 0.32, 1] as const

const TIME_LABEL: Record<string, string> = {
  sunrise:    'Amanecer',
  morning:    'Mañana',
  noon:       'Mediodía',
  afternoon:  'Tarde',
  sunset:     'Atardecer',
  blue_hour:  'Hora azul',
  night:      'Noche',
}

export function PhotoSpotCard({ spot, onClose }: Props) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => { setMounted(true) }, [])
  const [marking, setMarking]   = useState(false)
  const [visited, setVisited]   = useState(false)
  const [reporting, setReporting] = useState(false)

  useEffect(() => { setVisited(false) }, [spot?.id])

  const handleMarkVisited = async () => {
    if (!spot || visited) return
    setMarking(true)
    try {
      await markPhotoSpotVisited(spot.id)
      setVisited(true)
      toast.success('¡Marcado como visitado! +20 XP')
    } catch {
      toast.error('No se pudo marcar')
    } finally {
      setMarking(false)
    }
  }

  const handleReport = async () => {
    if (!spot) return
    if (!confirm('¿Reportar este photo spot como inapropiado o incorrecto?')) return
    setReporting(true)
    try {
      await reportPhotoSpot(spot.id, 'inappropriate')
      toast.success('Gracias por reportar. Lo revisamos.')
      onClose()
    } catch {
      toast.error('No se pudo enviar el reporte')
    } finally {
      setReporting(false)
    }
  }

  const content = (
    <AnimatePresence>
      {spot && (
        <div
          data-tabi-version="photo-spot-card-v1"
          className="fixed left-1/2 -translate-x-1/2 z-[65] w-full max-w-[420px] px-3 pointer-events-none"
          style={{ top: 'calc(env(safe-area-inset-top, 0px) + 76px)' }}
        >
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0,   scale: 1    }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ duration: 0.24, ease: EASE }}
            className="bg-surface/97 backdrop-blur-xl rounded-2xl border border-ink/10 shadow-modal overflow-hidden pointer-events-auto"
          >
            {/* Photo */}
            <div className="relative aspect-[4/3] bg-surface-subtle">
              <img src={spot.photo_url} alt={spot.caption ?? 'Photo spot'} className="absolute inset-0 w-full h-full object-cover" />
              <div className="absolute inset-x-0 top-0 h-12 bg-gradient-to-b from-black/30 to-transparent" />
              <button
                onClick={onClose}
                aria-label="Cerrar"
                className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/40 backdrop-blur-sm text-white flex items-center justify-center hover:bg-black/55 transition-colors"
              >
                <X size={14} />
              </button>
              <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-semibold text-white bg-violet-500/85 backdrop-blur-sm">
                <Camera size={10} />
                Photo spot
              </span>
            </div>

            {/* Content */}
            <div className="p-3 flex flex-col gap-2">
              {spot.caption && (
                <p className="text-[13px] text-ink leading-snug">{spot.caption}</p>
              )}
              <div className="flex items-center gap-2 flex-wrap text-[11px] text-ink-faint">
                {spot.best_time_of_day && (
                  <span className="inline-flex items-center gap-1 text-violet-500 dark:text-violet-300 font-medium">
                    <MapPin size={10} />
                    Mejor a {TIME_LABEL[spot.best_time_of_day] ?? spot.best_time_of_day}
                  </span>
                )}
                {spot.distance_km != null && (
                  <span className="tabular-nums">
                    {spot.distance_km < 1
                      ? `${Math.round(spot.distance_km * 1000)} m`
                      : `${spot.distance_km.toFixed(1)} km`}
                  </span>
                )}
                <span className="text-ink-faint/40">·</span>
                <span>{spot.visit_count} {spot.visit_count === 1 ? 'visita' : 'visitas'}</span>
              </div>
              {spot.tags.length > 0 && (
                <div className="flex items-center gap-1 flex-wrap">
                  {spot.tags.slice(0, 5).map(t => (
                    <span key={t} className="text-[10.5px] px-1.5 py-0.5 rounded-md bg-ink/[0.06] text-ink-muted">
                      #{t}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-1.5 mt-1">
                <button
                  onClick={handleMarkVisited}
                  disabled={marking || visited}
                  className={cn(
                    'flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-[12px] font-semibold transition-colors disabled:opacity-60',
                    visited
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                      : 'bg-violet-500 text-white hover:bg-violet-600',
                  )}
                >
                  {visited ? <><CheckCircle2 size={12} />Visitado</> : <><MapPin size={12} />Marcar visitado</>}
                </button>
                <button
                  onClick={handleReport}
                  disabled={reporting}
                  title="Reportar"
                  aria-label="Reportar"
                  className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-ink-faint hover:text-red-500 hover:bg-red-500/10 transition-colors"
                >
                  <Flag size={13} />
                </button>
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
