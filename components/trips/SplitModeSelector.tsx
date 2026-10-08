'use client'
import { type ElementType } from 'react'
import { User, Users, UserCheck } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useCurrency, currencySymbol } from '@/lib/context/CurrencyContext'
import { type BudgetMember, type SplitMode } from '@/lib/trips/budget'
import { PaidBySelector } from './PaidBySelector'
import { SplitMembersPicker } from './SplitMembersPicker'

// Selector de modo de reparto (Ronda S2) — único componente para los 3
// sitios donde se edita un gasto (ExpenseSheet de lugares, CostEditor de
// hospedaje/transporte/reservas, hojas de alta): Personal (lo paga una
// persona, paid_by) / Del grupo (un total que se divide ÷N) / Por persona
// (cada participante SUMA el coste entero — un billete de avión es un
// precio POR CABEZA, no un total a repartir; bug real: vuelos de 910€
// guardados como gasto personal del dueño, el resto del grupo veía 0€).
//
// Debajo del segmented, el bloque cambia según el modo: PaidBySelector
// (personal, solo si el llamador lo threadea — las hojas de alta todavía no
// tienen ese concepto, igual que hoy) o SplitMembersPicker/contador +/-
// (grupo y por persona, MISMO picker — "Por persona" solo cambia CÓMO se
// cuenta el total, no QUIÉN participa). El preview numérico (€ X por
// persona / € Y en total) vive en cada llamador, salvo el aviso inline de
// "Por persona" (explica por qué el total sorprende, al punto de la
// elección) — evita duplicar el mismo número en dos sitios del mismo sheet.
//
// Defaults al CREAR un gasto nuevo (ver AddFlightSheet/AddStaySheet/
// BookingsSection): transporte (todos los tipos, incl. ferry) y reservas
// kind ticket/tour → 'per_person' (un billete/entrada es per cápita); resto
// de reservas (car/restaurant/other) y hospedaje → 'group' (se reparte, no
// se multiplica); lugares (ExpenseSheet) → 'personal' (sin cambio, Ronda O).

const MODES: Array<{ value: SplitMode; label: string; Icon: ElementType }> = [
  { value: 'personal',   label: 'Personal',    Icon: User },
  { value: 'group',      label: 'Del grupo',   Icon: Users },
  { value: 'per_person', label: 'Por persona', Icon: UserCheck },
]

interface Props {
  mode: SplitMode
  onModeChange: (mode: SplitMode) => void
  /** Importe actual (para el aviso "sois N → € total" de "Por persona"). */
  cost: number | null
  members: BudgetMember[]
  viewerId?: string | null
  /** "Es un gasto de…" — solo si el llamador gestiona paid_by (ExpenseSheet/
   *  CostEditor, gastos ya guardados). Sin esta pareja de props, el modo
   *  'personal' no muestra nada extra (hojas de alta, mismo comportamiento
   *  que hoy: sin picker de a quién se atribuye). */
  paidBy?: string | null
  onPaidByChange?: (id: string) => void
  /** null = "Todo el grupo"/todos los participantes; array = subconjunto. */
  splitMemberIds: string[] | null
  onSplitMemberIdsChange: (ids: string[] | null) => void
  /** Contador +/- legacy (viaje en solitario o colaborador aún sin aceptar, <2 miembros). */
  splitCount: number
  onSplitCountChange: (count: number) => void
}

export function SplitModeSelector({
  mode, onModeChange, cost, members, viewerId, paidBy, onPaidByChange,
  splitMemberIds, onSplitMemberIdsChange, splitCount, onSplitCountChange,
}: Props) {
  const currency = useCurrency()
  const symbol   = currencySymbol(currency)
  const useMemberPicker = members.length >= 2

  const participantCount = useMemberPicker
    ? (splitMemberIds ? splitMemberIds.length : members.length)
    : Math.max(1, splitCount)
  const subset = useMemberPicker && splitMemberIds != null

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        {MODES.map(({ value, label, Icon }) => (
          <button
            key={value}
            type="button"
            onClick={() => onModeChange(value)}
            className={cn(
              'flex items-center justify-center gap-1.5 py-3 rounded-2xl font-semibold text-[12.5px] transition-all',
              mode === value ? 'bg-brand-400 text-white shadow-sm' : 'bg-surface-subtle text-ink-muted hover:bg-surface-subtle/80',
            )}
          >
            <Icon size={14} />
            {label}
          </button>
        ))}
      </div>

      {mode === 'personal' && onPaidByChange && (
        <PaidBySelector members={members} value={paidBy ?? null} onChange={onPaidByChange} />
      )}

      {mode === 'group' && (
        useMemberPicker
          ? <SplitMembersPicker members={members} viewerId={viewerId} value={splitMemberIds} onChange={onSplitMemberIdsChange} />
          : <PeopleCounter value={splitCount} onChange={onSplitCountChange} />
      )}

      {mode === 'per_person' && (
        <div className="space-y-2.5">
          {cost != null && cost > 0 && (
            <p className="text-xs text-ink-faint px-0.5">
              Cada uno paga este importe · {subset ? `${participantCount} de ${members.length}` : `sois ${participantCount}`}
              {' → '}
              {symbol} {(cost * participantCount).toLocaleString('es-ES', { maximumFractionDigits: 2 })} en total
            </p>
          )}
          {useMemberPicker
            ? <SplitMembersPicker members={members} viewerId={viewerId} value={splitMemberIds} onChange={onSplitMemberIdsChange} />
            : <PeopleCounter value={splitCount} onChange={onSplitCountChange} />}
        </div>
      )}
    </div>
  )
}

function PeopleCounter({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center justify-between bg-surface-subtle rounded-2xl px-5 py-3">
      <p className="text-sm font-medium text-ink">Personas</p>
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={() => onChange(Math.max(2, value - 1))}
          className="w-7 h-7 rounded-full bg-surface flex items-center justify-center text-base font-bold text-ink-muted hover:bg-surface-subtle shadow-sm transition-colors"
        >−</button>
        <span className="text-sm font-bold text-ink w-5 text-center tabular-nums">{value}</span>
        <button
          type="button"
          onClick={() => onChange(Math.min(20, value + 1))}
          className="w-7 h-7 rounded-full bg-surface flex items-center justify-center text-base font-bold text-ink-muted hover:bg-surface-subtle shadow-sm transition-colors"
        >+</button>
      </div>
    </div>
  )
}
