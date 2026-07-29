'use client'
import { useState, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useIsDesktop } from '@/lib/hooks/useIsDesktop'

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
 * En escritorio es un popover anclado (comportamiento original). En móvil es
 * un BOTTOM SHEET portado a <body> (mismo patrón que ExpenseSheet) — un
 * popover `position:absolute` dentro de la tarjeta del itinerario queda
 * recortado por el `overflow-hidden` de su contenedor (ver PlaceItem.tsx),
 * así que en pantallas estrechas necesita escapar del todo con un portal en
 * vez de intentar reposicionarse dentro de la tarjeta.
 */
export function DurationEditor({ value, onChange, trigger, align = 'left', title = 'Duración de la visita' }: Props) {
  const [open, setOpen] = useState(false)
  const [custom, setCustom] = useState('')
  const [mounted, setMounted] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const isDesktop = useIsDesktop()

  useEffect(() => { setMounted(true) }, [])

  // Click-outside solo tiene sentido para el popover anclado — el sheet móvil
  // se cierra con su propio overlay.
  useEffect(() => {
    if (!open || !isDesktop) return
    const onOutside = (e: MouseEvent) => { if (!wrapRef.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', onOutside)
    return () => document.removeEventListener('mousedown', onOutside)
  }, [open, isDesktop])

  const pick = (minutes: number | null) => {
    onChange(minutes)
    setOpen(false)
    setCustom('')
  }

  const applyCustom = () => {
    const n = parseInt(custom, 10)
    if (n > 0) pick(n)
  }

  if (isDesktop) {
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
            <p className="text-[11px] font-semibold text-ink-muted">{title}</p>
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

  // Móvil — bottom sheet portado a <body>, nunca se corta contra la tarjeta.
  return (
    <div onClick={e => e.stopPropagation()} onMouseDown={e => e.stopPropagation()}>
      {trigger({ onClick: () => setOpen(true) })}
      {mounted && createPortal(
        <AnimatePresence>
          {open && (
            <>
              <motion.div
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="fixed inset-0 bg-black/40 z-40" onClick={() => setOpen(false)}
              />
              <motion.div
                initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
                transition={{ type: 'spring', damping: 30, stiffness: 320 }}
                className="fixed bottom-0 inset-x-0 z-50 bg-surface rounded-t-3xl shadow-hero px-5 pt-3 max-w-xl mx-auto"
                style={{ paddingBottom: 'calc(24px + var(--tabi-safe-bottom))' }}
              >
                <div className="w-10 h-1 bg-ink/10 rounded-full mx-auto mb-4" />
                <div className="flex items-center justify-between mb-5">
                  <p className="font-semibold text-ink">{title}</p>
                  <button
                    onClick={() => setOpen(false)}
                    className="p-1.5 rounded-full hover:bg-surface-subtle text-ink-faint transition-colors"
                  >
                    <X size={18} />
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-2 mb-4">
                  {PRESETS.map(min => (
                    <button
                      key={min}
                      onClick={() => pick(min)}
                      className={cn(
                        'py-3 rounded-xl text-[13px] font-semibold transition-colors',
                        value === min ? 'bg-brand-400 text-white' : 'bg-surface-subtle text-ink-muted',
                      )}
                    >
                      {fmtPreset(min)}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 mb-3">
                  <input
                    type="number"
                    min={1}
                    inputMode="numeric"
                    placeholder="Libre (min)"
                    value={custom}
                    onChange={e => setCustom(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') applyCustom() }}
                    className="flex-1 px-3 py-3 text-[14px] bg-surface-subtle border border-ink/[0.08] rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-400/30 text-ink"
                  />
                  <button
                    onClick={applyCustom}
                    disabled={!custom}
                    className="px-4 py-3 text-[13px] font-semibold text-white bg-brand-400 rounded-xl disabled:opacity-40"
                  >
                    OK
                  </button>
                </div>
                {value != null && (
                  <button
                    onClick={() => pick(null)}
                    className="w-full py-3 mb-1 text-[13px] font-semibold text-brand-500 text-center"
                  >
                    Quitar (usar default)
                  </button>
                )}
              </motion.div>
            </>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  )
}
