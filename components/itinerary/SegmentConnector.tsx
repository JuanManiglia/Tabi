'use client'
import { useState } from 'react'
import { Map, MessageSquare } from 'lucide-react'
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

export function SegmentConnector({ mode, durationMin, onModeChange, mapsUrl, note, toPlaceId, tripId, accent = '#a09890' }: Props) {
  const [editing,   setEditing]  = useState(false)
  const [noteValue, setNoteValue] = useState(note ?? '')
  const [saving,    setSaving]   = useState(false)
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

  return (
    /* Left pad = dot width (32px) + gap (12px) = 44px to align with card */
    <div className="pl-11 py-1 select-none">
      <div className="flex items-center gap-2">
        {/* Mode selector pills */}
        <div className="flex items-center gap-0.5 bg-surface-subtle rounded-full px-1 py-0.5">
          {TRAVEL_MODE_CONFIG.map(({ id, icon: Icon, label, shortLabel }) => (
            <button
              key={id}
              onClick={() => onModeChange(id)}
              title={label}
              className={cn(
                'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium transition-all',
                mode === id
                  ? 'bg-white text-ink shadow-sm'
                  : 'text-ink-faint hover:text-ink-muted',
              )}
            >
              <Icon size={11} />
              {mode === id && <span>{shortLabel}</span>}
            </button>
          ))}
        </div>

        {durationMin != null && (
          <span className="text-[11px] tabular-nums text-ink-faint font-medium">
            {durationMin >= 60
              ? `${Math.floor(durationMin / 60)}h ${durationMin % 60 > 0 ? `${durationMin % 60}min` : ''}`
              : `${durationMin} min`}
          </span>
        )}

        {mapsUrl && (
          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-0.5 text-[11px] text-brand-400 hover:text-brand-500 transition-colors"
          >
            <Map size={11} />
            <span className="hidden sm:inline">Maps</span>
          </a>
        )}

        {toPlaceId && tripId && !hasNote && !editing && (
          <button
            onClick={() => setEditing(true)}
            title="Añadir nota de trayecto"
            className="p-0.5 text-ink-faint/50 hover:text-ink-muted transition-colors"
          >
            <MessageSquare size={11} />
          </button>
        )}
      </div>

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
              placeholder="Metro L1, instrucciones, parada de taxi…"
              className="w-full text-xs text-ink bg-surface-subtle border border-brand-400/30 rounded-xl px-3 py-2 resize-none focus:outline-none focus:ring-2 focus:ring-brand-400/30 placeholder:text-ink-faint"
            />
          ) : (
            <button
              onClick={() => setEditing(true)}
              className={cn('text-left text-xs text-ink-muted hover:text-ink transition-colors italic w-full', saving && 'opacity-50')}
            >
              {noteValue}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
