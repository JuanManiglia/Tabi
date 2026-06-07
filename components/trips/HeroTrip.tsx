'use client'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { MapPin, Calendar, ArrowRight } from 'lucide-react'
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
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.4, 0, 0.2, 1] }}
    >
      <Link href={`/trips/${trip.id}`} className="block group">
        <div className="relative overflow-hidden rounded-xl border border-ink/[0.06] shadow-[0_1px_2px_rgba(26,23,20,0.04)] transition-[box-shadow,border-color] duration-200 group-hover:border-ink/[0.12] group-hover:shadow-card-hover" style={{ minHeight: 240 }}>

          {/* Full-bleed photo */}
          {trip.cover_url ? (
            <img
              src={trip.cover_url}
              alt={trip.title}
              className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.4,0,0.2,1)] [@media(hover:hover)]:group-hover:scale-[1.02]"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-brand-300 via-brand-400 to-brand-500" />
          )}

          {/* Vignette (text sits directly on photo) */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/5" />

          {/* Content */}
          <div className="relative flex h-full flex-col justify-between p-4 md:p-5" style={{ minHeight: 240 }}>

            {/* Top: label + countdown */}
            <div className="flex items-start justify-between">
              <span className="text-[11px] font-semibold text-white/80">
                Próximo viaje
              </span>
              {countdownLabel && (
                <span className="rounded-md bg-brand-400 px-2 py-0.5 text-[11px] font-semibold text-white">
                  {countdownLabel}
                </span>
              )}
            </div>

            {/* Bottom: title + meta + CTA */}
            <div>
              <h2 className="mb-2 max-w-lg text-balance font-display text-2xl font-bold leading-snug text-white md:text-[28px]">
                {trip.title}
              </h2>

              {/* Meta row */}
              <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-white/70">
                {dateRange && (
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar size={13} className="flex-shrink-0" />
                    {dateRange}
                  </span>
                )}
                {dateRange && (duration || destCount > 0) && <span className="text-white/40">·</span>}
                {duration && (
                  <span className="text-white/60">
                    {duration} {duration === 1 ? 'día' : 'días'}
                  </span>
                )}
                {duration && destCount > 0 && <span className="text-white/40">·</span>}
                {destCount > 0 && (
                  <span className="text-white/60">
                    {destCount} {destCount === 1 ? 'destino' : 'destinos'}
                  </span>
                )}
              </div>

              {/* Cities row + CTA */}
              <div className="flex items-center justify-between gap-4">
                {cityList && (
                  <p className="flex items-center gap-1.5 text-[13px] text-white/75">
                    <MapPin size={13} className="flex-shrink-0 text-brand-300" />
                    <span className="truncate">{cityList}</span>
                  </p>
                )}
                <span className="inline-flex flex-shrink-0 items-center gap-1.5 rounded-lg border border-white/20 bg-white/15 px-3 py-1.5 text-[13px] font-semibold text-white backdrop-blur-sm transition-colors duration-200 group-hover:bg-white/25">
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
