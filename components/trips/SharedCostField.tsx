'use client'
import { Users } from 'lucide-react'
import { cn } from '@/lib/utils'

// Reparto de gasto para hospedaje/transporte/reservas (migración 033) — mismo
// significado que Personal/Grupal en ExpenseSheet (itinerario), pero como
// toggle único en vez de dos botones: aquí el coste ya tiene su propio campo
// arriba, así que solo hace falta decidir si se reparte. Reutilizado por
// StaysSection, FlightsSection y BookingsSection.

interface Props {
  isShared: boolean
  splitCount: number
  /** 1 + colaboradores aceptados del viaje — prefill al activar el toggle. */
  tripPeopleCount: number
  onChange: (isShared: boolean, splitCount: number) => void
}

export function SharedCostField({ isShared, splitCount, tripPeopleCount, onChange }: Props) {
  return (
    <div className="bg-surface-subtle rounded-2xl px-4 py-3 space-y-3">
      <button
        type="button"
        onClick={() => onChange(!isShared, isShared ? splitCount : tripPeopleCount)}
        className="w-full flex items-center justify-between"
      >
        <span className="flex items-center gap-2 text-sm font-medium text-ink">
          <Users size={15} className="text-ink-faint" />
          Gasto compartido
        </span>
        <span
          className={cn(
            'relative w-10 h-6 rounded-full transition-colors flex-shrink-0',
            isShared ? 'bg-brand-400' : 'bg-ink/[0.15]',
          )}
        >
          <span
            className={cn(
              'absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform',
              isShared && 'translate-x-4',
            )}
          />
        </span>
      </button>

      {isShared && (
        <div className="flex items-center justify-between pt-3 border-t border-ink/[0.06]">
          <p className="text-xs text-ink-faint">Sois {tripPeopleCount} en este viaje</p>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => onChange(true, Math.max(1, splitCount - 1))}
              className="w-7 h-7 rounded-full bg-surface flex items-center justify-center text-base font-bold text-ink-muted hover:bg-surface-subtle shadow-sm transition-colors"
            >−</button>
            <span className="text-sm font-bold text-ink w-5 text-center tabular-nums">{splitCount}</span>
            <button
              type="button"
              onClick={() => onChange(true, Math.min(20, splitCount + 1))}
              className="w-7 h-7 rounded-full bg-surface flex items-center justify-center text-base font-bold text-ink-muted hover:bg-surface-subtle shadow-sm transition-colors"
            >+</button>
          </div>
        </div>
      )}
    </div>
  )
}
