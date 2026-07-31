'use client'
import { useState, useEffect, useRef, useCallback } from 'react'
import { Check, Loader2 } from 'lucide-react'
import { updateTripNotes } from '@/app/actions/trips'

interface Props {
  tripId: string
  initialNotes: string | null
  /** Ronda I — false para un colaborador 'viewer': textarea de solo lectura. */
  canEdit: boolean
}

type SaveStatus = 'idle' | 'saving' | 'saved'

export function NotesSection({ tripId, initialNotes, canEdit }: Props) {
  const [value,  setValue]  = useState(initialNotes ?? '')
  const [status, setStatus] = useState<SaveStatus>('idle')
  const timerRef   = useRef<ReturnType<typeof setTimeout> | null>(null)
  const savedValue = useRef(initialNotes ?? '')

  const save = useCallback(async (text: string) => {
    if (text === savedValue.current) return
    setStatus('saving')
    try {
      await updateTripNotes(tripId, text)
      savedValue.current = text
      setStatus('saved')
      setTimeout(() => setStatus('idle'), 2000)
    } catch {
      setStatus('idle')
    }
  }, [tripId])

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const text = e.target.value
    setValue(text)
    setStatus('idle')
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => save(text), 1200)
  }

  const handleBlur = () => {
    if (timerRef.current) clearTimeout(timerRef.current)
    save(value)
  }

  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current) }, [])

  return (
    <div className="max-w-2xl">
      {/* Toolbar row */}
      <div className="flex items-center justify-between mb-3">
        <p className="text-xs font-medium text-ink-faint uppercase tracking-wide">Notas del viaje</p>
        <div className="h-5 flex items-center">
          {status === 'saving' && (
            <span className="flex items-center gap-1 text-[11px] text-ink-faint">
              <Loader2 size={11} className="animate-spin" /> Guardando…
            </span>
          )}
          {status === 'saved' && (
            <span className="flex items-center gap-1 text-[11px] text-emerald-500">
              <Check size={11} /> Guardado
            </span>
          )}
        </div>
      </div>

      {/* Text area */}
      <textarea
        value={value}
        onChange={handleChange}
        onBlur={handleBlur}
        readOnly={!canEdit}
        placeholder={`Escribe aquí ideas, recordatorios, links útiles, frases en ${' '}japonés… Lo que necesites para este viaje.`}
        rows={16}
        className="w-full resize-none bg-surface border border-ink/[0.06] rounded-2xl px-5 py-4 text-sm text-ink leading-relaxed placeholder:text-ink-faint/60 focus:outline-none focus:ring-2 focus:ring-brand-400/20 focus:border-brand-400/30 shadow-card transition-colors"
      />

      {canEdit && (
        <p className="text-[11px] text-ink-faint mt-2">
          Se guarda automáticamente mientras escribes.
        </p>
      )}
    </div>
  )
}
