'use client'
import { useMemo } from 'react'
import { Globe, Calendar, Map } from 'lucide-react'
import { motion } from 'framer-motion'
import { ImportButton } from './ImportButton'
import { type TripWithStatus } from '@/lib/trips/queries'

interface Props {
  trips: TripWithStatus[]
  userName?: string
}

function getGreeting(): string {
  const h = new Date().getHours()
  if (h < 13) return 'Buenos días'
  if (h < 20) return 'Buenas tardes'
  return 'Buenas noches'
}

const fadeUp = {
  hidden: { opacity: 0, y: 10 },
  show:   { opacity: 1, y: 0 },
}

export function DashboardHeader({ trips, userName }: Props) {
  const greeting = useMemo(getGreeting, [])
  const firstName = userName?.split(' ')[0]

  const stats = useMemo(() => {
    const countries = new Set(trips.flatMap(t => t.destinations.map(d => d.country).filter(Boolean)))
    const daysPlanned = trips.reduce((sum, t) => {
      if (!t.start_date || !t.end_date) return sum
      return sum + Math.round(
        (new Date(t.end_date + 'T00:00:00').getTime() - new Date(t.start_date + 'T00:00:00').getTime()) / 86400000
      ) + 1
    }, 0)
    return { trips: trips.length, countries: countries.size, days: daysPlanned }
  }, [trips])

  return (
    <motion.div
      variants={{ hidden: {}, show: { transition: { staggerChildren: 0.07, delayChildren: 0.05 } } }}
      initial="hidden"
      animate="show"
      className="space-y-4"
    >
      <motion.div variants={fadeUp} transition={{ duration: 0.4, ease: [0.23, 1, 0.32, 1] }} className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[13px] font-medium text-ink-faint mb-0.5">
            {greeting}{firstName ? `, ${firstName}` : ''}
          </p>
          <h1 className="font-display text-2xl text-ink font-bold leading-tight">Mis viajes</h1>
        </div>
        <div className="mt-0.5">
          <ImportButton />
        </div>
      </motion.div>

      {stats.trips > 0 && (
        <motion.div variants={fadeUp} transition={{ duration: 0.4, ease: [0.23, 1, 0.32, 1] }} className="flex items-center gap-2">
          <StatPill icon={Map} value={stats.trips} label={stats.trips === 1 ? 'viaje' : 'viajes'} />
          {stats.countries > 0 && (
            <StatPill icon={Globe} value={stats.countries} label={stats.countries === 1 ? 'país' : 'países'} />
          )}
          {stats.days > 0 && (
            <StatPill icon={Calendar} value={stats.days} label="días" />
          )}
        </motion.div>
      )}
    </motion.div>
  )
}

function StatPill({ icon: Icon, value, label }: { icon: React.ElementType; value: number; label: string }) {
  return (
    <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-surface rounded-lg border border-ink/[0.06] shadow-[0_1px_2px_rgba(26,23,20,0.04)]">
      <Icon size={14} className="text-brand-400 flex-shrink-0" />
      <span className="text-[13px] font-semibold text-ink tabular-nums">{value}</span>
      <span className="text-[13px] text-ink-faint">{label}</span>
    </div>
  )
}
