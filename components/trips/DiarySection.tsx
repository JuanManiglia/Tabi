'use client'
import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  BookOpen, Plus, Trash2, MapPin, Calendar, Sparkles,
  X, Check, Loader2, Copy, ChevronDown, ChevronUp,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { type DiaryEntry } from '@/lib/trips/diary'
import { type DayWithPlaces, type Place } from '@/lib/trips/places'
import { createDiaryEntry, updateDiaryEntry, deleteDiaryEntry } from '@/app/actions/diary'
import { generateInfluencerScript, type DiaryEntryInput } from '@/app/actions/ai'

interface Props {
  tripId: string
  tripTitle: string
  destination: string
  initialEntries: DiaryEntry[]
  itinerary: DayWithPlaces[]
  /** Ronda I — false para un colaborador 'viewer': sin nuevas entradas, sin
   *  editar/borrar las existentes. "Generar guion" queda activo (solo lee). */
  canEdit: boolean
}

export function DiarySection({ tripId, tripTitle, destination, initialEntries, itinerary, canEdit }: Props) {
  const [entries,       setEntries]       = useState<DiaryEntry[]>(initialEntries)
  const [addingDayId,   setAddingDayId]   = useState<string | null>(null)
  const [addingFree,    setAddingFree]    = useState(false)
  const [scriptOpen,    setScriptOpen]    = useState(false)
  const [mounted,       setMounted]       = useState(false)

  useEffect(() => { setMounted(true) }, [])

  // Group entries by day_id (null = free entries, shown at top)
  const grouped = useMemo(() => {
    const map = new Map<string | null, DiaryEntry[]>()
    map.set(null, [])
    itinerary.forEach(d => map.set(d.id, []))
    entries.forEach(e => {
      const key = e.day_id ?? null
      if (!map.has(key)) map.set(key, [])
      map.get(key)!.push(e)
    })
    return map
  }, [entries, itinerary])

  const handleCreated = (entry: DiaryEntry) => {
    setEntries(prev => [...prev, entry])
    setAddingDayId(null)
    setAddingFree(false)
  }

  const handleUpdated = (id: string, content: string) => {
    setEntries(prev => prev.map(e => e.id === id ? { ...e, content } : e))
  }

  const handleDeleted = (id: string) => {
    setEntries(prev => prev.filter(e => e.id !== id))
  }

  const freeEntries = grouped.get(null) ?? []

  return (
    <div className="max-w-2xl space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 flex items-center justify-center">
            <BookOpen size={18} className="text-amber-500" />
          </div>
          <div>
            <p className="font-display font-semibold text-ink">Diario del viaje</p>
            <p className="text-xs text-ink-faint">{entries.length} {entries.length === 1 ? 'entrada' : 'entradas'}</p>
          </div>
        </div>

        <button
          onClick={() => setScriptOpen(true)}
          disabled={entries.filter(e => e.content.trim()).length === 0}
          className="flex items-center gap-2 px-3 py-2 bg-brand-400 text-white text-xs font-semibold rounded-xl hover:bg-brand-500 disabled:opacity-40 transition-colors shadow-floating"
        >
          <Sparkles size={13} />
          Generar guion
        </button>
      </div>

      {/* Free entries (not linked to any day) */}
      {(freeEntries.length > 0 || addingFree) && (
        <div className="space-y-3">
          <p className="text-[11px] font-semibold text-ink-faint uppercase tracking-wide">Notas generales</p>
          {freeEntries.map(entry => (
            <EntryCard
              key={entry.id}
              entry={entry}
              itinerary={itinerary}
              onUpdated={handleUpdated}
              onDeleted={handleDeleted}
              canEdit={canEdit}
            />
          ))}
          {canEdit && addingFree && (
            <NewEntryCard
              tripId={tripId}
              dayId={null}
              placeId={null}
              onCreated={handleCreated}
              onCancel={() => setAddingFree(false)}
            />
          )}
        </div>
      )}

      {/* Entries grouped by day */}
      {itinerary.map(day => {
        const dayEntries = grouped.get(day.id) ?? []
        const isAddingHere = addingDayId === day.id
        const dateLabel = day.date
          ? new Date(day.date + 'T00:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })
          : `Día ${day.day_number}`

        return (
          <DayGroup
            key={day.id}
            day={day}
            dateLabel={dateLabel}
            entries={dayEntries}
            isAdding={isAddingHere}
            itinerary={itinerary}
            onStartAdding={() => setAddingDayId(day.id)}
            onCreated={handleCreated}
            onCancelAdding={() => setAddingDayId(null)}
            onUpdated={handleUpdated}
            onDeleted={handleDeleted}
            canEdit={canEdit}
          />
        )
      })}

      {/* Add free entry / empty state */}
      {entries.length === 0 && !addingFree && (
        <div className="flex flex-col items-center text-center py-8 max-w-xs mx-auto">
          <p className="text-ink-muted text-sm">Empieza a escribir tus primeras impresiones del viaje.</p>
        </div>
      )}

      {canEdit && (
        <button
          onClick={() => setAddingFree(true)}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl border-2 border-dashed border-ink/[0.08] hover:border-brand-400/40 text-sm text-ink-muted hover:text-brand-400 transition-colors"
        >
          <Plus size={16} />
          Nueva nota general
        </button>
      )}

      {/* Script modal */}
      {mounted && (
        <ScriptModal
          open={scriptOpen}
          tripTitle={tripTitle}
          destination={destination}
          entries={entries}
          itinerary={itinerary}
          onClose={() => setScriptOpen(false)}
        />
      )}
    </div>
  )
}

// ─── Day group ────────────────────────────────────────────────────────────────

function DayGroup({
  day, dateLabel, entries, isAdding, itinerary,
  onStartAdding, onCreated, onCancelAdding, onUpdated, onDeleted, canEdit,
}: {
  day: DayWithPlaces
  dateLabel: string
  entries: DiaryEntry[]
  isAdding: boolean
  itinerary: DayWithPlaces[]
  onStartAdding: () => void
  onCreated: (e: DiaryEntry) => void
  onCancelAdding: () => void
  onUpdated: (id: string, content: string) => void
  onDeleted: (id: string) => void
  canEdit: boolean
}) {
  const [collapsed, setCollapsed] = useState(false)

  return (
    <div className="space-y-2">
      {/* Day header */}
      <div className="flex items-center gap-3">
        <div className="flex flex-col items-center justify-center w-10 h-10 rounded-xl bg-brand-50 flex-shrink-0">
          <span className="text-[10px] font-bold text-brand-400 uppercase leading-none">
            {day.date ? new Date(day.date + 'T00:00:00').toLocaleDateString('es-ES', { weekday: 'short' }) : `D${day.day_number}`}
          </span>
          {day.date && (
            <span className="text-base font-bold text-brand-500 leading-none">
              {new Date(day.date + 'T00:00:00').getDate()}
            </span>
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-ink capitalize">{dateLabel}</p>
          <p className="text-xs text-ink-faint">{entries.length} {entries.length === 1 ? 'entrada' : 'entradas'}</p>
        </div>
        <div className="flex items-center gap-1">
          {canEdit && (
            <button
              onClick={onStartAdding}
              title="Nueva entrada para este día"
              className="p-1.5 rounded-lg text-ink-faint hover:text-brand-400 hover:bg-brand-50 transition-colors"
            >
              <Plus size={14} />
            </button>
          )}
          {entries.length > 0 && (
            <button
              onClick={() => setCollapsed(v => !v)}
              className="p-1.5 rounded-lg text-ink-faint hover:text-ink transition-colors"
            >
              {collapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
            </button>
          )}
        </div>
      </div>

      {/* Entries */}
      {!collapsed && (
        <div className="ml-13 pl-3 border-l-2 border-ink/[0.06] space-y-3">
          {entries.map(entry => (
            <EntryCard
              key={entry.id}
              entry={entry}
              itinerary={itinerary}
              onUpdated={onUpdated}
              onDeleted={onDeleted}
              canEdit={canEdit}
            />
          ))}
          {canEdit && isAdding && (
            <NewEntryCard
              tripId={day.trip_id}
              dayId={day.id}
              placeId={null}
              places={day.places}
              onCreated={onCreated}
              onCancel={onCancelAdding}
            />
          )}
          {canEdit && entries.length === 0 && !isAdding && (
            <button
              onClick={onStartAdding}
              className="w-full text-left px-3 py-3 rounded-xl border border-dashed border-ink/[0.08] hover:border-brand-400/30 text-xs text-ink-faint hover:text-brand-400 transition-colors"
            >
              + Escribir sobre este día…
            </button>
          )}
        </div>
      )}
    </div>
  )
}

// ─── Entry card ───────────────────────────────────────────────────────────────

type SaveStatus = 'idle' | 'saving' | 'saved'

function EntryCard({
  entry, itinerary, onUpdated, onDeleted, canEdit,
}: {
  entry: DiaryEntry
  itinerary: DayWithPlaces[]
  onUpdated: (id: string, content: string) => void
  onDeleted: (id: string) => void
  canEdit: boolean
}) {
  const [value,    setValue]    = useState(entry.content)
  const [status,   setStatus]   = useState<SaveStatus>('idle')
  const [deleting, setDeleting] = useState(false)
  const timerRef   = useRef<ReturnType<typeof setTimeout> | null>(null)
  const savedValue = useRef(entry.content)

  // Find place name if linked
  const placeName = useMemo(() => {
    if (!entry.place_id) return null
    for (const day of itinerary) {
      const p = day.places.find(p => p.id === entry.place_id)
      if (p) return p.title
    }
    return entry.place_title ?? null
  }, [entry.place_id, entry.place_title, itinerary])

  const save = useCallback(async (text: string) => {
    if (text === savedValue.current) return
    setStatus('saving')
    try {
      await updateDiaryEntry(entry.id, entry.trip_id, text)
      savedValue.current = text
      onUpdated(entry.id, text)
      setStatus('saved')
      setTimeout(() => setStatus('idle'), 2000)
    } catch {
      setStatus('idle')
    }
  }, [entry.id, entry.trip_id, onUpdated])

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

  const handleDelete = async () => {
    setDeleting(true)
    try {
      await deleteDiaryEntry(entry.id, entry.trip_id)
      onDeleted(entry.id)
    } catch {
      toast.error('No se pudo eliminar')
      setDeleting(false)
    }
  }

  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current) }, [])

  return (
    <div className="group bg-surface rounded-2xl border border-ink/[0.06] shadow-card overflow-hidden">
      {/* Context bar */}
      {(placeName || entry.day_id) && (
        <div className="flex items-center gap-2 px-4 pt-3 pb-1">
          {placeName && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-600 dark:text-amber-300 bg-amber-500/10 px-2 py-0.5 rounded-full">
              <MapPin size={9} />
              {placeName}
            </span>
          )}
        </div>
      )}

      {/* Textarea */}
      <textarea
        value={value}
        onChange={handleChange}
        onBlur={handleBlur}
        readOnly={!canEdit}
        placeholder="Escribe tus impresiones, sensaciones, lo que viste, oliste, sentiste…"
        rows={4}
        className="w-full resize-none bg-transparent px-4 py-3 text-sm text-ink leading-relaxed placeholder:text-ink-faint/60 focus:outline-none"
      />

      {/* Footer */}
      <div className="flex items-center justify-between px-4 pb-3">
        <div className="h-4 flex items-center">
          {status === 'saving' && (
            <span className="flex items-center gap-1 text-[10px] text-ink-faint">
              <Loader2 size={10} className="animate-spin" /> Guardando…
            </span>
          )}
          {status === 'saved' && (
            <span className="flex items-center gap-1 text-[10px] text-emerald-500">
              <Check size={10} /> Guardado
            </span>
          )}
        </div>
        {canEdit && (
          <button
            onClick={handleDelete}
            disabled={deleting}
            className="p-1.5 rounded-lg text-ink-faint hover:text-red-500 opacity-0 group-hover:opacity-100 transition-[opacity,color] duration-150"
          >
            {deleting ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
          </button>
        )}
      </div>
    </div>
  )
}

// ─── New entry card ───────────────────────────────────────────────────────────

function NewEntryCard({
  tripId, dayId, placeId: initialPlaceId, places = [], onCreated, onCancel,
}: {
  tripId: string
  dayId: string | null
  placeId: string | null
  places?: Place[]
  onCreated: (e: DiaryEntry) => void
  onCancel: () => void
}) {
  const [content,  setContent]  = useState('')
  const [placeId,  setPlaceId]  = useState<string | null>(initialPlaceId)
  const [saving,   setSaving]   = useState(false)

  const handleSave = async () => {
    setSaving(true)
    try {
      const entry = await createDiaryEntry({ tripId, dayId, placeId, content })
      onCreated(entry)
    } catch {
      toast.error('No se pudo crear la entrada')
      setSaving(false)
    }
  }

  return (
    <div className="bg-surface rounded-2xl border-2 border-brand-400/30 shadow-card overflow-hidden">
      {/* Place selector (only if day has places) */}
      {places.length > 0 && (
        <div className="px-4 pt-3 pb-1">
          <select
            value={placeId ?? ''}
            onChange={e => setPlaceId(e.target.value || null)}
            className="text-[11px] font-medium text-ink-muted bg-surface-subtle border border-ink/[0.08] rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-brand-400/30"
          >
            <option value="">Sin lugar específico</option>
            {places.map(p => (
              <option key={p.id} value={p.id}>{p.title}</option>
            ))}
          </select>
        </div>
      )}

      <textarea
        value={content}
        onChange={e => setContent(e.target.value)}
        placeholder="Escribe tus impresiones, sensaciones, lo que viste, oliste, sentiste…"
        rows={4}
        autoFocus
        className="w-full resize-none bg-transparent px-4 py-3 text-sm text-ink leading-relaxed placeholder:text-ink-faint/60 focus:outline-none"
      />

      <div className="flex items-center justify-end gap-2 px-4 pb-3">
        <button
          onClick={onCancel}
          className="px-3 py-1.5 text-xs text-ink-muted hover:text-ink rounded-lg transition-colors"
        >
          Cancelar
        </button>
        <button
          onClick={handleSave}
          disabled={saving || !content.trim()}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-brand-400 text-white text-xs font-semibold rounded-lg hover:bg-brand-500 disabled:opacity-60 transition-colors"
        >
          {saving ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
          Guardar
        </button>
      </div>
    </div>
  )
}

// ─── Script modal ─────────────────────────────────────────────────────────────

function ScriptModal({
  open, tripTitle, destination, entries, itinerary, onClose,
}: {
  open: boolean
  tripTitle: string
  destination: string
  entries: DiaryEntry[]
  itinerary: DayWithPlaces[]
  onClose: () => void
}) {
  const [generating, setGenerating] = useState(false)
  const [script,     setScript]     = useState<string | null>(null)
  const [copied,     setCopied]     = useState(false)

  const handleGenerate = async () => {
    setGenerating(true)
    setScript(null)
    try {
      const inputs: DiaryEntryInput[] = entries
        .filter(e => e.content.trim())
        .map(e => {
          const day = e.day_id ? itinerary.find(d => d.id === e.day_id) : null
          const place = e.place_id
            ? itinerary.flatMap(d => d.places).find(p => p.id === e.place_id)
            : null
          return {
            dayNumber:  day?.day_number ?? e.day_number ?? null,
            dayDate:    day?.date       ?? e.day_date   ?? null,
            placeTitle: place?.title    ?? e.place_title ?? null,
            content:    e.content,
          }
        })

      const result = await generateInfluencerScript({ tripTitle, destination, entries: inputs })
      setScript(result)
    } catch {
      toast.error('No se pudo generar el guion')
    } finally {
      setGenerating(false)
    }
  }

  const handleCopy = async () => {
    if (!script) return
    await navigator.clipboard.writeText(script)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
    toast.success('Guion copiado')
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
            className="fixed bottom-0 inset-x-0 z-50 bg-surface rounded-t-3xl shadow-hero max-w-2xl mx-auto max-h-[90vh] flex flex-col"
          >
            {/* Header */}
            <div className="flex-shrink-0 px-5 pt-3 pb-4 border-b border-ink/[0.06]">
              <div className="w-10 h-1 bg-ink/10 rounded-full mx-auto mb-4" />
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles size={16} className="text-brand-400" />
                  <p className="font-semibold text-ink">Guion de influencer</p>
                </div>
                <div className="flex items-center gap-2">
                  {script && (
                    <button
                      onClick={handleCopy}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl bg-surface-subtle hover:bg-brand-50 text-ink-muted hover:text-brand-400 transition-colors"
                    >
                      {copied ? <Check size={12} /> : <Copy size={12} />}
                      {copied ? 'Copiado' : 'Copiar'}
                    </button>
                  )}
                  <button onClick={onClose} className="p-1.5 rounded-full hover:bg-surface-subtle text-ink-faint">
                    <X size={18} />
                  </button>
                </div>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {!script && !generating && (
                <div className="flex flex-col items-center text-center py-8 gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-brand-50 flex items-center justify-center">
                    <Sparkles size={24} className="text-brand-400" />
                  </div>
                  <div>
                    <p className="font-semibold text-ink">Genera tu guion con IA</p>
                    <p className="text-sm text-ink-muted mt-1 max-w-xs text-balance">
                      Claude leerá todas tus entradas del diario y creará un guion listo para grabar, con hook, highlights y CTAs.
                    </p>
                  </div>
                  <button
                    onClick={handleGenerate}
                    className="flex items-center gap-2 px-5 py-3 bg-brand-400 text-white font-semibold rounded-2xl hover:bg-brand-500 transition-colors shadow-floating"
                  >
                    <Sparkles size={16} />
                    Generar guion
                  </button>
                </div>
              )}

              {generating && (
                <div className="flex flex-col items-center justify-center py-12 gap-3">
                  <Loader2 size={28} className="animate-spin text-brand-400" />
                  <p className="text-sm text-ink-muted">Claude está leyendo tu diario…</p>
                </div>
              )}

              {script && (
                <div className="prose prose-sm max-w-none">
                  <pre className="whitespace-pre-wrap font-sans text-sm text-ink leading-relaxed bg-transparent p-0">
                    {script}
                  </pre>
                </div>
              )}
            </div>

            {/* Regenerate footer */}
            {script && (
              <div className="flex-shrink-0 px-5 pb-8 pt-3 border-t border-ink/[0.06] flex gap-3">
                <button
                  onClick={handleGenerate}
                  disabled={generating}
                  className="flex-1 flex items-center justify-center gap-2 py-3 border border-brand-400/30 text-brand-400 text-sm font-medium rounded-2xl hover:bg-brand-50 disabled:opacity-60 transition-colors"
                >
                  <Sparkles size={14} />
                  Regenerar
                </button>
                <button
                  onClick={handleCopy}
                  className="flex-1 flex items-center justify-center gap-2 py-3 bg-brand-400 text-white text-sm font-semibold rounded-2xl hover:bg-brand-500 transition-colors"
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  {copied ? '¡Copiado!' : 'Copiar guion'}
                </button>
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )

  return createPortal(sheet, document.body)
}
