'use client'
import { useMemo, useState } from 'react'
import { WifiOff, ChevronDown, Check, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { type DayWithPlaces, type Place } from '@/lib/trips/places'
import { type PlaceMap } from '@/components/itinerary/ItineraryBoard'
import { TRAVEL_MODE_CONFIG, type TravelMode } from '@/lib/trips/routes'
import { listTripSegments, segmentFreshness, fmtFare, type TripSegment } from '@/lib/trips/segments'
import { type SegmentRoute, saveSegmentRoute } from '@/lib/offline/segmentRoutes'
import { type RouteResult, type PlaceLocation } from '@/app/actions/routes'
import { cachedComputeRoute } from '@/lib/maps/routeClientCache'
import { useCurrency } from '@/lib/context/CurrencyContext'

interface Props {
  tripId: string
  itinerary: DayWithPlaces[]
  items: PlaceMap
  segmentModes: Record<string, TravelMode>
  segmentDurations: Record<string, number | null>
  segmentRoutes: Record<string, SegmentRoute>
  online: boolean
  /** Actualiza segmentDurations/segmentRoutes en TripDetailView tras guardar un tramo. */
  onSegmentSaved: (key: string, result: RouteResult) => void
}

const CONCURRENCY = 3

function toLocation(p: Place): PlaceLocation | null {
  if (p.lat == null || p.lng == null) return null
  return { lat: p.lat, lng: p.lng, googlePlaceId: p.google_place_id }
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export function TripSegmentsOfflineCard({ tripId, itinerary, items, segmentModes, segmentDurations, segmentRoutes, online, onSegmentSaved }: Props) {
  const tripCurrency = useCurrency()
  const now = Date.now()

  const segments = useMemo(
    () => listTripSegments(itinerary, items, segmentModes),
    [itinerary, items, segmentModes],
  )

  const placesById = useMemo(() => {
    const map = new Map<string, Place>()
    for (const day of itinerary) for (const p of items[day.id] ?? day.places) map.set(p.id, p)
    return map
  }, [itinerary, items])

  const isStale = (seg: TripSegment): boolean => {
    const rec = segmentRoutes[seg.key]
    return !!rec && rec.savedAt != null && segmentFreshness(rec.savedAt, seg.mode, now) === 'stale'
  }
  const isSaved = (seg: TripSegment) => !!segmentRoutes[seg.key]

  const missing = useMemo(
    () => segments.filter(s => s.hasCoords && (!isSaved(s) || isStale(s))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [segments, segmentRoutes],
  )
  const savedCount = segments.filter(isSaved).length
  const total = segments.length
  const pct = total > 0 ? Math.round((savedCount / total) * 100) : 0

  const byDay = useMemo(() => {
    const order: string[] = []
    const map = new Map<string, { dayId: string; dayNumber: number; date: string | null; segs: TripSegment[] }>()
    for (const seg of segments) {
      if (!map.has(seg.dayId)) { map.set(seg.dayId, { dayId: seg.dayId, dayNumber: seg.dayNumber, date: seg.date, segs: [] }); order.push(seg.dayId) }
      map.get(seg.dayId)!.segs.push(seg)
    }
    return order.map(id => map.get(id)!)
  }, [segments])

  const [openDays, setOpenDays] = useState<Set<string>>(
    () => new Set(byDay.length <= 3 ? byDay.map(d => d.dayId) : []),
  )
  const toggleDay = (dayId: string) => setOpenDays(prev => {
    const next = new Set(prev)
    if (next.has(dayId)) next.delete(dayId); else next.add(dayId)
    return next
  })

  const [saving, setSaving] = useState(false)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)

  const handleSaveMissing = async () => {
    if (missing.length === 0 || saving) return
    setSaving(true)
    setProgress({ done: 0, total: missing.length })
    let done = 0
    for (let i = 0; i < missing.length; i += CONCURRENCY) {
      const batch = missing.slice(i, i + CONCURRENCY)
      await Promise.all(batch.map(async seg => {
        try {
          const from = placesById.get(seg.fromId)
          const to   = placesById.get(seg.toId)
          const origin = from ? toLocation(from) : null
          const dest   = to ? toLocation(to) : null
          if (!origin || !dest) return
          const result = await cachedComputeRoute(origin, dest, seg.mode)
          if (result) {
            await saveSegmentRoute(tripId, seg.fromId, seg.toId, seg.mode, result)
            onSegmentSaved(seg.key, result)
          }
        } finally {
          done++
          setProgress({ done, total: missing.length })
        }
      }))
    }
    setSaving(false)
    setProgress(null)
    toast.success('Trayectos guardados · ya funcionan sin conexión')
  }

  if (total === 0) return null

  return (
    <div className="bg-surface rounded-2xl border border-ink/[0.06] shadow-card p-4">
      {/* Cabecera */}
      <div className="flex items-center gap-2">
        <WifiOff size={15} className="text-ink-faint flex-shrink-0" />
        <p className="text-sm font-semibold text-ink">Trayectos del viaje · sin conexión</p>
      </div>
      <p className="tabular-nums mt-1 text-[13px] text-ink-muted">{savedCount} de {total} tramos guardados</p>
      <div className="mt-2 h-1.5 bg-surface-subtle rounded-full overflow-hidden">
        <div className="h-full rounded-full bg-brand-400 transition-all duration-500" style={{ width: `${pct}%` }} />
      </div>

      {missing.length > 0 && (
        <>
          <button
            onClick={handleSaveMissing}
            disabled={!online || saving}
            className="w-full mt-3 flex items-center justify-center gap-2 py-2.5 rounded-xl text-[13px] font-semibold text-white bg-brand-400 hover:bg-brand-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {saving
              ? <><Loader2 size={14} className="animate-spin" />{progress ? `${progress.done} de ${progress.total}…` : 'Guardando…'}</>
              : `Guardar los ${missing.length} que faltan`}
          </button>
          <p className="mt-1 text-[11px] text-ink-faint text-center">
            {missing.length} {missing.length === 1 ? 'ruta' : 'rutas'} · cuentan para tu cuota de mapas
          </p>
          {!online && <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400 text-center">Necesitas red para guardar tramos nuevos</p>}
        </>
      )}

      {/* Lista por día */}
      <div className="mt-3 space-y-2">
        {byDay.map(d => {
          const open = openDays.has(d.dayId)
          const dt = d.date ? new Date(d.date + 'T00:00:00') : null
          const weekday = dt ? cap(dt.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '')) : null
          const dayLabel = weekday && dt ? `${weekday} ${dt.getDate()}` : null
          return (
            <div key={d.dayId} className="border border-ink/[0.06] rounded-xl overflow-hidden">
              <button
                onClick={() => toggleDay(d.dayId)}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left"
              >
                <span className="text-[11.5px] font-semibold text-ink-faint uppercase tracking-wide">
                  Día {d.dayNumber}{dayLabel && ` · ${dayLabel}`}
                </span>
                <ChevronDown size={14} className={cn('text-ink-faint transition-transform', open && 'rotate-180')} />
              </button>
              {open && (
                <div className="divide-y divide-ink/[0.05]">
                  {d.segs.map(seg => {
                    const Icon = TRAVEL_MODE_CONFIG.find(c => c.id === seg.mode)?.icon ?? TRAVEL_MODE_CONFIG[0].icon
                    const modeLabel = (TRAVEL_MODE_CONFIG.find(c => c.id === seg.mode)?.shortLabel ?? 'A pie').toLowerCase()
                    const rec = segmentRoutes[seg.key]
                    const saved = isSaved(seg)
                    const stale = isStale(seg)
                    const durationMin = segmentDurations[seg.key]
                    const fareText = rec?.fare ? fmtFare(rec.fare, tripCurrency, null) : null
                    return (
                      <div key={seg.key} className="flex items-center gap-2.5 px-3 py-2.5">
                        <Icon size={14} className="text-ink-faint flex-shrink-0" />
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-semibold text-ink truncate">{seg.fromTitle} → {seg.toTitle}</p>
                          {saved ? (
                            <p className={cn('tabular-nums text-[11.5px]', stale ? 'text-amber-600 dark:text-amber-400' : 'text-ink-faint')}>
                              {modeLabel} {durationMin != null ? `${durationMin} min` : ''}{fareText && ` · ${fareText}`}
                              {stale && rec?.savedAt != null && ` · hace ${Math.round((now - rec.savedAt) / (24 * 60 * 60 * 1000))} d`}
                            </p>
                          ) : (
                            <p className="text-[11.5px] text-ink-faint/70">{seg.hasCoords ? 'sin guardar' : 'sin coordenadas'}</p>
                          )}
                        </div>
                        {saved && !stale && <Check size={15} className="text-emerald-500 flex-shrink-0" />}
                        {!saved && seg.hasCoords && (
                          <span className="flex-shrink-0 text-[10.5px] font-medium text-ink-faint px-1.5 py-0.5 rounded-full bg-ink/[0.06]">sin guardar</span>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </div>

      <p className="mt-3 text-[11px] text-ink-faint/80 leading-snug">
        Horarios orientativos: confirma andén y destino en el panel de la estación.
      </p>
    </div>
  )
}
