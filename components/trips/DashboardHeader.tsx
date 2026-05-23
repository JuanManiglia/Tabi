'use client'
import { useMemo } from 'react'
import { Globe, Calendar, Map } from 'lucide-react'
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

export function DashboardHeader({ trips, userName }: Props) {
  const greeting = useMemo(getGreeting, [])

  const firstName = userName?.split(' ')[0]

  const stats = useMemo(() => {
    const countries = new Set(trips.flatMap(t => t.destinations.map(d => d.country).filter(Boolean)))
    const daysPlanned = trips.reduce((sum, t) => {
      if (!t.start_date || !t.end_date) return sum
      const days = Math.round(
        (new Date(t.end_date + 'T00:00:00').getTime() - new Date(t.start_date + 'T00:00:00').getTime()) / 86400000
      ) + 1
      return sum + days
    }, 0)
    return { trips: trips.length, countries: countries.size, days: daysPlanned }
  }, [trips])

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-ink-faint uppercase tracking-widest mb-1">
            {greeting}{firstName ? `, ${firstName}` : ''}
          </p>
          <h1 className="font-display text-display-sm text-ink font-bold leading-tight">Mis viajes</h1>
        </div>
        <ImportButton />
      </div>

      {/* Stats row */}
      {stats.trips > 0 && (
        <div className="flex items-center gap-3">
          <StatPill icon={Map} value={stats.trips} label={stats.trips === 1 ? 'viaje' : 'viajes'} />
          {stats.countries > 0 && (
            <StatPill icon={Globe} value={stats.countries} label={stats.countries === 1 ? 'país' : 'países'} />
          )}
          {stats.days > 0 && (
            <StatPill icon={Calendar} value={stats.days} label="días" />
          )}
        </div>
      )}
    </div>
  )
}

function StatPill({ icon: Icon, value, label }: { icon: React.ElementType; value: number; label: string }) {
  return (
    <div className="flex items-center gap-1.5 px-3 py-1.5 bg-surface rounded-xl border border-ink/[0.06] shadow-sm">
      <Icon size={12} className="text-brand-400" />
      <span className="text-sm font-semibold text-ink tabular-nums">{value}</span>
      <span className="text-xs text-ink-faint">{label}</span>
    </div>
  )
}
