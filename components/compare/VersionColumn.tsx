'use client'
import { memo, type ReactNode } from 'react'
import { Clock } from 'lucide-react'
import { cn } from '@/lib/utils'
import { type Place } from '@/lib/trips/places'
import { TRAVEL_MODE_CONFIG } from '@/lib/trips/routes'
import { type DayMetrics, type MetricDelta, type DayDeltas } from '@/lib/trips/compare'
import { effectiveDwellMin, fmtHM, parseHM } from '@/lib/trips/schedule'
import { CATEGORY_CONFIG } from '@/components/itinerary/categoryConfig'
import { fmtMin, fmtStay, fmtKm, fmtSigned, fmtEnd, fmtWarnings, fmtStops, MODE_LABEL } from './format'

export type CardChip = { tone: 'warn' | 'gray' | 'ok'; text: string }

interface Props {
  title: string
  subtitle: string
  places: Place[]
  metrics: DayMetrics
  /** Diferencias respecto a la otra versión (solo la columna del JSON). */
  deltaSet?: DayDeltas | null
  /** Chip por parada ("Solo aquí", "Pasa a la 3ª"…), mismo orden que `places`. */
  chips: Array<CardChip | null>
  color: string
  /** Aviso bajo el encabezado (localizar paradas, "Aceptado…", previsualización). */
  banner?: ReactNode
  /** Contenido a la izquierda de cada tarjeta (casilla de selección). */
  leading?: (index: number) => ReactNode
  /** Fila extra bajo el texto de cada tarjeta ("Quitar (a deseos)"). */
  extra?: (index: number) => ReactNode
  /** Tarjeta resaltada (seleccionada). */
  highlighted?: (index: number) => boolean
  footer?: ReactNode
  /** Sustituye a la lista cuando no hay día que mostrar. */
  empty?: ReactNode
}

const CHIP_TONE: Record<CardChip['tone'], string> = {
  warn: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  gray: 'bg-surface-subtle text-ink-muted',
  ok: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
}

function Fig({ children, delta, kind }: { children: ReactNode; delta?: MetricDelta; kind?: 'min' | 'km' | 'count' }) {
  // Sin cambio no se pinta: solo lo que de verdad difiere.
  const showDelta = delta && delta.delta != null && delta.delta !== 0 && kind
  return (
    <span className="inline-flex items-center gap-1.5 min-h-[22px] px-[9px] py-[3px] rounded-full bg-surface-subtle text-2xs font-semibold text-ink">
      {children}
      {showDelta && (
        <em className={cn(
          'not-italic font-bold',
          delta.better === true && 'text-emerald-700 dark:text-emerald-300',
          delta.better === false && 'text-red-700 dark:text-red-300',
          delta.better === null && 'text-ink-muted',
        )}>
          {fmtSigned(delta.delta!, kind)}
        </em>
      )}
    </span>
  )
}

function Small({ children }: { children: ReactNode }) {
  return <small className="font-normal text-ink-muted">{children}</small>
}

/** Cifras del día; con `deltaSet` añade la diferencia (columna del JSON). */
function Figures({ metrics, deltaSet }: { metrics: DayMetrics; deltaSet?: DayDeltas | null }) {
  const split = metrics.walkMin > 0 && metrics.transitMin > 0
    ? `(a pie ${fmtMin(metrics.walkMin)} · transporte ${Math.round(metrics.transitMin)} min)`
    : null
  return (
    <div className="px-4 pb-2.5 flex flex-wrap gap-[5px]">
      <Fig delta={deltaSet?.stops} kind="count">{fmtStops(metrics.stops)}</Fig>
      <Fig delta={deltaSet?.trekMin} kind="min">
        {fmtMin(metrics.trekMin)} trayectos {split && <Small>{split}</Small>}
      </Fig>
      <Fig delta={deltaSet?.km} kind="km">{fmtKm(metrics.km)}</Fig>
      <Fig delta={deltaSet?.endMin} kind="min">{fmtEnd(metrics.endMin)}</Fig>
      <Fig delta={deltaSet?.warnings} kind="count">{fmtWarnings(metrics.warnings)}</Fig>
    </div>
  )
}

function shortArea(address: string | null): string | null {
  if (!address) return null
  const part = address.split(',')[0]?.trim()
  return part && part.length <= 28 ? part : null
}

function StopCard({ place, index, metrics, color, chip, leading, extra, highlighted }: {
  place: Place
  index: number
  metrics: DayMetrics
  color: string
  chip: CardChip | null
  leading?: ReactNode
  extra?: ReactNode
  highlighted?: boolean
}) {
  const cfg = CATEGORY_CONFIG[place.category] ?? CATEGORY_CONFIG.custom
  const fixed = parseHM(place.start_time)
  const arrival = fixed ?? metrics.arrivals[place.id]
  const time = arrival != null ? `${fixed != null ? '' : '~'}${fmtHM(arrival)}` : null
  const area = shortArea(place.address)
  const stay = effectiveDwellMin(place)
  return (
    <div className={cn(
      'flex gap-[9px] items-start px-[11px] py-[9px] rounded-2xl bg-surface shadow-card',
      highlighted && 'shadow-none ring-[1.5px] ring-brand-400',
    )}>
      {leading}
      <span
        className="flex-none w-[22px] h-[22px] rounded-full text-white text-2xs font-bold text-center leading-[22px] mt-px"
        style={{ background: color }}
      >{index + 1}</span>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-1.5">
          <b className="text-sm font-semibold leading-snug truncate">{place.title}</b>
          {chip && (
            <span className={cn('inline-flex items-center h-[22px] px-[9px] rounded-full text-2xs font-semibold whitespace-nowrap shrink-0', CHIP_TONE[chip.tone])}>
              {chip.text}
            </span>
          )}
        </div>
        <div className="mt-0.5 text-xs text-ink-muted leading-snug">
          {[cfg.label, area, time].filter(Boolean).join(' · ')}
          {' · '}
          <span className="whitespace-nowrap inline-flex items-center gap-1 align-middle">
            <Clock size={11} aria-hidden /> ~{fmtStay(stay)}
          </span>
        </div>
        {extra}
      </div>
    </div>
  )
}

function Connector({ min, mode }: { min: number; mode: DayMetrics['segments'][number]['mode'] }) {
  const Icon = TRAVEL_MODE_CONFIG.find(c => c.id === mode)?.icon
  return (
    <div className="flex items-center gap-[5px] ml-5 py-1 pl-3.5 border-l-[1.5px] border-dashed border-ink/[0.12] text-2xs text-ink-faint">
      {Icon && <Icon size={11} aria-hidden />}
      <span>{MODE_LABEL[mode]} {Math.round(min)} min</span>
    </div>
  )
}

function VersionColumnImpl({ title, subtitle, places, metrics, deltaSet, chips, color, banner, leading, extra, highlighted, footer, empty }: Props) {
  return (
    <section className="flex flex-col min-h-0 min-w-0 bg-surface border-r border-ink/[0.06]" aria-label={title}>
      <div className="px-4 pt-3 pb-2 flex items-baseline gap-2">
        <h3 className="text-base font-bold leading-tight">{title}</h3>
        <span className="text-2xs text-ink-faint truncate">{subtitle}</span>
      </div>
      {empty ?? (
        <>
          {banner}
          <Figures metrics={metrics} deltaSet={deltaSet} />
          <div className="flex-1 min-h-0 overflow-y-auto px-3.5 pt-1 pb-2.5">
            {places.length === 0 && (
              <p className="px-1 py-6 text-center text-xs text-ink-muted">Este día no tiene paradas.</p>
            )}
            {places.map((p, i) => (
              <div key={p.id}>
                <StopCard
                  place={p}
                  index={i}
                  metrics={metrics}
                  color={color}
                  chip={chips[i] ?? null}
                  leading={leading?.(i)}
                  extra={extra?.(i)}
                  highlighted={highlighted?.(i)}
                />
                {i < places.length - 1 && metrics.segments[i] && (
                  <Connector min={metrics.segments[i].min} mode={metrics.segments[i].mode} />
                )}
              </div>
            ))}
          </div>
        </>
      )}
      {footer && <div className="flex-none px-4 pt-3 pb-3.5 border-t border-ink/[0.06] flex flex-col gap-2 items-stretch">{footer}</div>}
    </section>
  )
}

export const VersionColumn = memo(VersionColumnImpl)
