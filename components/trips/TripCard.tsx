'use client'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { MapPin, Calendar, Users } from 'lucide-react'
import { type TripWithStatus } from '@/lib/trips/queries'
import { cn } from '@/lib/utils'

export const STATUS_LABELS = { planning: 'Planificando', active: 'En curso', past: 'Pasado' }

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
  const daysUntil = trip.start_date && trip.status === 'planning' ? getDaysUntil(trip.start_date) : null
  const countdownLabel =
    daysUntil === null ? null
    : daysUntil <= 0   ? 'Hoy'
    : daysUntil === 1  ? 'Mañana'
    : daysUntil <= 30  ? `${daysUntil}d`
    : null

  return (
    <Link href={`/trips/${trip.id}`} className="block group">
      <motion.article
        whileHover={{ y: -2, transition: { duration: 0.18, ease: [0.4, 0, 0.2, 1] } }}
        whileTap={{ scale: 0.985, transition: { duration: 0.1, ease: [0.4, 0, 0.2, 1] } }}
        className="overflow-hidden rounded-2xl border border-ink/[0.06] bg-surface shadow-card-rest transition-[box-shadow,border-color] duration-200 group-hover:border-ink/[0.12] group-hover:shadow-card-hover"
      >
        {/* Cover */}
        <div className="relative overflow-hidden" style={{ aspectRatio: '16/10' }}>
          {trip.cover_url ? (
            <img
              src={trip.cover_url}
              alt={trip.title}
              className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.4,0,0.2,1)] [@media(hover:hover)]:group-hover:scale-[1.03]"
              loading={priority ? 'eager' : 'lazy'}
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-brand-200 via-brand-300 to-brand-400" />
          )}

          {/* Top badges */}
          <div className="absolute inset-x-2.5 top-2.5 flex items-start justify-between">
            <div className="flex items-center gap-1.5">
              <span className={cn(
                'rounded-md px-2 py-0.5 text-[10px] font-semibold backdrop-blur-sm',
                STATUS_STYLES[trip.status],
              )}>
                {STATUS_LABELS[trip.status]}
              </span>
              {trip.shared_role && (
                <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/90 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
                  <Users size={10} />
                  Compartido
                </span>
              )}
            </div>

            {countdownLabel && (
              <span className="rounded-md bg-brand-400 px-2 py-0.5 text-[10px] font-semibold text-white">
                {countdownLabel}
              </span>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="px-3.5 py-3">
          <h3 className="mb-1.5 line-clamp-1 font-display text-[17px] font-bold leading-snug text-ink">
            {trip.title}
          </h3>

          <div className="space-y-1">
            {cityList && (
              <div className="flex items-center gap-1.5 text-[12px] text-ink-muted">
                <MapPin size={13} className="flex-shrink-0 text-brand-400" />
                <span className="truncate">{cityList}</span>
              </div>
            )}
            {dateRange && (
              <div className="flex items-center gap-1.5 text-[12px] text-ink-faint">
                <Calendar size={13} className="flex-shrink-0" />
                <span>{dateRange}</span>
                {duration && (
                  <span className="text-ink-faint/80">· {duration} {duration === 1 ? 'día' : 'días'}</span>
                )}
              </div>
            )}
          </div>
        </div>
      </motion.article>
    </Link>
  )
}
