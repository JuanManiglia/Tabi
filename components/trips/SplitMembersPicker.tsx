'use client'
import { cn } from '@/lib/utils'
import { type BudgetMember } from '@/lib/trips/budget'

// Picker "Todo el grupo / Entre algunos" para el reparto de un gasto
// compartido (Ronda S/S2) — usado por SplitModeSelector (único componente de
// modo de reparto desde la Ronda S2, ver components/trips/SplitModeSelector.tsx)
// para que se vea y se comporte IGUAL en los 3 sitios donde se edita un gasto
// (ExpenseSheet, CostEditor, hojas de alta) — regla de la casa: un editor, no
// varios. Solo tiene sentido con members.length >= 2 (el llamador decide eso;
// aquí no se repite el guard).

interface Props {
  members: BudgetMember[]
  viewerId?: string | null
  /** null = "Todo el grupo" (sin filas en expense_split_members — reparto
   *  dinámico entre TODOS los miembros actuales); array = "Entre algunos"
   *  con esos ids marcados. El llamador normaliza a null si el usuario deja
   *  todos marcados (equivale a "Todo el grupo") antes de guardar. */
  value: string[] | null
  onChange: (value: string[] | null) => void
}

export function SplitMembersPicker({ members, viewerId, value, onChange }: Props) {
  const mode: 'all' | 'some' = value === null ? 'all' : 'some'

  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onChange(null)}
          className={cn(
            'py-2.5 rounded-xl text-xs font-semibold transition-colors',
            mode === 'all' ? 'bg-brand-400 text-white shadow-sm' : 'bg-surface text-ink-muted hover:text-ink',
          )}
        >
          Todo el grupo
        </button>
        <button
          type="button"
          onClick={() => { if (mode !== 'some') onChange(members.map(m => m.id)) }}
          className={cn(
            'py-2.5 rounded-xl text-xs font-semibold transition-colors',
            mode === 'some' ? 'bg-brand-400 text-white shadow-sm' : 'bg-surface text-ink-muted hover:text-ink',
          )}
        >
          Entre algunos
        </button>
      </div>

      {mode === 'all' ? (
        <p className="text-xs text-ink-faint px-0.5">
          Sois {members.length} en este viaje · se reparte entre quien esté en el viaje
        </p>
      ) : (
        <div className="space-y-1">
          {members.map(m => {
            const checked = value?.includes(m.id) ?? false
            return (
              <label
                key={m.id}
                className="flex items-center gap-2.5 py-1.5 px-1 rounded-xl cursor-pointer hover:bg-surface/60 transition-colors"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onChange(
                    checked ? (value ?? []).filter(id => id !== m.id) : [...(value ?? []), m.id],
                  )}
                  className="w-4 h-4 rounded accent-brand-400"
                />
                <span className="text-sm text-ink flex-1 truncate">{m.id === viewerId ? 'Tú' : m.name}</span>
              </label>
            )
          })}
        </div>
      )}
    </div>
  )
}

/** Normaliza el valor del picker antes de guardar: si deja TODOS marcados (o
 *  ninguno) equivale a "Todo el grupo" (null) — solo se guarda la lista
 *  cuando es un subconjunto ESTRICTO con al menos 1 marcado. */
export function normalizeSplitMemberIds(value: string[] | null, members: BudgetMember[]): string[] | null {
  return value && value.length > 0 && value.length < members.length ? value : null
}
