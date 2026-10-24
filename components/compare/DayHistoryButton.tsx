'use client'
import { useCallback, useState } from 'react'
import { createPortal } from 'react-dom'
import { History } from 'lucide-react'
import { toast } from 'sonner'
import { type RestoreResult } from '@/app/actions/compare'
import { HistoryPanel } from './HistoryPanel'
import { useDaySnapshots } from './useDaySnapshots'
import { realHistoryActions, type HistoryActions } from './actions'

interface Props {
  tripId: string
  dayId: string
  dayNumber: number
  /** Paradas del día ahora, para la fila "Ahora". */
  placesCount: number
  onRestored: (dayId: string, result: RestoreResult) => void
  actions?: HistoryActions
}

/**
 * Botón "Historial del día" de la cabecera del día en el itinerario. Abre el
 * mismo panel que Comparar versiones: panel lateral en escritorio, hoja desde
 * abajo en móvil.
 */
export function DayHistoryButton({ tripId, dayId, dayNumber, placesCount, onRestored, actions = realHistoryActions }: Props) {
  const [open, setOpen] = useState(false)
  const [restoringId, setRestoringId] = useState<string | null>(null)
  const { state, reload } = useDaySnapshots(tripId, dayId, actions, open)

  const handleRestore = useCallback(async (snapshotId: string) => {
    setRestoringId(snapshotId)
    try {
      const res = await actions.restore(tripId, dayId, snapshotId)
      if (!res.ok) { toast.error(res.error); return }
      onRestored(dayId, res.data)
      toast.success('Día restaurado')
      if (!res.data.historyAvailable) toast.message('Falta aplicar la migración 043: esta restauración no se puede deshacer.')
      void reload()
    } finally {
      setRestoringId(null)
    }
  }, [actions, tripId, dayId, onRestored, reload])

  return (
    <>
      <button
        type="button"
        onClick={e => { e.stopPropagation(); setOpen(true) }}
        title="Historial del día: versiones anteriores"
        aria-label="Historial del día"
        className="p-1.5 rounded-lg text-ink-faint hover:text-ink hover:bg-surface-subtle transition-colors"
      >
        <History size={13} />
      </button>
      {open && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[70]" onClick={e => e.stopPropagation()}>
          <div className="absolute inset-0 bg-black/30" onClick={() => setOpen(false)} aria-hidden />
          <HistoryPanel
            dayNumber={dayNumber}
            state={state}
            nowSummary={`versión actual (${placesCount} ${placesCount === 1 ? 'parada' : 'paradas'})`}
            restoringId={restoringId}
            onRestore={handleRestore}
            onClose={() => setOpen(false)}
            className="absolute inset-x-0 bottom-0 max-h-[75vh] rounded-t-2xl md:inset-y-0 md:left-auto md:right-0 md:w-80 md:max-h-none md:rounded-none"
          />
        </div>,
        document.body,
      )}
    </>
  )
}
