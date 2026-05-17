'use client'
import { useMemo } from 'react'

interface Props {
  tripCount: number
}

function getGreeting(): string {
  const h = new Date().getHours()
  if (h < 13) return 'Buenos días'
  if (h < 20) return 'Buenas tardes'
  return 'Buenas noches'
}

export function DashboardHeader({ tripCount }: Props) {
  const greeting = useMemo(getGreeting, [])

  return (
    <div className="flex items-center justify-between">
      <div>
        <p className="text-xs font-medium text-ink-faint uppercase tracking-widest mb-1">{greeting}</p>
        <h1 className="font-display text-display-sm text-ink font-bold leading-tight">Mis viajes</h1>
      </div>
      <span className="text-sm text-ink-muted tabular-nums">
        {tripCount} {tripCount === 1 ? 'viaje' : 'viajes'}
      </span>
    </div>
  )
}
