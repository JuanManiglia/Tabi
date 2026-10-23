'use client'
import { useState } from 'react'
import { cn } from '@/lib/utils'
import { EditorShell } from './EditorShell'

const PRESETS = [5, 10, 15, 30, 45, 60, 90, 120]

const fmtPreset = (min: number) =>
  min >= 60 ? `${Math.floor(min / 60)}h${min % 60 > 0 ? ` ${min % 60}` : ''}` : `${min} min`

interface Props {
  /** duration_min actual — null si usa el default de categoría. */
  value: number | null
  onChange: (minutes: number | null) => void
  /** El elemento que abre el editor — cada superficie (tarjeta, ficha) trae su
   *  propio estilo de chip, esto solo le pasa el toggle. */
  trigger: (props: { onClick: () => void }) => React.ReactNode
  /** Solo aplica al popover de escritorio — en móvil el sheet siempre ocupa el ancho completo. */
  align?: 'left' | 'right'
  title?: string
}

/**
 * Editor de la estancia manual de una parada — presets rápidos + libre +
 * "quitar" para volver al default de categoría. Reusado por la tarjeta del
 * itinerario y la ficha del mapa.
 *
 * S6-hotfix: va sobre EditorShell (el mismo cascarón que TimeEditor y
 * MoveEditor): popover PORTADO a <body> con posición fija en escritorio y
 * bottom sheet en móvil. El popover `position:absolute` anterior quedaba
 * recortado por el `overflow-hidden` de la tarjeta del itinerario (solo se
 * veían "5 min · 10 min · 15 min · 30…"), igual que le pasaba al sheet móvil
 * antes de portarse.
 */
export function DurationEditor({ value, onChange, trigger, align = 'left', title = 'Duración de la visita' }: Props) {
  const [open, setOpen] = useState(false)
  const [custom, setCustom] = useState('')

  const pick = (minutes: number | null) => {
    onChange(minutes)
    setOpen(false)
    setCustom('')
  }

  const applyCustom = () => {
    const n = parseInt(custom, 10)
    if (n > 0) pick(n)
  }

  return (
    <EditorShell open={open} onOpenChange={setOpen} trigger={trigger} title={title} align={align} widthPx={240}>
      <div className="grid grid-cols-4 gap-1 md:gap-1">
        {PRESETS.map(min => (
          <button
            key={min}
            onClick={() => pick(min)}
            className={cn(
              'px-1.5 py-2 md:py-1 rounded-lg text-[12px] md:text-[11px] font-semibold transition-colors',
              value === min
                ? 'bg-brand-400 text-white md:bg-brand-400/10 md:text-brand-400'
                : 'bg-surface-subtle md:bg-transparent text-ink-muted hover:bg-surface-subtle hover:text-ink',
            )}
          >
            {fmtPreset(min)}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-1.5">
        <input
          type="number"
          min={1}
          inputMode="numeric"
          placeholder="Libre (min)"
          value={custom}
          onChange={e => setCustom(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') applyCustom() }}
          className="w-full px-2 py-2 md:py-1.5 text-[13px] md:text-[12px] bg-surface-subtle border border-ink/[0.08] rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-400/30 text-ink"
        />
        <button
          onClick={applyCustom}
          disabled={!custom}
          className="px-2.5 py-2 md:py-1.5 text-[12px] md:text-[11px] font-semibold text-white bg-brand-400 rounded-lg disabled:opacity-40 hover:bg-brand-500 transition-colors"
        >
          OK
        </button>
      </div>
      {value != null && (
        <button
          onClick={() => pick(null)}
          className="text-[12px] md:text-[11px] font-semibold text-brand-500 hover:text-brand-600 transition-colors"
        >
          Quitar (usar default)
        </button>
      )}
    </EditorShell>
  )
}
