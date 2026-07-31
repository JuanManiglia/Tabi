'use client'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { motion, AnimatePresence } from 'framer-motion'
import { ArrowLeft, Settings, Share2, MapPin, Calendar, BedDouble, Eye } from 'lucide-react'
import { toast } from 'sonner'
import { type TripWithStatus } from '@/lib/trips/queries'

const STATUS_LABELS = { planning: 'Planificando', active: 'En curso', past: 'Pasado' }
const STATUS_DOT = {
  planning: 'bg-sky-400',
  active:   'bg-emerald-400',
  past:     'bg-ink-faint',
}

interface Props {
  trip: TripWithStatus
  /** Ronda I — false para un colaborador 'viewer': oculta el link a Ajustes
   *  del viaje y muestra el badge "Solo lectura". */
  canEdit: boolean
}

export function TripDetailHeader({ trip, canEdit }: Props) {
  const heroRef = useRef<HTMLDivElement>(null)
  const [compact, setCompact] = useState(false)

  useEffect(() => {
    const onScroll = () => {
      const heroBottom = heroRef.current?.getBoundingClientRect().bottom ?? 200
      setCompact(heroBottom < 64)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const cityList  = trip.destinations.map(d => d.city).filter(Boolean).join(' · ')
  const dateRange = trip.start_date && trip.end_date
    ? `${new Date(trip.start_date + 'T00:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} — ${new Date(trip.end_date + 'T00:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })}`
    : null
  const duration = trip.start_date && trip.end_date
    ? Math.round((new Date(trip.end_date + 'T00:00:00').getTime() - new Date(trip.start_date + 'T00:00:00').getTime()) / 86400000) + 1
    : null
  const destCount = trip.destinations.length

  const handleShare = async () => {
    try {
      const url = trip.is_public && trip.share_token
        ? `${window.location.origin}/share/${trip.share_token}`
        : window.location.href
      await navigator.clipboard.writeText(url)
      if (trip.is_public && trip.share_token) {
        toast.success('Enlace público copiado')
      } else {
        toast.success('Enlace copiado · Activa "Compartir" en Ajustes para compartir de forma pública')
      }
    } catch {
      toast.error('No se pudo copiar el enlace')
    }
  }

  return (
    <>
      {/* ── Hero ────────────────────────────────────────────── */}
      {/* Hero height auto-extends by the safe-area inset so the cover photo
          actually paints under the status bar (edge-to-edge) instead of leaving
          a dark band above it. */}
      <div
        ref={heroRef}
        className="relative"
        style={{ height: 'calc(260px + var(--tabi-safe-top))' }}
      >
        {/* Cover photo */}
        <div className="absolute inset-0 overflow-hidden">
          {trip.cover_url ? (
            <img
              src={trip.cover_url}
              alt={trip.title}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-brand-200 via-brand-300 to-brand-400" />
          )}
        </div>

        {/* Lighter scrim — only bottom 60% */}
        <div className="absolute inset-0 bg-gradient-to-t from-ink/75 via-ink/20 to-transparent" />

        {/* Top actions — clear status bar so icons don't hide under the notch */}
        <div className="absolute top-0 left-0 right-0 flex items-center justify-between px-4 pt-4 md:px-6 safe-top">
          <Link
            href="/trips"
            className="flex items-center justify-center w-8 h-8 rounded-full glass text-ink hover:bg-white/80 transition-colors"
            aria-label="Volver"
          >
            <ArrowLeft size={16} />
          </Link>
          <div className="flex items-center gap-2">
            <button
              onClick={handleShare}
              className="flex items-center justify-center w-8 h-8 rounded-full glass text-ink hover:bg-white/80 transition-colors"
              aria-label="Compartir"
            >
              <Share2 size={14} />
            </button>
            {canEdit && (
              <Link
                href={`/trips/${trip.id}/settings`}
                className="flex items-center justify-center w-8 h-8 rounded-full glass text-ink hover:bg-white/80 transition-colors"
                aria-label="Ajustes"
              >
                <Settings size={14} />
              </Link>
            )}
          </div>
        </div>

        {/* Bottom content */}
        <div className="absolute bottom-0 left-0 right-0 px-4 pb-4 md:px-6">
          {/* Status pill */}
          <div className="flex items-center gap-2 mb-1.5">
            <span className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[trip.status]}`} />
            <span className="text-white/70 text-xs font-medium">{STATUS_LABELS[trip.status]}</span>
            {!canEdit && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-white/90 bg-white/15 backdrop-blur-sm px-2 py-0.5 rounded-full border border-white/10">
                <Eye size={10} />
                Solo lectura
              </span>
            )}
          </div>

          <h1 className="font-display text-xl md:text-2xl text-white font-bold leading-tight text-balance max-w-lg mb-2">
            {trip.title}
          </h1>

          {/* Stats pills */}
          <div className="flex flex-wrap items-center gap-2">
            {duration && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-white/80 bg-white/10 backdrop-blur-sm px-2.5 py-0.5 rounded-full border border-white/10">
                <BedDouble size={9} />
                {duration} {duration === 1 ? 'día' : 'días'}
              </span>
            )}
            {destCount > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-white/80 bg-white/10 backdrop-blur-sm px-2.5 py-0.5 rounded-full border border-white/10">
                <MapPin size={9} />
                {destCount} {destCount === 1 ? 'destino' : 'destinos'}
              </span>
            )}
            {dateRange && (
              <span className="inline-flex items-center gap-1 text-[11px] text-white/60 px-2.5 py-0.5 rounded-full">
                <Calendar size={9} />
                {dateRange}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* ── Compact sticky bar ───────────────────────────────── */}
      <AnimatePresence>
        {compact && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="fixed top-0 left-0 right-0 md:left-[240px] z-30 bg-surface/95 backdrop-blur-md border-b border-ink/[0.07] px-4 py-2.5 flex items-center gap-3 safe-top"
          >
            <Link href="/trips" className="p-1.5 rounded-lg text-ink-muted hover:text-ink transition-colors flex-shrink-0">
              <ArrowLeft size={16} />
            </Link>
            <span className="flex-1 text-sm font-semibold text-ink truncate">{trip.title}</span>
            {cityList && <span className="hidden md:block text-xs text-ink-faint truncate max-w-[200px]">{cityList}</span>}
            {canEdit && (
              <Link href={`/trips/${trip.id}/settings`} className="p-1.5 rounded-lg text-ink-muted hover:text-ink transition-colors flex-shrink-0" aria-label="Ajustes">
                <Settings size={15} />
              </Link>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
