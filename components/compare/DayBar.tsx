'use client'
import { memo, type ReactNode } from 'react'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { DAY_COLORS } from '@/lib/trips/routes'
import { dayChipLabel } from './format'

export interface DayBarItem {
  id: string
  dayNumber: number
  date: string | null
  /** El JSON trae este día y hay diferencias. */
  differs: boolean
  /** Aceptado en esta sesión. */
  accepted: boolean
  /** El JSON no trae este día (o aún no hay JSON): chip apagado. */
  muted: boolean
}

interface Props {
  days: DayBarItem[]
  activeId: string | null
  onSelect: (dayId: string) => void
  /** Contador de la derecha. */
  summary: ReactNode
}

function DayBarImpl({ days, activeId, onSelect, summary }: Props) {
  return (
    <div className="h-[46px] flex-none flex items-center gap-2.5 pl-4 pr-3 bg-surface border-b border-ink/[0.06]">
      <div className="flex flex-1 min-w-0 overflow-x-auto" role="tablist" aria-label="Días del viaje">
        {days.map((d, i) => {
          const on = d.id === activeId
          return (
            <button
              key={d.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => onSelect(d.id)}
              className={cn(
                'relative inline-flex items-center gap-1 h-7 px-[7px] rounded-full text-xs whitespace-nowrap border border-transparent transition-colors shrink-0',
                on ? 'bg-brand-50 dark:bg-brand-400/15 text-ink font-semibold border-brand-400/30' : 'text-ink-muted hover:bg-surface-subtle font-medium',
                d.muted && !on && 'text-ink-faint',
              )}
            >
              <i className="w-[7px] h-[7px] rounded-full flex-none" style={{ background: DAY_COLORS[i % DAY_COLORS.length] }} />
              {dayChipLabel(d.date, d.dayNumber)}
              {d.differs && !d.accepted && <i className="w-[5px] h-[5px] rounded-full bg-brand-400 -mt-1.5" aria-label="Con diferencias" />}
              {d.accepted && (
                <span className="inline-flex w-[13px] h-[13px] rounded-full bg-emerald-500 text-white items-center justify-center" aria-label="Aceptado">
                  <Check size={9} strokeWidth={3} />
                </span>
              )}
            </button>
          )
        })}
      </div>
      <div className="flex-none text-xs text-ink-muted pl-2.5 border-l border-ink/[0.12]">{summary}</div>
    </div>
  )
}

export const DayBar = memo(DayBarImpl)
