'use client'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Loader2, Send, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { getPlaceComments, addPlaceComment, deletePlaceComment, type PlaceComment } from '@/app/actions/social'
import { track } from '@/lib/analytics'

// Hilo corto de comentarios de un lugar (bottom sheet, patrón de la casa).

const fmtWhen = (iso: string) => {
  const d = new Date(iso)
  const days = Math.floor((Date.now() - d.getTime()) / 86_400_000)
  if (days === 0) return d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
  if (days === 1) return 'ayer'
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
}

export function PlaceCommentsSheet({ open, placeId, tripId, placeTitle, onClose, onCountChange }: {
  open: boolean
  placeId: string
  tripId: string
  placeTitle: string
  onClose: () => void
  onCountChange?: (placeId: string, count: number) => void
}) {
  const [comments, setComments] = useState<PlaceComment[]>([])
  const [loading,  setLoading]  = useState(true)
  const [text,     setText]     = useState('')
  const [sending,  setSending]  = useState(false)
  const [mounted,  setMounted]  = useState(false)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => { setMounted(true) }, [])

  useEffect(() => {
    if (!open) return
    setLoading(true)
    getPlaceComments(placeId, tripId)
      .then(res => setComments(res.comments))
      .catch(() => { /* keep empty */ })
      .finally(() => setLoading(false))
  }, [open, placeId, tripId])

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [comments.length])

  const send = async () => {
    const value = text.trim()
    if (!value || sending) return
    setSending(true)
    const created = await addPlaceComment(placeId, tripId, value)
    setSending(false)
    if (!created) { toast.error('No se pudo comentar. ¿Está aplicada la migración 028?'); return }
    track('place_commented')
    setText('')
    setComments(prev => {
      const next = [...prev, created]
      onCountChange?.(placeId, next.length)
      return next
    })
  }

  const remove = async (c: PlaceComment) => {
    setComments(prev => {
      const next = prev.filter(x => x.id !== c.id)
      onCountChange?.(placeId, next.length)
      return next
    })
    const ok = await deletePlaceComment(c.id, tripId)
    if (!ok) {
      setComments(prev => {
        const next = [...prev, c]
        onCountChange?.(placeId, next.length)
        return next
      })
      toast.error('No se pudo eliminar')
    }
  }

  const sheet = (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 z-40"
            onClick={onClose}
          />
          <motion.div
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 320 }}
            className="fixed bottom-0 inset-x-0 z-50 bg-surface rounded-t-3xl shadow-hero max-w-xl mx-auto max-h-[80vh] flex flex-col"
          >
            {/* Handle + header */}
            <div className="flex-shrink-0 px-5 pt-3 pb-3 border-b border-ink/[0.06]">
              <div className="w-10 h-1 bg-ink/10 rounded-full mx-auto mb-3" />
              <div className="flex items-center justify-between gap-3">
                <p className="font-semibold text-ink truncate">{placeTitle}</p>
                <button onClick={onClose} className="p-1.5 rounded-full hover:bg-surface-subtle text-ink-faint flex-shrink-0">
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Comments */}
            <div ref={listRef} className="flex-1 overflow-y-auto px-5 py-4 space-y-3 min-h-[160px]">
              {loading ? (
                <div className="flex items-center justify-center gap-2 text-ink-faint text-sm py-8">
                  <Loader2 size={15} className="animate-spin" /> Cargando…
                </div>
              ) : comments.length === 0 ? (
                <p className="text-center text-sm text-ink-faint py-8 text-balance">
                  Nadie ha opinado todavía. Deja el primer comentario para el grupo.
                </p>
              ) : (
                comments.map(c => (
                  <div key={c.id} className="flex items-start gap-2.5 group">
                    {c.author_avatar ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={c.author_avatar} alt="" className="w-7 h-7 rounded-full object-cover flex-shrink-0" referrerPolicy="no-referrer" />
                    ) : (
                      <div className="w-7 h-7 rounded-full bg-brand-400/15 text-brand-500 flex items-center justify-center text-[11px] font-bold flex-shrink-0">
                        {(c.author_name ?? 'V').slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-[11px] text-ink-faint">
                        <span className="font-semibold text-ink-muted">{c.mine ? 'Tú' : (c.author_name ?? 'Viajero')}</span>
                        {' · '}{fmtWhen(c.created_at)}
                      </p>
                      <p className="text-sm text-ink leading-snug whitespace-pre-wrap break-words">{c.content}</p>
                    </div>
                    {c.mine && (
                      <button
                        onClick={() => remove(c)}
                        title="Eliminar comentario"
                        className="p-1 rounded text-ink-faint/40 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100 focus:opacity-100 flex-shrink-0"
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Composer */}
            <div className="flex-shrink-0 px-5 pb-7 pt-3 border-t border-ink/[0.06] flex gap-2">
              <input
                value={text}
                onChange={e => setText(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); send() } }}
                placeholder="Escribe un comentario…"
                maxLength={500}
                className="flex-1 px-3.5 py-2.5 text-sm bg-surface-subtle border border-ink/[0.08] rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-400/30 text-ink placeholder:text-ink-faint"
              />
              <button
                onClick={send}
                disabled={sending || !text.trim()}
                aria-label="Enviar"
                className="px-3.5 py-2.5 bg-brand-400 text-white rounded-xl disabled:opacity-40 hover:bg-brand-500 transition-colors"
              >
                {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )

  if (!mounted) return null
  return createPortal(sheet, document.body)
}
