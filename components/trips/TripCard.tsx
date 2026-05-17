'use client'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { MapPin, Calendar } from 'lucide-react'
import { type TripWithStatus } from '@/lib/trips/queries'
import { cn } from '@/lib/utils'

const STATUS_LABELS = { planning: 'Planificando', active: 'En curso', past: 'Pasado' }

const STATUS_COLORS = {
  planning: 'bg-sky-50 text-sky-600 ring-1 ring-sky-200',
  active:   'bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200',
  past:     'bg-surface-subtle text-ink-faint ring-1 ring-ink/[0.07]',
}

function getDaysUntil(startDate: string): number {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Math.round((new Date(startDate + 'T00:00:00').getTime() - today.getTime()) / 86400000)
}

interface TripCardProps {
  trip: TripWithStatus
  priority?: boolean
}

export function TripCard({ trip, priority }: TripCardProps) {
  const cityList  = trip.destinations.map(d => d.city).join(' · ')
  const dateRange = trip.start_date && trip.end_date
    ? `${new Date(trip.start_date + 'T00:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} — ${new Date(trip.end_date + 'T00:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })}`
    : 'Sin fechas'

  const daysUntil = trip.start_date && trip.status !== 'past' ? getDaysUntil(trip.start_date) : null
  const countdownLabel =
    daysUntil === null    ? null
    : daysUntil <= 0      ? 'Hoy'
    : daysUntil === 1     ? 'Mañana'
    : daysUntil <= 30     ? `En ${daysUntil} días`
    : null

  return (
    <Link href={`/trips/${trip.id}`} className="block group">
      <motion.article
        whileHover={{ y: -3 }}
        transition={{ duration: 0.2, ease: [0.4, 0, 0.2, 1] }}
        className="bg-white rounded-2xl overflow-hidden shadow-card group-hover:shadow-card-hover transition-shadow duration-250"
      >
        {/* Photo — 16:9 */}
        <div className="relative overflow-hidden" style={{ aspectRatio: '16/9' }}>
          {trip.cover_url ? (
            <motion.img
              src={trip.cover_url}
              alt={trip.title}
              className="w-full h-full object-cover"
              whileHover={{ scale: 1.05 }}
              transition={{ duration: 0.5, ease: [0.4, 0, 0.2, 1] }}
              loading={priority ? 'eager' : 'lazy'}
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-brand-100 via-brand-200 to-brand-300" />
          )}

          {countdownLabel && (
            <span className="absolute top-2.5 right-2.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-brand-400/90 text-white backdrop-blur-sm">
              {countdownLabel}
            </span>
          )}
        </div>

        {/* Info — white area below photo */}
        <div className="px-3.5 py-3">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-ink leading-snug line-clamp-1 flex-1">
              {trip.title}
            </h3>
            <span className={cn('flex-shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full', STATUS_COLORS[trip.status])}>
              {STATUS_LABELS[trip.status]}
            </span>
          </div>

          <div className="flex items-center gap-3 mt-1.5 text-[11px] text-ink-faint">
            {cityList && (
              <span className="flex items-center gap-1 truncate">
                <MapPin size={10} className="flex-shrink-0" />
                {cityList}
              </span>
            )}
            <span className="flex items-center gap-1 flex-shrink-0">
              <Calendar size={10} />
              {dateRange}
            </span>
          </div>
        </div>
      </motion.article>
    </Link>
  )
}
