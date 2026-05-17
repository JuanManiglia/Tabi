'use client'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { MapPin, Calendar, ArrowRight, Clock } from 'lucide-react'
import { type TripWithStatus } from '@/lib/trips/queries'

function getDaysUntil(startDate: string): number {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Math.round((new Date(startDate + 'T00:00:00').getTime() - today.getTime()) / 86400000)
}

function getDuration(start: string, end: string): number {
  const s = new Date(start + 'T00:00:00')
  const e = new Date(end   + 'T00:00:00')
  return Math.round((e.getTime() - s.getTime()) / 86400000) + 1
}

export function HeroTrip({ trip }: { trip: TripWithStatus }) {
  const cityList  = trip.destinations.map(d => d.city).join(' · ')
  const dateRange = trip.start_date && trip.end_date
    ? `${new Date(trip.start_date + 'T00:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })} — ${new Date(trip.end_date + 'T00:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}`
    : null

  const daysUntil = trip.start_date && trip.status !== 'past' ? getDaysUntil(trip.start_date) : null
  const duration  = trip.start_date && trip.end_date ? getDuration(trip.start_date, trip.end_date) : null

  const countdownLabel =
    daysUntil === null ? null
    : daysUntil <= 0   ? 'Empieza hoy 🎉'
    : daysUntil === 1  ? 'Mañana'
    : daysUntil <= 60  ? `En ${daysUntil} días`
    : null

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.4, 0, 0.2, 1] }}
    >
      <Link href={`/trips/${trip.id}`} className="block group">
        <div className="bg-white rounded-2xl overflow-hidden shadow-card group-hover:shadow-card-hover transition-shadow duration-250 flex flex-col md:flex-row">

          {/* Photo — square on mobile, fixed width on desktop */}
          <div className="relative overflow-hidden md:w-64 md:flex-shrink-0" style={{ aspectRatio: '16/9' }}>
            {trip.cover_url ? (
              <motion.img
                src={trip.cover_url}
                alt={trip.title}
                className="w-full h-full object-cover md:aspect-auto md:absolute md:inset-0"
                style={{ height: '100%' }}
                whileHover={{ scale: 1.04 }}
                transition={{ duration: 0.5, ease: [0.4, 0, 0.2, 1] }}
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-brand-200 via-brand-300 to-brand-400" />
            )}

            {countdownLabel && (
              <div className="absolute top-3 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/90 backdrop-blur-sm text-ink text-xs font-semibold shadow-sm">
                <Clock size={10} className="text-brand-400" />
                {countdownLabel}
              </div>
            )}
          </div>

          {/* Info */}
          <div className="flex flex-col justify-between p-5 flex-1 min-w-0">
            <div>
              <p className="text-[10px] font-semibold tracking-widest uppercase text-ink-faint mb-2">
                Próximo viaje
              </p>
              <h2 className="font-display text-display-xs text-ink font-bold leading-snug text-balance">
                {trip.title}
              </h2>

              <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3">
                {cityList && (
                  <div className="flex items-center gap-1.5 text-ink-muted text-sm">
                    <MapPin size={13} className="text-brand-400 flex-shrink-0" />
                    <span>{cityList}</span>
                  </div>
                )}
                {dateRange && (
                  <div className="flex items-center gap-1.5 text-ink-muted text-sm">
                    <Calendar size={13} className="text-ink-faint flex-shrink-0" />
                    <span>{dateRange}</span>
                  </div>
                )}
                {duration && (
                  <span className="text-sm text-ink-faint">
                    {duration} {duration === 1 ? 'día' : 'días'}
                  </span>
                )}
              </div>
            </div>

            <div className="mt-5">
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-400 group-hover:gap-2.5 transition-all duration-200">
                Ver viaje
                <ArrowRight size={14} />
              </span>
            </div>
          </div>

        </div>
      </Link>
    </motion.div>
  )
}
