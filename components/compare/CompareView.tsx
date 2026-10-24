'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Check, History, Monitor, MapPinOff } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { type TripWithStatus } from '@/lib/trips/queries'
import { type DayWithPlaces, type Place } from '@/lib/trips/places'
import { type TripExportData } from '@/lib/trips/export'
import { DAY_COLORS } from '@/lib/trips/routes'
import {
  matchDays, matchPlaces, dayMetrics, deltas, dayHasDifferences, proposalToPlace,
  placesMissingCoords, withGeocoded, buildDayPlan, fullSelection, MAX_GEOCODE_PER_CALL,
} from '@/lib/trips/compare'
import { loadProposal, saveProposal, clearProposal } from '@/lib/offline/compareProposal'
import { useMediaQuery } from '@/lib/hooks/useMediaQuery'
import { geocodeProposalPlaces } from '@/app/actions/compare'
import { DayBar, type DayBarItem } from './DayBar'
import { VersionColumn, type CardChip } from './VersionColumn'
import { CompareMap, type MapMode } from './CompareMap'
import { UploadCard } from './UploadCard'
import { HistoryPanel } from './HistoryPanel'
import { useDaySnapshots } from './useDaySnapshots'
import { realCompareActions, type CompareActions } from './actions'
import { fmtEnd, fmtKm, fmtMin, fmtStops, fmtWarnings } from './format'

interface Props {
  trip: TripWithStatus
  itinerary: DayWithPlaces[]
  /** Solo para la verificación: JSON ya cargado, sin tocar IndexedDB. */
  debugProposal?: { data: TripExportData; fileName: string } | null
  /** Solo para la verificación: acciones simuladas (sin sesión ni base de datos). */
  actions?: CompareActions
}

interface AcceptedInfo {
  at: number
  snapshotId: string | null
  historyAvailable: boolean
  note: string
}

const BTN = 'inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl text-[13px] font-semibold whitespace-nowrap transition-colors disabled:opacity-50'
const BTN_SEC = `${BTN} bg-surface text-ink ring-1 ring-ink/[0.12] hover:bg-surface-subtle`
const BTN_PRI = `${BTN} h-[38px] bg-brand-400 text-white shadow-[0_4px_12px_rgba(255,107,107,0.32)] hover:bg-brand-500`
const BTN_GHOST = `${BTN} text-ink-muted hover:text-ink`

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

function Checkbox({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={cn(
        'flex-none w-[18px] h-[18px] mt-0.5 rounded-md inline-flex items-center justify-center text-white transition-colors',
        checked ? 'bg-brand-400' : 'bg-surface ring-[1.5px] ring-inset ring-ink/[0.12] hover:ring-ink/30',
      )}
    >
      {checked && <Check size={11} strokeWidth={3} aria-hidden />}
    </button>
  )
}

function relativeAgo(at: number): string {
  const min = Math.floor((Date.now() - at) / 60000)
  return min < 1 ? 'ahora' : `hace ${min} min`
}

function wishlistNote(moved: Array<{ title: string }>): string {
  if (moved.length === 0) return ''
  if (moved.length === 1) return `${moved[0].title || 'Una parada'} pasó a tu Lista de deseos`
  return `${moved.length} paradas pasaron a tu Lista de deseos`
}

export function CompareView({ trip, itinerary, debugProposal = null, actions = realCompareActions }: Props) {
  const isWide = useMediaQuery('(min-width: 1024px)')

  const [items, setItems] = useState<DayWithPlaces[]>(itinerary)
  const [proposal, setProposal] = useState<{ data: TripExportData; fileName: string } | null>(debugProposal)
  const [proposalReady, setProposalReady] = useState(debugProposal != null)
  const [activeDayId, setActiveDayId] = useState<string | null>(itinerary[0]?.id ?? null)
  const [mapMode, setMapMode] = useState<MapMode>('both')
  const [accepted, setAccepted] = useState<Record<string, AcceptedInfo>>({})
  const [locating, setLocating] = useState(false)
  const [applying, setApplying] = useState(false)
  // Selección de paradas sueltas (modo parcial).
  const [partial, setPartial] = useState(false)
  const [take, setTake] = useState<Set<number>>(() => new Set())
  const [remove, setRemove] = useState<Set<string>>(() => new Set())
  // Historial del día.
  const [historyOpen, setHistoryOpen] = useState(false)
  const [restoringId, setRestoringId] = useState<string | null>(null)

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

  const resetSelection = useCallback(() => {
    setPartial(false)
    setTake(new Set())
    setRemove(new Set())
  }, [])

  const selectDay = useCallback((dayId: string) => {
    setActiveDayId(dayId)
    resetSelection()
  }, [resetSelection])

  const handleLoaded = useCallback((data: TripExportData, fileName: string) => {
    setProposal({ data, fileName })
    setAccepted({})
    resetSelection()
    void saveProposal(trip.id, fileName, data)
    toast.success(`JSON cargado · ${data.days.length} ${data.days.length === 1 ? 'día' : 'días'}`)
    const pp = matchDays(items, data.days)
    const first = pp.find(p => p.proposed && dayHasDifferences(p.current, p.proposed))?.dayId ?? pp[0]?.dayId ?? null
    if (first) setActiveDayId(first)
  }, [trip.id, items, resetSelection])

  const handleReplace = useCallback(() => {
    setProposal(null)
    setAccepted({})
    resetSelection()
    setHistoryOpen(false)
    void clearProposal(trip.id)
  }, [trip.id, resetSelection])

  const pair = pairs.find(p => p.dayId === activeDayId) ?? pairs[0] ?? null
  const pairIndex = pair ? pairs.indexOf(pair) : 0
  const color = DAY_COLORS[Math.max(0, pairIndex) % DAY_COLORS.length]
  const dayId = pair?.dayId ?? null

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
      accepted: !!accepted[p.dayId],
      muted: !p.proposed,
    })),
    [pairs, accepted],
  )
  const differing = dayItems.filter(d => d.differs).length
  const acceptedCount = dayItems.filter(d => d.accepted).length
  const activeDiffers = !!pair?.proposed && dayHasDifferences(pair.current, pair.proposed)
  const activeAccepted = dayId ? accepted[dayId] : undefined

  // ── Plan de aplicación (día entero o paradas sueltas) ──────────────────────
  const selectedCount = take.size + remove.size
  const plan = useMemo(() => {
    if (!pair?.proposed || !jsonPlaces) return null
    const selection = partial
      ? { take: Array.from(take), remove: Array.from(remove) }
      : fullSelection(pair.current, pair.proposed)
    return buildDayPlan(pair.current, pair.proposed, selection)
  }, [pair, jsonPlaces, partial, take, remove])

  // "Después: …" — las cifras de cómo quedaría el día, por el mismo motor.
  const preview = useMemo(() => {
    if (!partial || selectedCount === 0 || !plan || !pair || !jsonPlaces) return null
    const byId = new Map(pair.current.map(p => [p.id, p]))
    const result = plan.final.flatMap(f => {
      const p = f.currentId ? byId.get(f.currentId) : f.proposedIndex != null ? jsonPlaces[f.proposedIndex] : undefined
      return p ? [p] : []
    })
    return dayMetrics(result, { dayStartMin: startMin, dayEndMin: endMin })
  }, [partial, selectedCount, plan, pair, jsonPlaces, startMin, endMin])

  const toggleTake = useCallback((i: number) => {
    setTake(prev => { const n = new Set(prev); if (n.has(i)) n.delete(i); else n.add(i); return n })
  }, [])
  const toggleRemove = useCallback((id: string) => {
    setRemove(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n })
  }, [])

  // ── Historial ──────────────────────────────────────────────────────────────
  const { state: snapshots, reload: reloadSnapshots } = useDaySnapshots(trip.id, dayId, actions, !!proposal)

  const patchDay = useCallback((id: string, places: Place[]) => {
    setItems(prev => prev.map(d => (d.id === id ? { ...d, places } : d)))
  }, [])

  const handleApply = useCallback(async () => {
    if (!pair || !plan || applying) return
    setApplying(true)
    try {
      const res = await actions.apply(trip.id, pair.dayId, plan, 'antes de comparar')
      if (!res.ok) { toast.error(res.error); return }
      patchDay(pair.dayId, res.data.places)
      setAccepted(prev => ({
        ...prev,
        [pair.dayId]: {
          at: Date.now(),
          snapshotId: res.data.snapshotId,
          historyAvailable: res.data.historyAvailable,
          note: wishlistNote(res.data.movedToWishlist),
        },
      }))
      resetSelection()
      if (!res.data.historyAvailable) {
        toast.message('Día aplicado, pero sin historial: falta aplicar la migración 043 en Supabase.')
      }
      void reloadSnapshots()
    } finally {
      setApplying(false)
    }
  }, [pair, plan, applying, actions, trip.id, patchDay, resetSelection, reloadSnapshots])

  const handleRestore = useCallback(async (snapshotId: string) => {
    if (!dayId) return
    setRestoringId(snapshotId)
    try {
      const res = await actions.restore(trip.id, dayId, snapshotId)
      if (!res.ok) { toast.error(res.error); return }
      patchDay(dayId, res.data.places)
      setAccepted(prev => { const n = { ...prev }; delete n[dayId]; return n })
      resetSelection()
      toast.success('Día restaurado')
      if (!res.data.historyAvailable) toast.message('Falta aplicar la migración 043: esta restauración no se puede deshacer.')
      void reloadSnapshots()
    } finally {
      setRestoringId(null)
    }
  }, [dayId, actions, trip.id, patchDay, resetSelection, reloadSnapshots])

  // ── Paradas del JSON sin ubicación: se localizan a petición (cuota de mapas) ─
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

  // Aviso verde de "Aceptado…" con Deshacer (pantalla 4).
  const acceptedBar = activeAccepted && (
    <div className="mx-4 mb-2.5 flex items-center gap-2 px-2.5 py-2 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-medium leading-snug">
      <Check size={14} aria-hidden className="flex-none" />
      <span>Aceptado {relativeAgo(activeAccepted.at)}{activeAccepted.note ? ` · ${activeAccepted.note}` : ''}</span>
      {activeAccepted.snapshotId ? (
        <button type="button" onClick={() => handleRestore(activeAccepted.snapshotId!)} disabled={restoringId !== null} className="ml-auto font-semibold underline underline-offset-2 disabled:opacity-60">
          Deshacer
        </button>
      ) : (
        <span className="ml-auto text-2xs opacity-80">Sin historial: falta la migración 043</span>
      )}
    </div>
  )

  const locateBar = missing.length > 0 && (
    <div className="mx-4 mb-2.5 flex items-center gap-2 px-2.5 py-1.5 rounded-[10px] bg-amber-500/15 text-amber-700 dark:text-amber-300 text-2xs font-medium">
      <MapPinOff size={13} aria-hidden />
      <span>{missing.length} {missing.length === 1 ? 'parada sin ubicación' : 'paradas sin ubicación'}</span>
      <button type="button" onClick={handleLocate} disabled={locating} className="ml-auto font-semibold underline underline-offset-2 disabled:opacity-60">
        {locating ? 'Localizando…' : 'Localizar'}
      </button>
    </div>
  )

  const previewBar = preview && (
    <div className="mx-4 mb-2.5 px-2.5 py-1.5 rounded-[10px] bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-2xs font-medium leading-snug">
      Después: {fmtStops(preview.stops)} · {fmtMin(preview.trekMin)} · {fmtKm(preview.km)} · {fmtEnd(preview.endMin)} · {fmtWarnings(preview.warnings)}
    </div>
  )

  const jsonFooter = (() => {
    if (!jsonPlaces) return null
    if (activeAccepted && !activeDiffers) {
      return <span className={`${BTN} h-[38px] bg-emerald-500/10 text-emerald-700 dark:text-emerald-300`}><Check size={14} aria-hidden /> Día aceptado</span>
    }
    if (!activeDiffers) {
      return <p className="text-2xs leading-snug text-ink-muted">Este día es igual en las dos versiones. No hay nada que aceptar.</p>
    }
    if (partial) {
      return (
        <>
          <p className="text-2xs leading-snug text-ink-muted">
            Marca las paradas del JSON que quieres traer. Las marcadas conservan notas, costes, reparto, hora y estancia si ya existían.
          </p>
        </>
      )
    }
    return (
      <>
        <button type="button" onClick={handleApply} disabled={applying} className={BTN_PRI}>
          {applying ? 'Aplicando…' : 'Usar esta versión del día'}
        </button>
        <button type="button" onClick={() => setPartial(true)} disabled={applying} className={`${BTN_SEC} h-8 text-xs`}>
          Elegir paradas sueltas
        </button>
        <p className="text-2xs leading-snug text-ink-muted">
          Las paradas que no estén aquí pasan a tu Lista de deseos. Las que coinciden conservan notas, costes, reparto, hora y estancia.
        </p>
      </>
    )
  })()

  const historyCount = snapshots.status === 'ready' ? snapshots.snapshots.length : null
  const curFooter = (
    <button type="button" onClick={() => setHistoryOpen(o => !o)} className={BTN_SEC} aria-expanded={historyOpen}>
      <History size={14} strokeWidth={1.75} aria-hidden />
      Historial del día
      {historyCount != null && <b className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-[5px] rounded-full bg-surface-subtle text-2xs">{historyCount}</b>}
    </button>
  )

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
        onSelect={selectDay}
        summary={hasProposal
          ? <><b className="text-ink">{differing}</b> {differing === 1 ? 'día con diferencias' : 'días con diferencias'} · <b className="text-ink">{acceptedCount}</b> {acceptedCount === 1 ? 'aceptado' : 'aceptados'}</>
          : 'Sin comparar todavía'}
      />

      <div className="flex-1 min-h-0 grid grid-cols-[360px_360px_minmax(0,1fr)] bg-surface-muted relative">
        {!hasProposal || !pair ? (
          <div className="col-span-2 flex items-center justify-center p-5 bg-surface-muted overflow-y-auto">
            {proposalReady && <UploadCard onLoaded={handleLoaded} />}
          </div>
        ) : (
          <>
            <VersionColumn
              title="Tu versión"
              subtitle={activeAccepted && !activeDiffers ? 'Viaje actual · ya con el JSON' : 'Viaje actual'}
              places={pair.current}
              metrics={curMetrics}
              chips={curChips}
              color={color}
              banner={previewBar}
              extra={partial ? (i) => {
                const p = pair.current[i]
                if (curChips[i]?.text !== 'Solo aquí') return null
                const on = remove.has(p.id)
                return (
                  <div className="mt-[7px] flex items-center gap-[7px] px-2 py-1.5 rounded-[10px] bg-brand-50 dark:bg-brand-400/10 text-xs font-semibold">
                    <Checkbox checked={on} onChange={() => toggleRemove(p.id)} label={`Quitar ${p.title} (a deseos)`} />
                    Quitar (a deseos)
                  </div>
                )
              } : undefined}
              footer={curFooter}
            />
            {jsonPlaces && jsonMetrics ? (
              <VersionColumn
                title="Versión del JSON"
                subtitle={proposal.fileName}
                places={jsonPlaces}
                metrics={jsonMetrics}
                deltaSet={activeAccepted && !activeDiffers ? null : deltaSet}
                chips={jsonChips}
                color={color}
                banner={<>{acceptedBar}{locateBar}</>}
                leading={partial ? (i) => (
                  <Checkbox checked={take.has(i)} onChange={() => toggleTake(i)} label={`Traer ${jsonPlaces[i].title}`} />
                ) : undefined}
                highlighted={partial ? (i) => take.has(i) : undefined}
                footer={jsonFooter}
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
          overlay={historyOpen && hasProposal && pair ? (
            <HistoryPanel
              dayNumber={pair.dayNumber}
              state={snapshots}
              nowSummary={`${activeAccepted ? 'versión del JSON' : 'versión actual'} (${pair.current.length} ${pair.current.length === 1 ? 'parada' : 'paradas'})`}
              restoringId={restoringId}
              onRestore={handleRestore}
              onClose={() => setHistoryOpen(false)}
              className="absolute top-0 bottom-0 left-0 w-80 z-20"
            />
          ) : undefined}
        />

        {partial && pair && (
          <div className="absolute left-0 w-[720px] bottom-24 flex justify-center pointer-events-none z-10">
            <div className="pointer-events-auto flex items-center gap-3 pl-[18px] pr-3 py-2.5 rounded-2xl bg-surface shadow-card-hover">
              <span className="text-[13px] font-semibold">
                {take.size} {take.size === 1 ? 'parada' : 'paradas'} del JSON · {remove.size} a deseos
              </span>
              <button type="button" onClick={handleApply} disabled={applying || selectedCount === 0} className={BTN_PRI}>
                {applying ? 'Aplicando…' : `Aplicar al día ${pair.dayNumber}`}
              </button>
              <button type="button" onClick={resetSelection} disabled={applying} className={BTN_GHOST}>Cancelar</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
