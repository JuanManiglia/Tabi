'use client'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { MapPin, Calendar, Clock, ArrowRight } from 'lucide-react'
import { type TripWithStatus } from '@/lib/trips/queries'

function getDaysUntil(startDate: string): number {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Math.round((new Date(startDate + 'T00:00:00').getTime() - today.getTime()) / 86400000)
}

function getDuration(start: string, end: string): number {
  return Math.round((new Date(end + 'T00:00:00').getTime() - new Date(start + 'T00:00:00').getTime()) / 86400000) + 1
}

export function HeroTrip({ trip }: { trip: TripWithStatus }) {
  const cityList  = trip.destinations.map(d => d.city).filter(Boolean).join(' · ')
  const dateRange = trip.start_date && trip.end_date
    ? `${new Date(trip.start_date + 'T00:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })} — ${new Date(trip.end_date + 'T00:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}`
    : null

  const daysUntil  = trip.start_date && trip.status !== 'past' ? getDaysUntil(trip.start_date) : null
  const duration   = trip.start_date && trip.end_date ? getDuration(trip.start_date, trip.end_date) : null
  const destCount  = trip.destinations.length

  const countdownLabel =
    daysUntil === null ? null
    : daysUntil <= 0   ? '¡Empieza hoy!'
    : daysUntil === 1  ? 'Mañana'
    : daysUntil <= 60  ? `En ${daysUntil} días`
    : null

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.4, 0, 0.2, 1] }}
    >
      <Link href={`/trips/${trip.id}`} className="block group">
        <div className="relative rounded-2xl overflow-hidden shadow-card group-hover:shadow-card-hover transition-shadow duration-250" style={{ minHeight: 280 }}>

          {/* Full-bleed photo */}
          {trip.cover_url ? (
            <motion.img
              src={trip.cover_url}
              alt={trip.title}
              className="absolute inset-0 w-full h-full object-cover"
              whileHover={{ scale: 1.03 }}
              transition={{ duration: 0.6, ease: [0.4, 0, 0.2, 1] }}
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-brand-300 via-brand-400 to-brand-500" />
          )}

          {/* Gradient overlay */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/10" />

          {/* Content */}
          <div className="relative h-full flex flex-col justify-between p-5 md:p-6" style={{ minHeight: 280 }}>

            {/* Top: label + countdown */}
            <div className="flex items-start justify-between">
              <span className="text-[10px] font-bold tracking-widest uppercase text-white/50">
                Próximo viaje
              </span>
              {countdownLabel && (
                <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-brand-400 text-white text-xs font-bold shadow-sm">
                  <Clock size={10} />
                  {countdownLabel}
                </span>
              )}
            </div>

            {/* Bottom: title + meta + CTA */}
            <div>
              <h2 className="font-display text-2xl md:text-3xl text-white font-bold leading-snug text-balance max-w-lg mb-3">
                {trip.title}
              </h2>

              {/* Stats pills */}
              <div className="flex flex-wrap items-center gap-2 mb-4">
                {duration && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-white/80 bg-white/10 backdrop-blur-sm px-2.5 py-1 rounded-full border border-white/10">
                    {duration} {duration === 1 ? 'día' : 'días'}
                  </span>
                )}
                {destCount > 0 && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-white/80 bg-white/10 backdrop-blur-sm px-2.5 py-1 rounded-full border border-white/10">
                    <MapPin size={9} />
                    {destCount} {destCount === 1 ? 'destino' : 'destinos'}
                  </span>
                )}
                {dateRange && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-white/60 bg-white/[0.08] px-2.5 py-1 rounded-full">
                    <Calendar size={9} />
                    {dateRange}
                  </span>
                )}
              </div>

              {/* Cities row + CTA */}
              <div className="flex items-center justify-between gap-4">
                {cityList && (
                  <p className="text-sm text-white/55 flex items-center gap-1.5">
                    <MapPin size={12} className="text-brand-300 flex-shrink-0" />
                    {cityList}
                  </p>
                )}
                <span className="flex-shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/15 backdrop-blur-sm border border-white/20 text-sm font-bold text-white group-hover:bg-white/25 transition-colors duration-200">
                  Ver viaje
                  <ArrowRight size={14} />
                </span>
              </div>
            </div>
          </div>
        </div>
      </Link>
    </motion.div>
  )
}
