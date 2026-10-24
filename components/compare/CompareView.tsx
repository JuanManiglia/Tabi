'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Monitor, MapPinOff } from 'lucide-react'
import { toast } from 'sonner'
import { type TripWithStatus } from '@/lib/trips/queries'
import { type DayWithPlaces, type Place } from '@/lib/trips/places'
import { type TripExportData } from '@/lib/trips/export'
import { DAY_COLORS } from '@/lib/trips/routes'
import {
  matchDays, matchPlaces, dayMetrics, deltas, dayHasDifferences, proposalToPlace,
  placesMissingCoords, withGeocoded, MAX_GEOCODE_PER_CALL,
} from '@/lib/trips/compare'
import { loadProposal, saveProposal, clearProposal } from '@/lib/offline/compareProposal'
import { useMediaQuery } from '@/lib/hooks/useMediaQuery'
import { geocodeProposalPlaces } from '@/app/actions/compare'
import { DayBar, type DayBarItem } from './DayBar'
import { VersionColumn, type CardChip } from './VersionColumn'
import { CompareMap, type MapMode } from './CompareMap'
import { UploadCard } from './UploadCard'

interface Props {
  trip: TripWithStatus
  itinerary: DayWithPlaces[]
  /** Solo para la verificación: JSON ya cargado, sin tocar IndexedDB. */
  debugProposal?: { data: TripExportData; fileName: string } | null
}

const BTN_SEC = 'inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl bg-surface text-ink text-[13px] font-semibold ring-1 ring-ink/[0.12] hover:bg-surface-subtle transition-colors disabled:opacity-50'

/** Pantalla 5 del mockup. */
function MobileNotice({ tripId }: { tripId: string }) {
  return (
    <div className="min-h-[100dvh] flex flex-col bg-surface-muted text-ink">
      <header className="h-[52px] flex items-center gap-2 px-3.5 bg-surface border-b border-ink/[0.06]">
        <Link href={`/trips/${tripId}`} aria-label="Volver al itinerario" className="text-ink-muted"><ArrowLeft size={18} /></Link>
        <b className="font-display text-[17px]">Comparar versiones</b>
      </header>
      <div className="flex-1 flex items-center justify-center p-5">
        <div className="max-w-[560px] w-full bg-surface rounded-2xl shadow-card px-7 py-[26px] text-center flex flex-col items-center">
          <span className="inline-flex w-14 h-14 rounded-2xl bg-brand-50 dark:bg-brand-400/15 text-brand-600 dark:text-brand-300 items-center justify-center">
            <Monitor size={26} strokeWidth={1.75} aria-hidden />
          </span>
          <h2 className="mt-3.5 font-display text-2xl font-bold leading-tight">Solo en la web de escritorio</h2>
          <p className="mt-2 text-[13px] leading-relaxed text-ink-muted">
            Esta pantalla necesita espacio para ver dos versiones y el mapa a la vez. Ábrela desde un ordenador.
          </p>
          <Link href={`/trips/${tripId}`} className={`${BTN_SEC} mt-[18px]`}>Volver al itinerario</Link>
        </div>
      </div>
    </div>
  )
}

export function CompareView({ trip, itinerary, debugProposal = null }: Props) {
  const isWide = useMediaQuery('(min-width: 1024px)')

  const [items] = useState<DayWithPlaces[]>(itinerary)
  const [proposal, setProposal] = useState<{ data: TripExportData; fileName: string } | null>(debugProposal)
  const [proposalReady, setProposalReady] = useState(debugProposal != null)
  const [activeDayId, setActiveDayId] = useState<string | null>(itinerary[0]?.id ?? null)
  const [mapMode, setMapMode] = useState<MapMode>('both')
  const [accepted] = useState<Set<string>>(() => new Set())
  const [locating, setLocating] = useState(false)

  // El JSON se recuerda en el navegador, por viaje.
  useEffect(() => {
    if (debugProposal) return
    let alive = true
    void loadProposal(trip.id).then(stored => {
      if (!alive) return
      if (stored) setProposal({ data: stored.data, fileName: stored.fileName })
      setProposalReady(true)
    })
    return () => { alive = false }
  }, [trip.id, debugProposal])

  const pairs = useMemo(() => matchDays(items, proposal?.data.days ?? []), [items, proposal])

  const firstDiffering = useMemo(
    () => pairs.find(p => p.proposed && dayHasDifferences(p.current, p.proposed))?.dayId ?? null,
    [pairs],
  )

  const handleLoaded = useCallback((data: TripExportData, fileName: string) => {
    setProposal({ data, fileName })
    void saveProposal(trip.id, fileName, data)
    toast.success(`JSON cargado · ${data.days.length} ${data.days.length === 1 ? 'día' : 'días'}`)
    const pp = matchDays(items, data.days)
    const first = pp.find(p => p.proposed && dayHasDifferences(p.current, p.proposed))?.dayId ?? pp[0]?.dayId ?? null
    if (first) setActiveDayId(first)
  }, [trip.id, items])

  const handleReplace = useCallback(() => {
    setProposal(null)
    void clearProposal(trip.id)
  }, [trip.id])

  const pair = pairs.find(p => p.dayId === activeDayId) ?? pairs[0] ?? null
  const pairIndex = pair ? pairs.indexOf(pair) : 0
  const color = DAY_COLORS[Math.max(0, pairIndex) % DAY_COLORS.length]

  // Mismo horario del día para las dos versiones: peras con peras.
  const startMin = pair?.dayStartMin ?? trip.day_start_min
  const endMin = pair?.dayEndMin ?? trip.day_end_min

  const jsonPlaces = useMemo<Place[] | null>(
    () => (pair?.proposed ? pair.proposed.map((p, i) => proposalToPlace(p, i, pair.dayId, trip.id)) : null),
    [pair, trip.id],
  )
  const curMetrics = useMemo(
    () => dayMetrics(pair?.current ?? [], { dayStartMin: startMin, dayEndMin: endMin }),
    [pair, startMin, endMin],
  )
  const jsonMetrics = useMemo(
    () => (jsonPlaces ? dayMetrics(jsonPlaces, { dayStartMin: startMin, dayEndMin: endMin }) : null),
    [jsonPlaces, startMin, endMin],
  )
  const deltaSet = useMemo(() => (jsonMetrics ? deltas(curMetrics, jsonMetrics) : null), [curMetrics, jsonMetrics])

  const match = useMemo(
    () => (pair && jsonPlaces ? matchPlaces(pair.current, jsonPlaces) : null),
    [pair, jsonPlaces],
  )
  const curChips = useMemo<Array<CardChip | null>>(
    () => (pair?.current ?? []).map((_, i) => {
      const m = match?.current[i]
      if (!m) return null
      if (m.status === 'only-current') return { tone: 'warn', text: 'Solo aquí' }
      if (m.status === 'moved') return { tone: 'gray', text: `Pasa a la ${m.toIndex! + 1}ª` }
      return null
    }),
    [pair, match],
  )
  const jsonChips = useMemo<Array<CardChip | null>>(
    () => (jsonPlaces ?? []).map((_, i) => {
      const m = match?.proposed[i]
      if (!m) return null
      if (m.status === 'only-proposed') return { tone: 'warn', text: 'Solo en el JSON' }
      if (m.status === 'moved') return { tone: 'gray', text: `Era la ${m.fromIndex! + 1}ª` }
      return null
    }),
    [jsonPlaces, match],
  )

  const dayItems = useMemo<DayBarItem[]>(
    () => pairs.map(p => ({
      id: p.dayId,
      dayNumber: p.dayNumber,
      date: p.date,
      differs: !!p.proposed && dayHasDifferences(p.current, p.proposed),
      accepted: accepted.has(p.dayId),
      muted: !p.proposed,
    })),
    [pairs, accepted],
  )
  const differing = dayItems.filter(d => d.differs).length
  const acceptedCount = dayItems.filter(d => d.accepted).length

  // Paradas del JSON sin ubicación: se localizan a petición (gastan cuota de mapas).
  const missing = useMemo(() => (proposal ? placesMissingCoords(proposal.data) : []), [proposal])

  const handleLocate = useCallback(async () => {
    if (!proposal || locating) return
    const activeIdx = pair?.proposedDay ? proposal.data.days.indexOf(pair.proposedDay) : -1
    const todo = [...missing].sort((a, b) => Number(b.d === activeIdx) - Number(a.d === activeIdx))
    const destination = trip.destinations[0]?.city ?? ''
    setLocating(true)
    try {
      const res = await geocodeProposalPlaces(trip.id, todo.slice(0, MAX_GEOCODE_PER_CALL).map(m => ({
        d: m.d, p: m.p, query: [m.title, destination].filter(Boolean).join(', '),
      })))
      if (!res.ok) { toast.error(res.error); return }
      const next = withGeocoded(proposal.data, res.data.found)
      setProposal({ data: next, fileName: proposal.fileName })
      void saveProposal(trip.id, proposal.fileName, next)
      const left = todo.length - res.data.found.length
      toast.success(`${res.data.found.length} ${res.data.found.length === 1 ? 'parada localizada' : 'paradas localizadas'}${left > 0 ? ` · ${left} sin localizar` : ''}`)
    } finally {
      setLocating(false)
    }
  }, [proposal, locating, missing, pair, trip.id, trip.destinations])

  if (isWide === null) return <div className="min-h-[100dvh] bg-surface-muted" />
  if (!isWide) return <MobileNotice tripId={trip.id} />

  const hasProposal = !!proposal
  const dayLabel = pair ? `día ${pair.dayNumber}` : 'día'

  return (
    <div className="h-[100dvh] flex flex-col bg-surface-muted text-ink overflow-hidden">
      <header className="h-14 flex-none relative flex items-center justify-between px-[18px] bg-surface border-b border-ink/[0.06]">
        <Link href={`/trips/${trip.id}`} className="inline-flex items-center gap-1 text-[13px] font-medium text-ink-muted hover:text-ink transition-colors">
          <ArrowLeft size={16} strokeWidth={1.75} aria-hidden /> Itinerario
        </Link>
        <h1 className="absolute left-1/2 -translate-x-1/2 font-display text-lg font-bold whitespace-nowrap max-w-[50%] truncate">
          Comparar versiones · {trip.title}
        </h1>
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center h-[22px] px-[9px] rounded-full bg-surface-subtle text-ink-muted text-2xs font-semibold">Solo escritorio</span>
          {hasProposal && <button type="button" onClick={handleReplace} className={BTN_SEC}>Subir otro JSON</button>}
        </div>
      </header>

      <DayBar
        days={dayItems}
        activeId={pair?.dayId ?? null}
        onSelect={setActiveDayId}
        summary={hasProposal
          ? <><b className="text-ink">{differing}</b> {differing === 1 ? 'día con diferencias' : 'días con diferencias'} · <b className="text-ink">{acceptedCount}</b> {acceptedCount === 1 ? 'aceptado' : 'aceptados'}</>
          : 'Sin comparar todavía'}
      />

      <div className="flex-1 min-h-0 grid grid-cols-[minmax(300px,360px)_minmax(300px,360px)_minmax(0,1fr)] bg-surface-muted relative">
        {!hasProposal || !pair ? (
          <div className="col-span-2 flex items-center justify-center p-5 bg-surface-muted overflow-y-auto">
            {proposalReady && <UploadCard onLoaded={handleLoaded} />}
          </div>
        ) : (
          <>
            <VersionColumn
              title="Tu versión"
              subtitle="Viaje actual"
              places={pair.current}
              metrics={curMetrics}
              chips={curChips}
              color={color}
            />
            {jsonPlaces && jsonMetrics ? (
              <VersionColumn
                title="Versión del JSON"
                subtitle={proposal.fileName}
                places={jsonPlaces}
                metrics={jsonMetrics}
                deltaSet={deltaSet}
                chips={jsonChips}
                color={color}
                banner={missing.length > 0 && (
                  <div className="mx-4 mb-2.5 flex items-center gap-2 px-2.5 py-1.5 rounded-[10px] bg-amber-500/15 text-amber-700 dark:text-amber-300 text-2xs font-medium">
                    <MapPinOff size={13} aria-hidden />
                    <span>{missing.length} {missing.length === 1 ? 'parada sin ubicación' : 'paradas sin ubicación'}</span>
                    <button type="button" onClick={handleLocate} disabled={locating} className="ml-auto font-semibold underline underline-offset-2 disabled:opacity-60">
                      {locating ? 'Localizando…' : 'Localizar'}
                    </button>
                  </div>
                )}
              />
            ) : (
              <VersionColumn
                title="Versión del JSON"
                subtitle={proposal.fileName}
                places={[]}
                metrics={curMetrics}
                chips={[]}
                color={color}
                empty={<p className="px-4 py-6 text-center text-xs text-ink-muted">El JSON no trae el {dayLabel}.</p>}
              />
            )}
          </>
        )}
        <CompareMap
          mine={pair?.current ?? []}
          json={jsonPlaces}
          color={color}
          mode={mapMode}
          onModeChange={setMapMode}
          dayKey={pair?.dayId ?? 'none'}
          badge={hasProposal ? `Encuadrado al ${dayLabel}` : `Ruta actual · ${pair ? `Día ${pair.dayNumber}` : ''}`}
          minimal={!hasProposal}
        />
      </div>
    </div>
  )
}
