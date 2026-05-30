'use client'
import { useState } from 'react'
import { ChevronDown, MessageSquare } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { type TravelMode, TRAVEL_MODE_CONFIG } from '@/lib/trips/routes'
import { updateSegmentNote } from '@/app/actions/places'

interface Props {
  mode: TravelMode
  durationMin: number | null
  onModeChange: (mode: TravelMode) => void
  mapsUrl?: string
  note?: string | null
  toPlaceId?: string
  tripId?: string
  accent?: string
}

const MODE_VERB: Record<TravelMode, string> = {
  WALKING:   'a pie',
  DRIVING:   'en coche',
  TRANSIT:   'en transporte',
  BICYCLING: 'en bici',
}

export function SegmentConnector({ mode, durationMin, onModeChange, mapsUrl, note, toPlaceId, tripId }: Props) {
  const [editing,    setEditing]    = useState(false)
  const [noteValue,  setNoteValue]  = useState(note ?? '')
  const [saving,     setSaving]     = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const hasNote = noteValue.trim().length > 0

  const saveNote = async () => {
    setEditing(false)
    const trimmed = noteValue.trim()
    if (trimmed === (note ?? '').trim() || !toPlaceId || !tripId) return
    setSaving(true)
    try { await updateSegmentNote(toPlaceId, trimmed, tripId) }
    catch { toast.error('No se pudo guardar la nota'); setNoteValue(note ?? '') }
    finally { setSaving(false) }
  }

  const currentConfig = TRAVEL_MODE_CONFIG.find(c => c.id === mode)!
  const ModeIcon      = currentConfig.icon

  const fmtDur = (m: number) =>
    m >= 60
      ? `${Math.floor(m / 60)}h${m % 60 > 0 ? ` ${m % 60}min` : ''}`
      : `${m} min`

  return (
    <div className="pl-[52px] py-0.5 select-none relative group/seg">
      <div className="flex items-center gap-2 py-0.5 text-[11px] text-ink-faint/70">
        <button
          onClick={() => setPickerOpen(v => !v)}
          className="inline-flex items-center gap-1.5 hover:text-ink-muted transition-colors"
          title="Cambiar modo de transporte"
        >
          <ModeIcon size={11} />
          {durationMin != null && (
            <span className="tabular-nums">{fmtDur(durationMin)} {MODE_VERB[mode]}</span>
          )}
        </button>

        {mapsUrl && (
          <>
            <span className="text-ink-faint/30">·</span>
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-brand-400/70 hover:text-brand-400 transition-colors"
            >
              Rutas
            </a>
          </>
        )}

        {toPlaceId && tripId && !hasNote && !editing && (
          <button
            onClick={() => setEditing(true)}
            title="Añadir nota"
            className="ml-1 opacity-0 group-hover/seg:opacity-100 transition-opacity text-ink-faint/40 hover:text-ink-muted"
          >
            <MessageSquare size={10} />
          </button>
        )}
      </div>

      {pickerOpen && (
        <div className="absolute z-20 mt-0.5 ml-0 flex items-center gap-0.5 bg-surface rounded-full px-1 py-0.5 border border-ink/[0.08] shadow-card">
          {TRAVEL_MODE_CONFIG.map(({ id, icon: Icon, label, shortLabel }) => (
            <button
              key={id}
              onClick={() => { onModeChange(id); setPickerOpen(false) }}
              title={label}
              className={cn(
                'inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold transition-colors',
                mode === id
                  ? 'bg-brand-400/10 text-brand-400'
                  : 'text-ink-faint hover:text-ink hover:bg-surface-subtle',
              )}
            >
              <Icon size={11} />
              <span className="tracking-tight">{shortLabel}</span>
            </button>
          ))}
          {pickerOpen && (
            <button
              onClick={() => setPickerOpen(false)}
              className="px-1 text-ink-faint/40 hover:text-ink-muted"
              aria-label="Cerrar"
            >
              <ChevronDown size={10} className="rotate-180" />
            </button>
          )}
        </div>
      )}

      {(hasNote || editing) && (
        <div className="mt-1">
          {editing ? (
            <textarea
              value={noteValue}
              onChange={e => setNoteValue(e.target.value)}
              onBlur={saveNote}
              onKeyDown={e => {
                if (e.key === 'Escape') { setEditing(false); setNoteValue(note ?? '') }
                if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); saveNote() }
              }}
              autoFocus rows={2}
              placeholder="Metro L1, parada de taxi…"
              className="w-full text-xs text-ink bg-surface-subtle border border-brand-400/30 rounded-xl px-3 py-2 resize-none focus:outline-none focus:ring-2 focus:ring-brand-400/30 placeholder:text-ink-faint"
            />
          ) : (
            <button
              onClick={() => setEditing(true)}
              className={cn('text-left text-[11px] text-ink-muted hover:text-ink transition-colors italic w-full', saving && 'opacity-50')}
            >
              {noteValue}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
