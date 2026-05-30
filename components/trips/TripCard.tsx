'use client'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { MapPin, Calendar } from 'lucide-react'
import { type TripWithStatus } from '@/lib/trips/queries'
import { cn } from '@/lib/utils'

const STATUS_LABELS = { planning: 'Planificando', active: 'En curso', past: 'Pasado' }

const STATUS_STYLES = {
  planning: 'bg-sky-500/90 text-white',
  active:   'bg-emerald-500/90 text-white',
  past:     'bg-black/40 text-white/70',
}

function getDaysUntil(startDate: string): number {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Math.round((new Date(startDate + 'T00:00:00').getTime() - today.getTime()) / 86400000)
}

function getDuration(start: string, end: string): number {
  return Math.round((new Date(end + 'T00:00:00').getTime() - new Date(start + 'T00:00:00').getTime()) / 86400000) + 1
}

interface TripCardProps {
  trip: TripWithStatus
  priority?: boolean
}

export function TripCard({ trip, priority }: TripCardProps) {
  const cityList  = trip.destinations.map(d => d.city).filter(Boolean).join(' · ')
  const dateRange = trip.start_date && trip.end_date
    ? `${new Date(trip.start_date + 'T00:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} — ${new Date(trip.end_date + 'T00:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}`
    : null

  const duration  = trip.start_date && trip.end_date ? getDuration(trip.start_date, trip.end_date) : null
  const daysUntil = trip.start_date && trip.status !== 'past' ? getDaysUntil(trip.start_date) : null
  const countdownLabel =
    daysUntil === null ? null
    : daysUntil <= 0   ? 'Hoy'
    : daysUntil === 1  ? 'Mañana'
    : daysUntil <= 30  ? `${daysUntil}d`
    : null

  return (
    <Link href={`/trips/${trip.id}`} className="block group">
      <motion.article
        whileHover={{ y: -4, transition: { duration: 0.22, ease: [0.23, 1, 0.32, 1] } }}
        whileTap={{ scale: 0.97, transition: { duration: 0.1, ease: [0.4, 0, 0.2, 1] } }}
        className="relative rounded-2xl overflow-hidden shadow-card group-hover:shadow-card-hover transition-shadow duration-250"
        style={{ aspectRatio: '4/5' }}
      >
        {/* Cover */}
        {trip.cover_url ? (
          <img
            src={trip.cover_url}
            alt={trip.title}
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] [@media(hover:hover)]:group-hover:scale-[1.04]"
            loading={priority ? 'eager' : 'lazy'}
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-brand-200 via-brand-300 to-brand-500" />
        )}

        {/* Vignette gradient */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/5" />

        {/* Top badges */}
        <div className="absolute top-3 left-3 right-3 flex items-start justify-between">
          <span className={cn(
            'text-[10px] font-bold px-2.5 py-1 rounded-full backdrop-blur-sm',
            STATUS_STYLES[trip.status],
          )}>
            {STATUS_LABELS[trip.status]}
          </span>

          {countdownLabel && (
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-brand-400 text-white shadow-sm">
              {countdownLabel}
            </span>
          )}
        </div>

        {/* Bottom info */}
        <div className="absolute inset-x-0 bottom-0 px-4 pb-4 pt-12">
          {duration && (
            <p className="text-[10px] font-semibold text-white/40 uppercase tracking-[0.1em] mb-1">
              {duration} {duration === 1 ? 'día' : 'días'}
            </p>
          )}

          <h3 className="font-display text-base font-bold text-white leading-snug line-clamp-2 mb-2.5">
            {trip.title}
          </h3>

          <div className="space-y-1">
            {cityList && (
              <div className="flex items-center gap-1.5 text-white/65 text-[11px]">
                <MapPin size={10} className="flex-shrink-0 text-brand-300" />
                <span className="truncate">{cityList}</span>
              </div>
            )}
            {dateRange && (
              <div className="flex items-center gap-1.5 text-white/45 text-[11px]">
                <Calendar size={10} className="flex-shrink-0" />
                <span>{dateRange}</span>
              </div>
            )}
          </div>
        </div>
      </motion.article>
    </Link>
  )
}
