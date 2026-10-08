'use client'
import { useState } from 'react'
import { ChevronDown, MessageSquare } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { type TravelMode, TRAVEL_MODE_CONFIG } from '@/lib/trips/routes'
import { updateSegmentNote } from '@/app/actions/places'
import { type DirectionStep, type Fare } from '@/app/actions/routes'
import { TransitStepsCard } from './TransitStepsCard'
import { fmtFare } from '@/lib/trips/segments'
import { useCurrency } from '@/lib/context/CurrencyContext'

interface Props {
  mode: TravelMode
  durationMin: number | null
  /** true si durationMin viene de la estimación por distancia+modo, no de una
   *  ruta real calculada — se muestra con "~" y en estilo más apagado. */
  isEstimate?: boolean
  transitSteps?: DirectionStep[]
  /** F5 — tarifa guardada para este tramo (null = Google no la devolvió). */
  fare?: Fare | null
  /** F5 — epoch ms de cuándo se guardó este tramo; null = recién calculado. */
  savedAt?: number | null
  /** F5 — señal online/offline única de TripDetailView. */
  online?: boolean
  /** F5 — deep link "Abrir en Google Maps" ya construido por DayColumn. */
  gmapsUrl?: string
  onModeChange: (mode: TravelMode) => void
  note?: string | null
  toPlaceId?: string
  tripId?: string
  accent?: string
  onRouteFocus?: () => void
  onInsertHere?: () => void
  /** Ronda I — false para un colaborador 'viewer': sin picker de modo, sin
   *  "+ agregar aquí" ni "+ nota" (la nota existente se ve, pero no se edita). */
  canEdit?: boolean
}

// Exportado — Modo Hoy en vivo (TodaySection, Ronda M) reutiliza las mismas
// frases en vez de duplicar el literal.
export const MODE_VERB: Record<TravelMode, string> = {
  WALKING:      'a pie',
  DRIVING:      'en coche',
  TRANSIT:      'en bus',
  TRANSIT_RAIL: 'en tren / metro',
  SHINKANSEN:   'en shinkansen',
  BICYCLING:    'en bici',
}

export function SegmentConnector({ mode, durationMin, isEstimate, transitSteps, fare, savedAt, online, gmapsUrl, onModeChange, note, toPlaceId, tripId, onRouteFocus, onInsertHere, canEdit = true }: Props) {
  const [editing,    setEditing]    = useState(false)
  const [noteValue,  setNoteValue]  = useState(note ?? '')
  const [saving,     setSaving]     = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [stepsOpen,  setStepsOpen]  = useState(false)
  const tripCurrency = useCurrency()
  const hasNote    = noteValue.trim().length > 0
  const hasTransit = (mode === 'TRANSIT' || mode === 'TRANSIT_RAIL' || mode === 'SHINKANSEN') && transitSteps && transitSteps.length > 0
  const firstTransitStep = transitSteps?.find(s => s.kind === 'transit')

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
      {/* Compact row */}
      <div className="flex items-center gap-2 py-0.5 text-[11px] text-ink-faint/70">
        {canEdit ? (
          <button
            onClick={() => setPickerOpen(v => !v)}
            className="inline-flex items-center gap-1.5 hover:text-ink-muted transition-colors"
            title="Cambiar modo de transporte"
          >
            <ModeIcon size={11} />
            {durationMin != null && (
              <span className={cn('tabular-nums', isEstimate && 'italic opacity-70')}>
                {isEstimate && '~'}{fmtDur(durationMin)} {MODE_VERB[mode]}
              </span>
            )}
          </button>
        ) : (
          <span className="inline-flex items-center gap-1.5">
            <ModeIcon size={11} />
            {durationMin != null && (
              <span className={cn('tabular-nums', isEstimate && 'italic opacity-70')}>
                {isEstimate && '~'}{fmtDur(durationMin)} {MODE_VERB[mode]}
              </span>
            )}
          </span>
        )}

        {/* F5 — resumen de línea/sentido/tarifa tras la duración, truncado
            para no reventar la fila en días con muchas paradas. */}
        {hasTransit && firstTransitStep && (
          <span className="truncate max-w-[170px] inline-block text-ink-faint/80">
            {firstTransitStep.line || firstTransitStep.lineName}
            {firstTransitStep.headsign && ` · hacia ${firstTransitStep.headsign}`}
            {fare && ` · ${fmtFare(fare, tripCurrency, null)}`}
          </span>
        )}

        {onRouteFocus && (
          <>
            <span className="text-ink-faint/30">·</span>
            <button
              onClick={onRouteFocus}
              className="text-brand-400/70 hover:text-brand-400 transition-colors"
            >
              Ver ruta
            </button>
          </>
        )}

        {onInsertHere && (
          <>
            <span className="text-ink-faint/30">·</span>
            <button
              onClick={onInsertHere}
              className="inline-flex items-center gap-0.5 text-ink-muted hover:text-brand-400 transition-colors font-medium"
              title="Agregar un lugar entre estos dos"
            >
              + agregar aquí
            </button>
          </>
        )}

        {hasTransit && (
          <>
            <span className="text-ink-faint/30">·</span>
            <button
              onClick={() => setStepsOpen(v => !v)}
              className="inline-flex items-center gap-0.5 text-ink-muted hover:text-ink transition-colors font-medium"
            >
              {stepsOpen ? 'Ocultar' : 'Detalles'}
              <ChevronDown size={10} className={cn('transition-transform', stepsOpen && 'rotate-180')} />
            </button>
          </>
        )}

        {canEdit && toPlaceId && tripId && !hasNote && !editing && (
          <>
            <span className="text-ink-faint/30">·</span>
            <button
              onClick={() => setEditing(true)}
              title="Añadir una nota entre estas paradas"
              className="inline-flex items-center gap-0.5 text-ink-muted hover:text-brand-400 transition-colors font-medium"
            >
              <MessageSquare size={10} />
              + nota
            </button>
          </>
        )}
      </div>

      {/* Transit details panel — F5: componente compartido con DirectionsPanel. */}
      {hasTransit && stepsOpen && (
        <div className="mt-1.5 mb-1">
          <TransitStepsCard
            steps={transitSteps!}
            fare={fare ?? null}
            tripCurrency={tripCurrency}
            savedAt={savedAt ?? null}
            mode={mode}
            online={online ?? true}
            gmapsUrl={gmapsUrl}
            compact
          />
        </div>
      )}

      {/* Mode picker — max-w + scroll horizontal: con 6 modos (Ronda K1,
          shinkansen) la fila ya no cabe entera en 390px; antes de esto los
          últimos botones quedaban fuera de la pantalla e intocables. */}
      {pickerOpen && (
        <div className="absolute z-20 mt-0.5 ml-0 max-w-[220px] overflow-x-auto scrollbar-hide flex items-center gap-0.5 bg-surface rounded-full px-1 py-0.5 border border-ink/[0.08] shadow-card">
          {TRAVEL_MODE_CONFIG.map(({ id, icon: Icon, label, shortLabel }) => (
            <button
              key={id}
              onClick={() => { onModeChange(id); setPickerOpen(false) }}
              title={label}
              className={cn(
                'flex-shrink-0 whitespace-nowrap inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold transition-colors',
                mode === id
                  ? 'bg-brand-400/10 text-brand-400'
                  : 'text-ink-faint hover:text-ink hover:bg-surface-subtle',
              )}
            >
              <Icon size={11} />
              <span className="tracking-tight">{shortLabel}</span>
            </button>
          ))}
          <button
            onClick={() => setPickerOpen(false)}
            className="flex-shrink-0 px-1 text-ink-faint/40 hover:text-ink-muted"
            aria-label="Cerrar"
          >
            <ChevronDown size={10} className="rotate-180" />
          </button>
        </div>
      )}

      {/* Note editor */}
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
          ) : canEdit ? (
            <button
              onClick={() => setEditing(true)}
              className={cn('text-left text-[11px] text-ink-muted hover:text-ink transition-colors italic w-full', saving && 'opacity-50')}
            >
              {noteValue}
            </button>
          ) : (
            <p className="text-left text-[11px] text-ink-muted italic w-full">{noteValue}</p>
          )}
        </div>
      )}
    </div>
  )
}
