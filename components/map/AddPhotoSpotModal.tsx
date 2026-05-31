'use client'
import { useEffect, useState, useRef } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { X, Camera, ImagePlus, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'
import { createPhotoSpot } from '@/app/actions/photoSpots'

interface Props {
  open: boolean
  location: { lat: number; lng: number } | null
  onClose: () => void
  onCreated: () => void
}

const EASE = [0.23, 1, 0.32, 1] as const

const TIME_OPTIONS = [
  { id: 'sunrise',   label: 'Amanecer' },
  { id: 'morning',   label: 'Mañana' },
  { id: 'noon',      label: 'Mediodía' },
  { id: 'afternoon', label: 'Tarde' },
  { id: 'sunset',    label: 'Atardecer' },
  { id: 'blue_hour', label: 'Hora azul' },
  { id: 'night',     label: 'Noche' },
]

const BUCKET = 'photo-spots'

export function AddPhotoSpotModal({ open, location, onClose, onCreated }: Props) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => { setMounted(true) }, [])

  const [file, setFile]           = useState<File | null>(null)
  const [previewUrl, setPreview]  = useState<string | null>(null)
  const [caption, setCaption]     = useState('')
  const [timeOfDay, setTimeOfDay] = useState<string | null>(null)
  const [tagsInput, setTagsInput] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) {
      setFile(null); setPreview(null); setCaption(''); setTimeOfDay(null); setTagsInput('')
    }
  }, [open])

  useEffect(() => {
    if (!file) { setPreview(null); return }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  const handleSubmit = async () => {
    if (!file || !location) {
      toast.error(!location ? 'Falta tu ubicación' : 'Selecciona una foto')
      return
    }
    setSubmitting(true)
    try {
      const sb = createClient()
      const { data: { user } } = await sb.auth.getUser()
      if (!user) throw new Error('No autenticado')

      const ext  = file.name.split('.').pop()?.toLowerCase() || 'jpg'
      const path = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`

      const { error: upErr } = await sb.storage.from(BUCKET).upload(path, file, {
        cacheControl: '3600',
        upsert: false,
        contentType: file.type,
      })
      if (upErr) throw upErr
      const { data: pub } = sb.storage.from(BUCKET).getPublicUrl(path)

      const tags = tagsInput
        .split(/[,\s]+/)
        .map(t => t.trim().replace(/^#/, '').toLowerCase())
        .filter(t => t.length > 0 && t.length <= 30)
        .slice(0, 8)

      await createPhotoSpot({
        lat: location.lat,
        lng: location.lng,
        photoUrl: pub.publicUrl,
        photoPath: path,
        caption: caption.trim() || null,
        bestTimeOfDay: timeOfDay,
        tags,
      })
      toast.success('¡Photo spot añadido! +30 XP')
      onCreated()
      onClose()
    } catch (e) {
      toast.error((e as Error).message || 'No se pudo subir')
    } finally {
      setSubmitting(false)
    }
  }

  const content = (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 z-[80] bg-ink/40 backdrop-blur-sm"
          />
          <div className="fixed inset-0 z-[90] flex items-center justify-center p-3 pointer-events-none">
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0,  scale: 1    }}
              exit={{ opacity: 0, y: 8, scale: 0.97 }}
              transition={{ duration: 0.24, ease: EASE }}
              className="w-full max-w-[420px] max-h-[88vh] bg-surface rounded-2xl border border-ink/10 shadow-modal overflow-hidden flex flex-col pointer-events-auto"
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-ink/[0.06]">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="flex-shrink-0 w-7 h-7 rounded-lg bg-violet-500/15 flex items-center justify-center text-violet-500">
                    <Camera size={14} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-ink leading-tight">Nuevo photo spot</p>
                    <p className="text-[11px] text-ink-faint leading-tight">
                      {location ? 'Usará tu ubicación actual' : 'Esperando tu ubicación…'}
                    </p>
                  </div>
                </div>
                <button onClick={onClose} aria-label="Cerrar" className="p-1 rounded-md text-ink-faint hover:text-ink hover:bg-ink/[0.06] transition-colors">
                  <X size={16} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {/* Photo picker */}
                <div>
                  <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    className={cn(
                      'w-full aspect-[4/3] rounded-xl border-2 border-dashed flex items-center justify-center overflow-hidden transition-colors',
                      previewUrl ? 'border-transparent' : 'border-ink/15 hover:border-violet-400 bg-surface-subtle/40',
                    )}
                  >
                    {previewUrl ? (
                      <img src={previewUrl} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <div className="flex flex-col items-center gap-1.5 text-ink-faint">
                        <ImagePlus size={28} />
                        <span className="text-[12px] font-medium">Subir foto</span>
                        <span className="text-[10.5px]">JPG, PNG o WebP · máx 5 MB</span>
                      </div>
                    )}
                  </button>
                  <input
                    ref={inputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    capture="environment"
                    hidden
                    onChange={e => {
                      const f = e.target.files?.[0]
                      if (!f) return
                      if (f.size > 5 * 1024 * 1024) { toast.error('La foto pesa más de 5 MB'); return }
                      setFile(f)
                    }}
                  />
                  {previewUrl && (
                    <button onClick={() => { setFile(null); setPreview(null) }} className="mt-2 text-[11px] text-ink-faint hover:text-ink underline">
                      Cambiar foto
                    </button>
                  )}
                </div>

                {/* Caption */}
                <div>
                  <label className="block text-[11.5px] font-medium text-ink-muted mb-1">Caption (opcional)</label>
                  <textarea
                    value={caption}
                    onChange={e => setCaption(e.target.value.slice(0, 280))}
                    placeholder="Súbete al banco de la izquierda al amanecer y enfoca al sur…"
                    rows={2}
                    className="w-full text-[13px] text-ink bg-surface-subtle border border-ink/[0.10] rounded-lg px-3 py-2 resize-none focus:outline-none focus:ring-2 focus:ring-violet-400/30 placeholder:text-ink-faint"
                  />
                  <p className="text-[10.5px] text-ink-faint mt-1 text-right tabular-nums">{caption.length}/280</p>
                </div>

                {/* Best time */}
                <div>
                  <label className="block text-[11.5px] font-medium text-ink-muted mb-1.5">Mejor momento del día</label>
                  <div className="flex flex-wrap gap-1">
                    {TIME_OPTIONS.map(t => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setTimeOfDay(timeOfDay === t.id ? null : t.id)}
                        className={cn(
                          'px-2.5 py-1 rounded-full text-[11.5px] font-medium border transition-colors',
                          timeOfDay === t.id
                            ? 'bg-violet-500 text-white border-violet-500'
                            : 'bg-surface text-ink-muted border-ink/[0.10] hover:border-violet-400/50',
                        )}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Tags */}
                <div>
                  <label className="block text-[11.5px] font-medium text-ink-muted mb-1">Tags (opcional)</label>
                  <input
                    type="text"
                    value={tagsInput}
                    onChange={e => setTagsInput(e.target.value)}
                    placeholder="arquitectura, gótico, panorámica"
                    className="w-full text-[13px] text-ink bg-surface-subtle border border-ink/[0.10] rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-violet-400/30 placeholder:text-ink-faint"
                  />
                  <p className="text-[10.5px] text-ink-faint mt-1">Separados por coma o espacio · máximo 8</p>
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2 px-4 py-3 border-t border-ink/[0.06]">
                <button
                  onClick={onClose}
                  disabled={submitting}
                  className="px-3 py-2 text-[12.5px] font-medium text-ink-muted hover:text-ink rounded-lg hover:bg-ink/[0.04] transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleSubmit}
                  disabled={submitting || !file || !location}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-[12.5px] font-semibold bg-violet-500 text-white hover:bg-violet-600 disabled:opacity-60 transition-colors"
                >
                  {submitting ? <Loader2 size={13} className="animate-spin" /> : <Camera size={13} />}
                  {submitting ? 'Subiendo…' : 'Publicar photo spot'}
                </button>
              </div>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  )

  if (!mounted) return null
  return createPortal(content, document.body)
}
