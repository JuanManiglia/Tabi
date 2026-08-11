'use client'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

// Ronda Q (Q7) — lightbox a pantalla completa desde la pestaña Fotos de la
// ficha: portal a body (mismo patrón que DirectionsPanel) para escapar del
// overflow/stacking context de la ficha, z por ENCIMA de DirectionsPanel
// (z-[70]) porque abrir una foto a pantalla completa debe tapar cualquier
// otra cosa abierta en el mapa.

interface Props {
  photos: string[]
  index: number
  onIndexChange: (i: number) => void
  onClose: () => void
}

export function PhotoLightbox({ photos, index, onIndexChange, onClose }: Props) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  // Escape cierra; el scroll del body se bloquea mientras está abierto (si no,
  // en móvil el fondo se desplaza detrás de la foto a pantalla completa).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prevOverflow }
  }, [onClose])

  if (!mounted || photos.length === 0) return null

  const hasPrev = index > 0
  const hasNext = index < photos.length - 1

  const content = (
    <AnimatePresence>
      <motion.div
        key="lightbox-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        className="fixed inset-0 z-[80] bg-black flex flex-col"
      >
        <button
          onClick={onClose}
          aria-label="Cerrar"
          className="absolute top-[calc(var(--tabi-safe-top,0px)+12px)] right-4 z-10 w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
        >
          <X size={18} />
        </button>

        {/* Swipe horizontal = foto anterior/siguiente (drag="x", sin wrap). El
            drag SOLO vive aquí — no hay contenedor padre del que aislarse
            (a diferencia del carrusel de la ficha, P5), así que no hace falta
            stopPropagation. */}
        <motion.div
          key={index}
          drag="x"
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.3}
          onDragEnd={(_, info) => {
            if (info.offset.x < -60 && hasNext) onIndexChange(index + 1)
            else if (info.offset.x > 60 && hasPrev) onIndexChange(index - 1)
          }}
          className="flex-1 flex items-center justify-center touch-none px-2"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photos[index]} alt="" className="max-w-full max-h-full object-contain select-none" draggable={false} />
        </motion.div>

        {photos.length > 1 && (
          <div className="flex-shrink-0 flex items-center justify-center gap-1.5 pb-[calc(var(--tabi-safe-bottom,0px)+16px)] pt-2">
            {photos.map((_, i) => (
              <button
                key={i}
                onClick={() => onIndexChange(i)}
                aria-label={`Foto ${i + 1} de ${photos.length}`}
                className={cn('rounded-full transition-all', i === index ? 'w-5 h-1.5 bg-white' : 'w-1.5 h-1.5 bg-white/40')}
              />
            ))}
          </div>
        )}
      </motion.div>
    </AnimatePresence>
  )

  return createPortal(content, document.body)
}
