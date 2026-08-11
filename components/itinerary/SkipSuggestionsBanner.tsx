'use client'
import { useState, useEffect, useRef } from 'react'
import { AlertTriangle, ChevronRight, ChevronUp, Heart, CalendarClock, X } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { type Place } from '@/lib/trips/places'
import { type SkipSuggestion } from '@/lib/trips/daySuggestor'
import { fmtHM } from '@/lib/trips/schedule'
import { deletePlace, reorderPlaces } from '@/app/actions/places'
import { addToWishlist } from '@/app/actions/wishlist'
import { explainSkipSuggestions } from '@/app/actions/ai'

const DISMISS_KEY = (dayId: string, placeId: string) => `tabi:skipdismiss:${dayId}:${placeId}`

type Row = { placeId: string; reason: string }

/** Aplana las sugerencias del motor (daySuggestor) a una fila por parada —
 *  un rescate con varias skipIds genera una fila por cada una. */
function flattenRows(suggestions: SkipSuggestion[], placesById: Map<string, Place>): Row[] {
  const rows: Row[] = []
  for (const s of suggestions) {
    if (s.kind === 'closed') {
      rows.push({ placeId: s.placeId, reason: `cierra a las ${fmtHM(s.closeMin)} · llegarías a las ${fmtHM(s.arrivalMin)}` })
    } else if (s.kind === 'overflow') {
      rows.push({ placeId: s.placeId, reason: `no cabe en el horario del día (llegarías a las ${fmtHM(s.arrivalMin)})` })
    } else {
      const targetTitle = placesById.get(s.targetId)?.title ?? 'tu parada imprescindible'
      for (const id of s.skipIds) {
        rows.push({ placeId: id, reason: `para que ⭐ ${targetTitle} llegue a tiempo (antes de las ${fmtHM(s.closeMin)})` })
      }
    }
  }
  return rows
}

interface Props {
  dayId: string
  tripId: string
  places: Place[]
  suggestions: SkipSuggestion[]
  /** Resto de días del viaje, con sus paradas EN VIVO (para "Otro día" y calcular el orden). */
  otherDays: Array<{ id: string; day_number: number; date: string | null; places: Place[] }>
  onPlaceDeleted: (dayId: string, placeId: string) => void
  onPlaceAdded: (dayId: string, place: Place) => void
  /** Ronda I — false para un colaborador 'viewer': sin "mover a lista de
   *  deseos" ni "mover a otro día" (mutan el plan). "Ignorar" queda activo —
   *  es un dismiss local (localStorage), no muta datos compartidos. */
  canEdit?: boolean
}

/** Banner por día del sugeridor de saltos: avisa cuando el cronograma no da
 *  para todo (paradas cerradas, desbordadas, o que amenazan a una ⭐) y ofrece
 *  qué hacer con cada una. Mismo lenguaje visual que `DaySuggestions`. */
export function SkipSuggestionsBanner({ dayId, tripId, places, suggestions, otherDays, onPlaceDeleted, onPlaceAdded, canEdit = true }: Props) {
  const [expanded, setExpanded] = useState(false)
  const [ignored, setIgnored] = useState<Set<string>>(new Set())
  const [busyId, setBusyId] = useState<string | null>(null)
  // Ronda R (R5) — porqués redactados con Haiku, EN BATCH (una llamada para
  // todas las filas del día), solo al ABRIR el banner (no cuesta cuota en
  // los días que nadie llega a mirar). placeId → frase; vacío = sin cuota o
  // el modelo falló — la fila cae a `reason` de siempre, sin mostrar error.
  const [explanations, setExplanations] = useState<Record<string, string>>({})

  useEffect(() => {
    if (typeof window === 'undefined') return
    const s = new Set<string>()
    for (const p of places) if (window.localStorage.getItem(DISMISS_KEY(dayId, p.id)) === '1') s.add(p.id)
    setIgnored(s)
  }, [dayId, places])

  const placesById = new Map(places.map(p => [p.id, p]))
  const rows = flattenRows(suggestions, placesById).filter(r => !ignored.has(r.placeId) && placesById.has(r.placeId))

  useEffect(() => {
    if (!expanded || rows.length === 0) return
    let cancelled = false
    explainSkipSuggestions(
      dayId,
      rows.map(r => ({ placeId: r.placeId, title: placesById.get(r.placeId)!.title, reason: r.reason })),
    ).then(res => { if (!cancelled) setExplanations(res) })
    return () => { cancelled = true }
  // Deliberado: solo re-pide si CAMBIA el conjunto de filas visibles (no en
  // cada render) — comparar por longitud+ids concatenados es barato y evita
  // useMemo/deep-equal para un array pequeño.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expanded, dayId, rows.map(r => r.placeId).join(',')])

  if (rows.length === 0) return null

  const rescue = suggestions.find((s): s is Extract<SkipSuggestion, { kind: 'rescue-starred' }> => s.kind === 'rescue-starred')
  const headline = rescue
    ? `No llegas a ⭐ ${placesById.get(rescue.targetId)?.title ?? 'tu parada'} · sobran ${rows.length} ${rows.length === 1 ? 'parada' : 'paradas'}`
    : `${rows.length} ${rows.length === 1 ? 'parada no va a caber hoy' : 'paradas no van a caber hoy'}`

  const accent = '#E8734A' // ámbar-coral, coherente con los avisos de cierre existentes

  const ignore = (placeId: string) => {
    try { window.localStorage.setItem(DISMISS_KEY(dayId, placeId), '1') } catch { /* ignore */ }
    setIgnored(prev => new Set(prev).add(placeId))
  }

  const toWishlist = async (placeId: string) => {
    const p = placesById.get(placeId)
    if (!p || busyId) return
    setBusyId(placeId)
    try {
      await addToWishlist({
        tripId, title: p.title, category: p.category, notes: p.notes,
        address: p.address, lat: p.lat, lng: p.lng,
        googlePlaceId: p.google_place_id, photoUrl: p.photo_url,
      })
      await deletePlace(p.id, tripId)
      onPlaceDeleted(dayId, p.id)
      toast.success(`"${p.title}" movido a lista de deseos`)
    } catch {
      toast.error('No se pudo mover a lista de deseos')
    } finally {
      setBusyId(null)
    }
  }

  const moveToDay = async (placeId: string, targetDayId: string) => {
    const place = placesById.get(placeId)
    if (!place || busyId) return
    const target = otherDays.find(d => d.id === targetDayId)
    if (!target) return
    setBusyId(placeId)
    const maxSort = target.places.length ? Math.max(0, ...target.places.map(pp => pp.sort_order)) : 0
    try {
      await reorderPlaces({ tripId, moves: [{ placeId, dayId: targetDayId, sortOrder: maxSort + 1 }] })
      onPlaceDeleted(dayId, placeId)
      onPlaceAdded(targetDayId, { ...place, trip_day_id: targetDayId, sort_order: maxSort + 1 })
      toast.success(`"${place.title}" movido de día`)
    } catch {
      toast.error('No se pudo mover de día')
    } finally {
      setBusyId(null)
    }
  }

  if (!expanded) {
    return (
      <button
        onClick={() => setExpanded(true)}
        className="flex items-center gap-2.5 w-full rounded-xl border px-3 py-2 mb-3 text-left transition-colors"
        style={{
          background: `color-mix(in srgb, ${accent} 10%, transparent)`,
          borderColor: `color-mix(in srgb, ${accent} 22%, transparent)`,
        }}
      >
        <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 text-white" style={{ background: accent }}>
          <AlertTriangle size={14} />
        </div>
        <p className="flex-1 min-w-0 text-[12px] text-ink leading-snug truncate">{headline}</p>
        <span className="flex items-center gap-0.5 flex-shrink-0 text-[11.5px] font-semibold" style={{ color: accent }}>
          Ver sugerencia<ChevronRight size={12} />
        </span>
      </button>
    )
  }

  return (
    <div
      className="rounded-xl border px-3 py-2.5 mb-3 space-y-2"
      style={{
        background: `color-mix(in srgb, ${accent} 10%, transparent)`,
        borderColor: `color-mix(in srgb, ${accent} 22%, transparent)`,
      }}
    >
      <div className="flex items-center gap-2">
        <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 text-white" style={{ background: accent }}>
          <AlertTriangle size={14} />
        </div>
        <p className="flex-1 min-w-0 text-[12px] font-semibold text-ink leading-snug">{headline}</p>
        <button onClick={() => setExpanded(false)} aria-label="Contraer" className="flex-shrink-0 p-1 rounded-lg text-ink-faint hover:text-ink transition-colors">
          <ChevronUp size={14} />
        </button>
      </div>
      <div className="space-y-1.5">
        {rows.map(row => {
          const p = placesById.get(row.placeId)!
          return (
            <div key={row.placeId} className="flex items-center gap-2 bg-surface/70 rounded-lg px-2.5 py-2">
              <div className="flex-1 min-w-0">
                <p className="text-[12.5px] font-semibold text-ink truncate">{p.title}</p>
                <p className="text-[11px] text-ink-faint leading-snug">{row.reason}</p>
                {/* Ronda R (R5) — porqué redactado con Haiku, línea EXTRA
                    bajo la razón determinista (que se queda tal cual si no
                    hay cuota o el modelo falla — nunca reemplazada). */}
                {explanations[row.placeId] && (
                  <p className="text-[11px] text-ink-muted italic leading-snug mt-0.5">{explanations[row.placeId]}</p>
                )}
              </div>
              <div className="flex items-center gap-1 flex-shrink-0">
                {canEdit && (
                  <button
                    onClick={() => toWishlist(row.placeId)}
                    disabled={busyId === row.placeId}
                    title="Mover a lista de deseos"
                    className="p-1.5 rounded-lg text-ink-faint hover:text-brand-400 hover:bg-brand-50 transition-colors disabled:opacity-50"
                  >
                    <Heart size={13} />
                  </button>
                )}
                {canEdit && (
                  <MoveToDayButton
                    disabled={busyId === row.placeId}
                    otherDays={otherDays}
                    onSelect={targetDayId => moveToDay(row.placeId, targetDayId)}
                  />
                )}
                <button
                  onClick={() => ignore(row.placeId)}
                  title="Ignorar"
                  className="p-1.5 rounded-lg text-ink-faint hover:text-ink hover:bg-ink/[0.05] transition-colors"
                >
                  <X size={13} />
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function MoveToDayButton({ otherDays, onSelect, disabled }: {
  otherDays: Array<{ id: string; day_number: number; date: string | null }>
  onSelect: (dayId: string) => void
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onOutside = (e: MouseEvent) => { if (!wrapRef.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', onOutside)
    return () => document.removeEventListener('mousedown', onOutside)
  }, [open])

  const label = (d: { day_number: number; date: string | null }) =>
    d.date
      ? `Día ${d.day_number} · ${new Date(d.date + 'T00:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}`
      : `Día ${d.day_number}`

  return (
    <div ref={wrapRef} className="relative">
      <button
        onClick={() => setOpen(v => !v)}
        disabled={disabled || otherDays.length === 0}
        title="Mover a otro día"
        className="p-1.5 rounded-lg text-ink-faint hover:text-ink hover:bg-ink/[0.05] transition-colors disabled:opacity-40"
      >
        <CalendarClock size={13} />
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1 z-20 w-44 max-h-56 overflow-y-auto bg-surface rounded-xl border border-ink/[0.08] shadow-card py-1">
          {otherDays.map(d => (
            <button
              key={d.id}
              onClick={() => { onSelect(d.id); setOpen(false) }}
              className="w-full text-left px-3 py-1.5 text-[12px] text-ink-muted hover:text-ink hover:bg-ink/[0.04] transition-colors"
            >
              {label(d)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
