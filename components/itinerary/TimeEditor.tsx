'use client'
import { useState } from 'react'
import { EditorShell } from './EditorShell'

interface Props {
  /** start_time actual ("HH:MM" o "HH:MM:SS") — null si la parada no tiene hora fija. */
  value: string | null
  /** "HH:MM" para fijar la hora, null para quitarla. */
  onChange: (time: string | null) => void
  trigger: (props: { onClick: () => void }) => React.ReactNode
  align?: 'left' | 'right'
  title?: string
}

const isHM = (s: string) => /^\d{2}:\d{2}$/.test(s)

/**
 * Editor de la hora fija de una parada (el cronograma la usa como ancla):
 * input de hora + "Guardar" + "Quitar hora". Mismo patrón que DurationEditor
 * (popover en escritorio, bottom sheet en móvil). Reusado por la tarjeta del
 * itinerario y la ficha del mapa.
 */
export function TimeEditor({ value, onChange, trigger, align = 'left', title = 'Hora fija de la parada' }: Props) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')

  const handleOpenChange = (next: boolean) => {
    if (next) setDraft(value ? value.slice(0, 5) : '')
    setOpen(next)
  }
  const save = () => {
    if (!isHM(draft)) return
    onChange(draft)
    setOpen(false)
  }
  const clear = () => { onChange(null); setOpen(false) }

  return (
    <EditorShell open={open} onOpenChange={handleOpenChange} trigger={trigger} title={title} align={align}>
      <div className="flex items-center gap-2">
        <input
          type="time"
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') save() }}
          aria-label="Hora"
          className="flex-1 min-w-0 px-3 py-2.5 md:px-2 md:py-1.5 text-[14px] md:text-[12px] tabular-nums bg-surface-subtle border border-ink/[0.08] rounded-xl md:rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-400/30 text-ink"
        />
        <button
          onClick={save}
          disabled={!isHM(draft)}
          className="px-4 py-2.5 md:px-2.5 md:py-1.5 text-[13px] md:text-[11px] font-semibold text-white bg-brand-400 rounded-xl md:rounded-lg disabled:opacity-40 hover:bg-brand-500 transition-colors"
        >
          Guardar
        </button>
      </div>
      {value && (
        <button onClick={clear} className="w-full md:w-auto py-2 md:py-0 text-[13px] md:text-[11px] font-semibold text-brand-500 hover:text-brand-600 text-center md:text-left transition-colors">
          Quitar hora
        </button>
      )}
    </EditorShell>
  )
}
