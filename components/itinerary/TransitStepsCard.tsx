'use client'
import { useEffect, useState } from 'react'
import { Footprints, WifiOff, ExternalLink } from 'lucide-react'
import { cn } from '@/lib/utils'
import { type DirectionStep, type Fare } from '@/app/actions/routes'
import { type TravelMode } from '@/lib/trips/routes'
import { segmentFreshness, fmtFare, fmtTimeAgo } from '@/lib/trips/segments'
import { getRate } from '@/lib/currency/rates'

interface Props {
  steps: DirectionStep[]
  fare: Fare | null
  tripCurrency: string
  /** epoch ms de cuándo se guardó esta ruta en el dispositivo; null = se
   *  acaba de calcular ahora mismo (no hay chip de frescura que mostrar). */
  savedAt: number | null
  mode: TravelMode
  /** Ronda R / F5 — señal online/offline única de TripDetailView. */
  online: boolean
  /** Deep link "Abrir en Google Maps" ya construido por el llamador
   *  (lib/maps/gmapsDirections.ts) — ausente = sin botón de acción. */
  gmapsUrl?: string
  /** Variante reducida para vivir dentro de un conector (sheet móvil, lista). */
  compact?: boolean
}

const fmtDur = (m: number) =>
  m >= 60 ? `${Math.floor(m / 60)}h${m % 60 > 0 ? ` ${m % 60}min` : ''}` : `${m} min`

const fmtDist = (meters: number) => (meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(1)} km`)

export function TransitStepsCard({ steps, fare, tripCurrency, savedAt, mode, online, gmapsUrl, compact }: Props) {
  const [rate, setRate] = useState<number | null>(null)
  useEffect(() => {
    setRate(null)
    if (!fare || fare.currency === tripCurrency) return
    let alive = true
    getRate(fare.currency, tripCurrency).then(r => { if (alive) setRate(r) })
    return () => { alive = false }
  }, [fare, tripCurrency])

  if (steps.length === 0) return null

  const totalDurationMin = steps.reduce((sum, s) => sum + s.durationMin, 0)
  const numStops = steps.filter(s => s.kind === 'transit').reduce((sum, s) => sum + s.numStops, 0)
  const firstTransit = steps.find(s => s.kind === 'transit')
  const fareText = fmtFare(fare, tripCurrency, rate)

  const now = Date.now()
  const freshness = (savedAt != null && mode !== 'WALKING' && mode !== 'BICYCLING' && mode !== 'DRIVING')
    ? segmentFreshness(savedAt, mode, now)
    : null

  return (
    <div className={cn('rounded-xl bg-surface-subtle/60 border border-ink/[0.06] overflow-hidden', compact ? 'p-2.5' : 'p-3.5')}>
      {/* Cabecera: línea + tipo de vehículo, a la derecha duración · paradas · tarifa */}
      {firstTransit && (
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className={cn('inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold text-white', !firstTransit.lineColor && 'bg-brand-400')}
              style={firstTransit.lineColor ? { background: `#${firstTransit.lineColor.replace('#', '')}` } : undefined}
            >
              {firstTransit.line || firstTransit.lineName || '·'}
            </span>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium text-ink-muted bg-ink/[0.06]">
              {firstTransit.vehicleType}
            </span>
          </div>
          <p className={cn('tabular-nums font-semibold text-ink text-right', compact ? 'text-[12.5px]' : 'text-[14px]')}>
            {fmtDur(totalDurationMin)} · {numStops} {numStops === 1 ? 'parada' : 'paradas'}
            {fareText && <> · {fareText}</>}
          </p>
        </div>
      )}

      {/* Frescura / sin conexión */}
      {(freshness || !online) && (
        <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
          {freshness && (
            <span className={cn(
              'text-[10.5px] font-medium px-1.5 py-0.5 rounded-full',
              freshness === 'stale' ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400' : 'bg-ink/[0.06] text-ink-faint',
            )}>
              Guardado {fmtTimeAgo(savedAt!, now)} · {freshness === 'stale' ? 'comprueba horarios' : 'orientativo'}
            </span>
          )}
          {!online && (
            <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-ink-faint">
              <WifiOff size={10} />
              Sin conexión · guardado en el móvil
            </span>
          )}
        </div>
      )}

      {/* Filas: sentido / sube / baja por tramo transit, pasos a pie con Footprints */}
      <div className={cn('divide-y divide-ink/[0.05]', compact ? 'mt-2' : 'mt-3')}>
        {steps.map((step, i) => (
          <div key={i} className="py-2 first:pt-0 last:pb-0">
            {step.kind === 'transit' ? (
              <div className="flex flex-col gap-1">
                <div>
                  <p className="text-[10.5px] font-semibold uppercase tracking-wide text-ink-faint">Sentido</p>
                  <p className="text-[15px] font-bold text-ink leading-snug">{step.headsign || '—'}</p>
                </div>
                <p className="text-[12px] text-ink-muted leading-snug">
                  Sube en <span className="text-ink font-medium">{step.departureStop}</span>
                  {step.departureTime && (
                    <span className="text-ink-faint">
                      {' · '}Salida {step.departureTime}
                      {savedAt != null && (now - savedAt) >= 30 * 60 * 1000 && ' (al guardar)'}
                    </span>
                  )}
                </p>
                <p className="text-[12px] text-ink-muted leading-snug">
                  Baja en <span className="text-ink font-medium">{step.arrivalStop}</span>
                </p>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-ink-muted">
                <Footprints size={12} className="flex-shrink-0" />
                <p className="text-[12px] tabular-nums">
                  Camina {step.durationMin} min{step.distanceM > 0 && ` · ${fmtDist(step.distanceM)}`}
                </p>
              </div>
            )}
          </div>
        ))}
      </div>

      {firstTransit && (
        <p className="mt-2.5 text-[11px] text-ink-faint/80 leading-snug">
          Horarios orientativos · confirma andén y destino en el panel de la estación.
        </p>
      )}

      {/* F6: "Apuntar ¥X en gastos" irá aquí — depende de F6 (no aprobada todavía) */}
      {gmapsUrl && (
        <a
          href={gmapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11.5px] font-semibold text-ink-muted hover:text-ink bg-ink/[0.04] hover:bg-ink/[0.08] transition-colors"
        >
          <ExternalLink size={12} />
          Abrir en Google Maps
        </a>
      )}
    </div>
  )
}
