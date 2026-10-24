'use client'
import { RotateCcw, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { type SnapshotInfo } from '@/app/actions/compare'
import { type SnapshotsState } from './useDaySnapshots'

interface Props {
  dayNumber: number
  state: SnapshotsState
  /** Qué hay "Ahora": p. ej. "versión actual (5 paradas)". */
  nowSummary: string
  restoringId: string | null
  onRestore: (snapshotId: string) => void
  onClose: () => void
  className?: string
}

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

/** "Hoy 18:32" si es de hoy; si no, "20 oct 11:05". */
export function fmtSnapshotDate(iso: string, now: Date = new Date()): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  const sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()
  return sameDay ? `Hoy ${hm}` : `${d.getDate()} ${MONTHS[d.getMonth()]} ${hm}`
}

function describe(s: SnapshotInfo): string {
  return `${s.label} (${s.count} ${s.count === 1 ? 'parada' : 'paradas'})`
}

/** Panel "Historial del día N" (pantalla 4 del mockup). Sirve en escritorio y como hoja en móvil. */
export function HistoryPanel({ dayNumber, state, nowSummary, restoringId, onRestore, onClose, className }: Props) {
  return (
    <aside className={cn('flex flex-col gap-2.5 p-4 bg-surface shadow-card-hover overflow-y-auto', className)} aria-label={`Historial del día ${dayNumber}`}>
      <div className="flex items-center justify-between">
        <h3 className="font-display text-lg font-bold leading-tight">Historial del día {dayNumber}</h3>
        <button type="button" onClick={onClose} aria-label="Cerrar el historial" className="p-1 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors">
          <X size={16} strokeWidth={1.75} />
        </button>
      </div>

      <div className="flex flex-col gap-1 items-start p-3 rounded-[14px] bg-emerald-500/10">
        <div className="flex items-center gap-2 text-[13px]">
          <b>Ahora</b>
          <span className="inline-flex items-center h-[22px] px-[9px] rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-2xs font-semibold">Actual</span>
        </div>
        <span className="text-[12.5px] text-ink-muted">{nowSummary}</span>
      </div>

      {state.status === 'loading' && <p className="text-xs text-ink-muted px-1">Cargando versiones…</p>}

      {state.status === 'unavailable' && (
        <div role="status" className="p-3 rounded-[14px] bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs leading-snug">
          El historial necesita la migración 043 en Supabase. Mientras tanto puedes aplicar días, pero no volver atrás.
        </div>
      )}

      {state.status === 'error' && (
        <p role="alert" className="text-xs text-red-700 dark:text-red-300 px-1">{state.error}</p>
      )}

      {state.status === 'ready' && state.snapshots.length === 0 && (
        <p className="text-xs text-ink-muted px-1">Todavía no hay versiones guardadas. Se guarda una cada vez que aceptas un día.</p>
      )}

      {state.snapshots.map(s => (
        <div key={s.id} className="flex flex-col gap-1 items-start p-3 rounded-[14px] bg-surface-muted ring-1 ring-ink/[0.06]">
          <b className="text-[13px]">{fmtSnapshotDate(s.createdAt)}</b>
          <span className="text-[12.5px] text-ink-muted">{describe(s)}</span>
          <button
            type="button"
            onClick={() => onRestore(s.id)}
            disabled={restoringId !== null}
            className="mt-1.5 inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[10px] bg-surface text-ink text-xs font-semibold ring-1 ring-ink/[0.12] hover:bg-surface-subtle transition-colors disabled:opacity-50"
          >
            <RotateCcw size={13} strokeWidth={1.75} aria-hidden />
            {restoringId === s.id ? 'Restaurando…' : 'Restaurar'}
          </button>
        </div>
      ))}

      <p className="mt-auto text-2xs leading-snug text-ink-muted">Restaurar guarda primero la versión actual.</p>
    </aside>
  )
}
