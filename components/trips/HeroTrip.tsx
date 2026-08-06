'use client'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { ArrowRight } from 'lucide-react'
import { type TripWithStatus } from '@/lib/trips/queries'

function getDaysUntil(startDate: string): number {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Math.round((new Date(startDate + 'T00:00:00').getTime() - today.getTime()) / 86400000)
}

function getDuration(start: string, end: string): number {
  return Math.round((new Date(end + 'T00:00:00').getTime() - new Date(start + 'T00:00:00').getTime()) / 86400000) + 1
}

/** "1 — 17 nov" (mismo mes) o "28 oct — 3 nov" (cruza de mes) — sin año, el
 *  hero es siempre el PRÓXIMO viaje, nunca hace falta desambiguar el año. */
function formatDateRangeShort(start: string, end: string): string {
  const s = new Date(start + 'T00:00:00')
  const e = new Date(end + 'T00:00:00')
  const sMonth = s.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '')
  const eMonth = e.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '')
  return sMonth === eMonth
    ? `${s.getDate()} — ${e.getDate()} ${eMonth}`
    : `${s.getDate()} ${sMonth} — ${e.getDate()} ${eMonth}`
}

export function HeroTrip({ trip }: { trip: TripWithStatus }) {
  const cityList  = trip.destinations.map(d => d.city).filter(Boolean).join(' · ')
  const duration  = trip.start_date && trip.end_date ? getDuration(trip.start_date, trip.end_date) : null
  const isActive  = trip.status === 'active'
  const daysUntil = trip.start_date && !isActive && trip.status !== 'past' ? getDaysUntil(trip.start_date) : null

  // Etiqueta corta (hoy/mañana) — mismos labels de siempre. Más allá de
  // mañana, la cuenta atrás pasa a la tarjeta flotante grande de abajo; un
  // viaje EN CURSO manda su propio chip, nunca la cuenta atrás (antes podía
  // salir "¡Empieza hoy!" en un viaje que ya llevaba días empezado).
  const smallLabel =
    daysUntil === 0 ? '¡Empieza hoy!'
    : daysUntil === 1 ? 'Mañana'
    : null
  const bigCountdown = daysUntil != null && daysUntil > 1 && daysUntil <= 60 ? daysUntil : null

  const dateRangeShort = trip.start_date && trip.end_date ? formatDateRangeShort(trip.start_date, trip.end_date) : null
  const metaLine = [
    dateRangeShort,
    cityList || null,
    duration ? `${duration} ${duration === 1 ? 'día' : 'días'}` : null,
  ].filter(Boolean).join(' · ') || null

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.4, 0, 0.2, 1] }}
    >
      <Link href={`/trips/${trip.id}`} className="block group">
        <div className="relative aspect-[4/4.6] md:aspect-[12/5] overflow-hidden rounded-2xl border border-ink/[0.06] shadow-card-rest transition-[box-shadow,border-color] duration-200 group-hover:border-ink/[0.12] group-hover:shadow-card-hover">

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

          {/* Vignette (negro cálido — mismo tono "ink" que TripDetailHeader,
              nunca negro puro) — solo la mitad inferior necesita contraste
              para el texto, la de arriba queda limpia sobre la foto. */}
          <div className="absolute inset-0 bg-gradient-to-t from-ink/70 via-ink/25 to-transparent" />

          {/* Content */}
          <div className="relative flex h-full flex-col justify-between p-4 md:p-6">

            {/* Top: label + countdown/estado */}
            <div className="flex items-start justify-between gap-3">
              <span className="text-[10px] font-bold uppercase tracking-widest text-white/80">
                Próximo viaje
              </span>
              {isActive ? (
                <span className="flex-shrink-0 rounded-md bg-emerald-500 px-2 py-0.5 text-[11px] font-semibold text-white">
                  En curso
                </span>
              ) : smallLabel ? (
                <span className="flex-shrink-0 rounded-md bg-brand-400 px-2 py-0.5 text-[11px] font-semibold text-white">
                  {smallLabel}
                </span>
              ) : bigCountdown != null ? (
                <div className="flex-shrink-0 rounded-xl bg-white/90 px-3 py-1.5 text-center shadow-card">
                  <p className="font-display text-[26px] font-bold leading-none text-brand-500">{bigCountdown}</p>
                  <p className="mt-0.5 text-[9px] font-bold uppercase tracking-widest text-ink-faint">Días</p>
                </div>
              ) : null}
            </div>

            {/* Bottom: title + meta + CTA */}
            <div>
              <h2 className="mb-2 max-w-lg text-balance font-display text-[30px] font-bold leading-snug text-white">
                {trip.title}
              </h2>

              {metaLine && (
                <p className="mb-3 text-[13px] text-white/75">{metaLine}</p>
              )}

              <span className="inline-flex flex-shrink-0 items-center gap-1.5 rounded-lg border border-white/20 bg-white/15 px-3 py-1.5 text-[13px] font-semibold text-white backdrop-blur-sm transition-colors duration-200 group-hover:bg-white/25">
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
