'use client'
import { useState } from 'react'
import { cn } from '@/lib/utils'
import { type DayWithPlaces, type Place } from '@/lib/trips/places'
import { EditorShell } from './EditorShell'

export interface MoveData {
  days: DayWithPlaces[]
  items: Record<string, Place[]>
}

interface Props {
  placeId: string
  placeTitle: string
  currentDayId: string
  /** Lectura bajo demanda de días y paradas vigentes (estable): así la tarjeta no depende de `items`. */
  getData: () => MoveData
  /** afterPlaceId null = al principio del día elegido. */
  onMove: (targetDayId: string, afterPlaceId: string | null) => void
  trigger: (props: { onClick: () => void }) => React.ReactNode
  align?: 'left' | 'right'
}

/**
 * "Mover a…" sin arrastrar: chips de día + lista de huecos del día elegido
 * ("Al principio", "Después de X"… "Al final", sin el hueco donde ya está).
 * Dos toques llevan una parada de la última posición a la tercera.
 */
export function MoveEditor({ placeId, placeTitle, currentDayId, getData, onMove, trigger, align = 'right' }: Props) {
  const [open, setOpen] = useState(false)
  const [data, setData] = useState<MoveData | null>(null)
  const [dayId, setDayId] = useState(currentDayId)

  const handleOpenChange = (next: boolean) => {
    if (next) { setData(getData()); setDayId(currentDayId) }
    setOpen(next)
  }

  const days = data?.days ?? []
  const original = data?.items[dayId] ?? []
  const selfIdx = original.findIndex(p => p.id === placeId)
  const others = original.filter(p => p.id !== placeId)
  // Hueco donde ya está (misma posición): no se ofrece.
  const currentAfterId = dayId === currentDayId && selfIdx >= 0 ? (original[selfIdx - 1]?.id ?? null) : undefined
  const gaps = Array.from({ length: others.length + 1 }, (_, k) => {
    const prev = k > 0 ? others[k - 1] : null
    return { afterId: prev?.id ?? null, prev, last: k === others.length }
  }).filter(g => g.afterId !== currentAfterId)

  return (
    <EditorShell
      open={open} onOpenChange={handleOpenChange} trigger={trigger}
      title={`Mover · ${placeTitle}`} align={align} widthPx={256}
    >
      {days.length > 1 && (
        <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
          {days.map(d => (
            <button
              key={d.id}
              onClick={() => setDayId(d.id)}
              className={cn(
                'flex-shrink-0 px-3 py-2 md:px-2.5 md:py-1 rounded-lg text-[13px] md:text-[11px] font-semibold transition-colors',
                dayId === d.id ? 'bg-brand-400 text-white' : 'bg-surface-subtle text-ink-muted hover:text-ink',
              )}
            >
              Día {d.day_number}{d.id === currentDayId ? ' · actual' : ''}
            </button>
          ))}
        </div>
      )}
      <ul className="max-h-60 overflow-y-auto rounded-xl border border-ink/[0.08] divide-y divide-ink/[0.05]">
        {gaps.length === 0 && <li className="px-3 py-3 text-[12px] text-ink-faint">Ya es la única parada de este día.</li>}
        {gaps.map(g => (
          <li key={g.afterId ?? 'start'}>
            <button
              onClick={() => { onMove(dayId, g.afterId); setOpen(false) }}
              className="w-full flex items-center gap-2 text-left px-3 py-3 md:py-2 text-[14px] md:text-[12px] text-ink-muted hover:bg-surface-subtle hover:text-ink transition-colors"
            >
              <span className="truncate">
                {!g.prev ? 'Al principio' : g.last ? `Al final, tras ${g.prev.title}` : `Después de ${g.prev.title}`}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {dayId === currentDayId && selfIdx >= 0 && (
        <p className="text-[11px] text-ink-faint">Ahora es la parada {selfIdx + 1} de {original.length}</p>
      )}
    </EditorShell>
  )
}
