'use client'
import { useState, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useIsDesktop } from '@/lib/hooks/useIsDesktop'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** El elemento que abre el editor — cada superficie trae su propio estilo de chip. */
  trigger: (props: { onClick: () => void }) => React.ReactNode
  title: string
  /** Solo aplica al popover de escritorio — en móvil el sheet ocupa el ancho completo. */
  align?: 'left' | 'right'
  /** Ancho del popover de escritorio, en px. */
  widthPx?: number
  children: React.ReactNode
}

/**
 * Cáscara común de TimeEditor y MoveEditor, mismo patrón que DurationEditor:
 * popover anclado en escritorio; en móvil, bottom sheet portado a <body> (un
 * popover absoluto dentro de la tarjeta lo recorta su overflow-hidden). Sólida,
 * sin transparencias.
 */
export function EditorShell({ open, onOpenChange, trigger, title, align = 'left', widthPx = 224, children }: Props) {
  const [mounted, setMounted] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const popRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const isDesktop = useIsDesktop()
  // El padre pasa un callback nuevo en cada render: se lee por ref para no
  // reiniciar los efectos de abajo (que recolocan el popover) en cada render.
  const onOpenChangeRef = useRef(onOpenChange)
  onOpenChangeRef.current = onOpenChange

  useEffect(() => { setMounted(true) }, [])

  // Click-outside solo para el popover anclado — el sheet móvil se cierra con su overlay.
  useEffect(() => {
    if (!open || !isDesktop) return
    const onOutside = (e: MouseEvent) => {
      const t = e.target as Node
      if (!wrapRef.current?.contains(t) && !popRef.current?.contains(t)) onOpenChangeRef.current(false)
    }
    document.addEventListener('mousedown', onOutside)
    return () => document.removeEventListener('mousedown', onOutside)
  }, [open, isDesktop])

  // El popover va PORTADO a <body> con posición fija: la tarjeta del
  // itinerario tiene overflow-hidden y recortaría un popover absoluto alto
  // (la lista de huecos de "Mover"). Se recoloca al abrir y se cierra al
  // desplazar o redimensionar.
  useEffect(() => {
    if (!open || !isDesktop || !wrapRef.current) { setPos(null); return }
    const r = wrapRef.current.getBoundingClientRect()
    const left = Math.max(8, Math.min(align === 'right' ? r.right - widthPx : r.left, window.innerWidth - widthPx - 8))
    const estH = 340
    const top = r.bottom + 4 + estH > window.innerHeight ? Math.max(8, r.top - estH - 4) : r.bottom + 4
    setPos({ top, left })
    const close = (e: Event) => {
      // Desplazar la propia lista del popover no lo cierra.
      if (e.target instanceof Node && popRef.current?.contains(e.target)) return
      onOpenChangeRef.current(false)
    }
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => { window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close) }
  }, [open, isDesktop, align, widthPx])

  if (isDesktop) {
    return (
      <div ref={wrapRef} className="relative inline-block" onClick={e => e.stopPropagation()} onMouseDown={e => e.stopPropagation()}>
        {trigger({ onClick: () => onOpenChange(!open) })}
        {open && pos && mounted && createPortal(
          <div
            ref={popRef}
            style={{ position: 'fixed', top: pos.top, left: pos.left, width: widthPx }}
            className="z-[60] bg-surface rounded-xl border border-ink/[0.08] shadow-card p-3 space-y-2.5"
            onClick={e => e.stopPropagation()}
          >
            <p className="text-[11px] font-semibold text-ink-muted truncate">{title}</p>
            {children}
          </div>,
          document.body,
        )}
      </div>
    )
  }

  return (
    <div onClick={e => e.stopPropagation()} onMouseDown={e => e.stopPropagation()}>
      {trigger({ onClick: () => onOpenChange(true) })}
      {mounted && createPortal(
        <AnimatePresence>
          {open && (
            <>
              <motion.div
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="fixed inset-0 bg-black/40 z-40" onClick={() => onOpenChange(false)}
              />
              <motion.div
                initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
                transition={{ type: 'spring', damping: 30, stiffness: 320 }}
                className="fixed bottom-0 inset-x-0 z-50 bg-surface rounded-t-3xl shadow-hero px-5 pt-3 max-w-xl mx-auto max-h-[80vh] overflow-y-auto space-y-3"
                style={{ paddingBottom: 'calc(24px + var(--tabi-safe-bottom))' }}
              >
                <div className="w-10 h-1 bg-ink/10 rounded-full mx-auto mb-4" />
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-ink truncate">{title}</p>
                  <button onClick={() => onOpenChange(false)} className="p-1.5 rounded-full hover:bg-surface-subtle text-ink-faint transition-colors flex-shrink-0" aria-label="Cerrar">
                    <X size={18} />
                  </button>
                </div>
                {children}
              </motion.div>
            </>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  )
}
