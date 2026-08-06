'use client'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { Users } from 'lucide-react'
import { TripCard, STATUS_LABELS } from './TripCard'
import { type TripWithStatus } from '@/lib/trips/queries'

const container = {
  hidden: {},
  show: {
    transition: {
      staggerChildren: 0.04,
      delayChildren: 0.06,
    },
  },
}

const item = {
  hidden: { opacity: 0, y: 10 },
  show:   { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.4, 0, 0.2, 1] as [number, number, number, number] } },
}

function getDaysUntil(startDate: string): number {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Math.round((new Date(startDate + 'T00:00:00').getTime() - today.getTime()) / 86400000)
}

/** Fila compacta — variante SOLO móvil (breakpoint sm) del "resto de viajes";
 *  en desktop el grid de tarjetas de siempre no cambia (ver TripGrid). La
 *  cuenta atrás a la derecha solo aplica a viajes en planificación — un
 *  viaje EN CURSO o PASADO ya dice su estado en el subtítulo, sin repetirlo. */
function TripCompactRow({ trip }: { trip: TripWithStatus }) {
  const monthYear = trip.start_date
    ? new Date(trip.start_date + 'T00:00:00').toLocaleDateString('es-ES', { month: 'short', year: 'numeric' }).replace('.', '')
    : null
  const daysUntil = trip.status === 'planning' && trip.start_date ? getDaysUntil(trip.start_date) : null
  const countdownLabel =
    daysUntil == null ? null
    : daysUntil <= 0   ? 'Hoy'
    : daysUntil === 1  ? 'Mañana'
    : daysUntil <= 30  ? `${daysUntil}d`
    : null

  return (
    <Link
      href={`/trips/${trip.id}`}
      className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-2 transition-colors active:bg-surface-subtle"
    >
      <div className="relative h-11 w-11 flex-shrink-0 overflow-hidden rounded-xl">
        {trip.cover_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={trip.cover_url} alt="" className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-brand-200 via-brand-300 to-brand-400" />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-semibold text-ink">{trip.title}</p>
        <div className="mt-0.5 flex items-center gap-1.5">
          <p className="truncate text-[12px] text-ink-faint">
            {[monthYear, STATUS_LABELS[trip.status]].filter(Boolean).join(' · ')}
          </p>
          {trip.shared_role && (
            <span className="inline-flex flex-shrink-0 items-center gap-1 rounded-md bg-sky-500/90 px-1.5 py-0.5 text-[9px] font-semibold text-white">
              <Users size={9} />
              Compartido
            </span>
          )}
        </div>
      </div>

      {countdownLabel && (
        <span className="flex-shrink-0 rounded-md bg-brand-400 px-2 py-0.5 text-[10px] font-semibold text-white">
          {countdownLabel}
        </span>
      )}
    </Link>
  )
}

export function TripGrid({ trips }: { trips: TripWithStatus[] }) {
  return (
    <>
      {/* Móvil: filas compactas */}
      <div className="space-y-1 sm:hidden">
        {trips.map(trip => <TripCompactRow key={trip.id} trip={trip} />)}
      </div>

      {/* Desktop: grid de tarjetas — sin cambios respecto a antes de Feature A */}
      <motion.div
        variants={container}
        initial="hidden"
        animate="show"
        className="hidden gap-3 sm:grid sm:grid-cols-2 lg:grid-cols-3"
      >
        {trips.map((trip, i) => (
          <motion.div key={trip.id} variants={item}>
            <TripCard trip={trip} priority={i < 3} />
          </motion.div>
        ))}
      </motion.div>
    </>
  )
}
