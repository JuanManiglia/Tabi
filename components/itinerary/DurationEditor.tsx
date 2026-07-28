'use client'
import { useState, useRef, useEffect } from 'react'
import { cn } from '@/lib/utils'

const PRESETS = [5, 10, 15, 30, 45, 60, 90, 120]

const fmtPreset = (min: number) =>
  min >= 60 ? `${Math.floor(min / 60)}h${min % 60 > 0 ? ` ${min % 60}` : ''}` : `${min} min`

interface Props {
  /** duration_min actual — null si usa el default de categoría. */
  value: number | null
  onChange: (minutes: number | null) => void
  /** El elemento que abre el popover — cada superficie (tarjeta, fila del
   *  sheet, ficha) trae su propio estilo de chip, esto solo le pasa el toggle. */
  trigger: (props: { onClick: () => void }) => React.ReactNode
  align?: 'left' | 'right'
}

/**
 * Popover para editar la estancia manual de una parada — presets rápidos +
 * libre + "quitar" para volver al default de categoría. Reusado por la
 * tarjeta del itinerario, la fila del sheet móvil y (donde sale barato) la
 * ficha del mapa, para no triplicar la lógica de guardado/reversión.
 */
export function DurationEditor({ value, onChange, trigger, align = 'left' }: Props) {
  const [open, setOpen] = useState(false)
  const [custom, setCustom] = useState('')
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onOutside = (e: MouseEvent) => { if (!wrapRef.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', onOutside)
    return () => document.removeEventListener('mousedown', onOutside)
  }, [open])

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
    <div
      ref={wrapRef}
      className="relative inline-block"
      onClick={e => e.stopPropagation()}
      onMouseDown={e => e.stopPropagation()}
    >
      {trigger({ onClick: () => setOpen(v => !v) })}
      {open && (
        <div
          className={cn(
            'absolute top-full mt-1 z-20 w-56 bg-surface rounded-xl border border-ink/[0.08] shadow-card p-3 space-y-2.5',
            align === 'right' ? 'right-0' : 'left-0',
          )}
        >
          <p className="text-[11px] font-semibold text-ink-muted">Duración de la visita</p>
          <div className="grid grid-cols-4 gap-1">
            {PRESETS.map(min => (
              <button
                key={min}
                onClick={() => pick(min)}
                className={cn(
                  'px-1.5 py-1 rounded-lg text-[11px] font-semibold transition-colors',
                  value === min ? 'bg-brand-400/10 text-brand-400' : 'text-ink-muted hover:bg-surface-subtle hover:text-ink',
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
              placeholder="Libre (min)"
              value={custom}
              onChange={e => setCustom(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') applyCustom() }}
              className="w-full px-2 py-1.5 text-[12px] bg-surface-subtle border border-ink/[0.08] rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-400/30 text-ink"
            />
            <button
              onClick={applyCustom}
              disabled={!custom}
              className="px-2.5 py-1.5 text-[11px] font-semibold text-white bg-brand-400 rounded-lg disabled:opacity-40 hover:bg-brand-500 transition-colors"
            >
              OK
            </button>
          </div>
          {value != null && (
            <button
              onClick={() => pick(null)}
              className="text-[11px] font-semibold text-brand-500 hover:text-brand-600 transition-colors"
            >
              Quitar (usar default)
            </button>
          )}
        </div>
      )}
    </div>
  )
}
