'use client'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useMapsLibrary } from '@vis.gl/react-google-maps'
import { AnimatePresence, motion } from 'framer-motion'
import { X, MapPin, Locate, Loader2, ExternalLink, ChevronDown, ChevronUp } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { type Place } from '@/lib/trips/places'
import { type TravelMode, TRAVEL_MODE_CONFIG } from '@/lib/trips/routes'
import { type RouteResult, type PlaceLocation, type DirectionStep } from '@/app/actions/routes'
import { withRouteCache } from '@/lib/maps/routeClientCache'

// Compute the route CLIENT-SIDE with the already-loaded Google Maps JS
// DirectionsService — no Vercel round-trip / cold start, so it's fast.
async function computeRouteClient(
  svc: google.maps.DirectionsService,
  origin: PlaceLocation,
  destination: PlaceLocation,
  mode: TravelMode,
): Promise<RouteResult | null> {
  const toLoc = (l: PlaceLocation) =>
    l.googlePlaceId ? { placeId: l.googlePlaceId } : { lat: l.lat, lng: l.lng }
  const req: google.maps.DirectionsRequest = {
    origin: toLoc(origin),
    destination: toLoc(destination),
    travelMode: (mode === 'TRANSIT_RAIL' ? 'TRANSIT' : mode) as google.maps.TravelMode,
  }
  if (mode === 'TRANSIT' || mode === 'TRANSIT_RAIL') {
    req.transitOptions = {
      departureTime: new Date(),
      // TRANSIT = bus; TRANSIT_RAIL = metro/tren.
      modes: (mode === 'TRANSIT_RAIL'
        ? ['SUBWAY', 'TRAIN', 'TRAM', 'RAIL']
        : ['BUS']) as google.maps.TransitMode[],
    }
  }

  let res: google.maps.DirectionsResult
  try { res = await svc.route(req) }
  catch { return null }
  const route = res.routes?.[0]
  const leg = route?.legs?.[0]
  if (!route || !leg) return null

  const path = (route.overview_path ?? []).map(p => ({ lat: p.lat(), lng: p.lng() }))
  const steps: DirectionStep[] = (leg.steps ?? []).map(s => {
    const distanceM = s.distance?.value ?? 0
    const durationMin = Math.max(1, Math.round((s.duration?.value ?? 0) / 60))
    const td = s.transit
    if (s.travel_mode === 'TRANSIT' && td) {
      return {
        kind: 'transit',
        line:          td.line?.short_name || td.line?.name || '',
        vehicleType:   td.line?.vehicle?.name || td.line?.vehicle?.type?.toString() || 'Transporte',
        agency:        td.line?.agencies?.[0]?.name,
        departureStop: td.departure_stop?.name ?? '',
        arrivalStop:   td.arrival_stop?.name ?? '',
        departureTime: td.departure_time?.text,
        arrivalTime:   td.arrival_time?.text,
        numStops:      td.num_stops ?? 0,
        headsign:      td.headsign,
        distanceM,
        durationMin,
      }
    }
    return {
      kind: 'walk',
      distanceM,
      durationMin,
      instruction: (s.instructions ?? '').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim(),
    }
  })

  return { path, durationMin: Math.round((leg.duration?.value ?? 0) / 60), steps }
}

interface Props {
  destination: Place | null
  previousPlace: Place | null
  userLocation: { lat: number; lng: number } | null
  defaultMode?: TravelMode
  onClose: () => void
  onRouteComputed: (result: RouteResult | null, origin: PlaceLocation | null, mode: TravelMode) => void
}

type OriginType = 'gps' | 'previous'

const EASE = [0.23, 1, 0.32, 1] as const

const fmtDur = (m: number) =>
  m >= 60 ? `${Math.floor(m / 60)}h${m % 60 > 0 ? ` ${m % 60}min` : ''}` : `${m} min`

const MAPS_TRAVELMODE: Record<TravelMode, string> = {
  WALKING:      'walking',
  DRIVING:      'driving',
  TRANSIT:      'transit',
  TRANSIT_RAIL: 'transit',
  BICYCLING:    'bicycling',
}

function buildGoogleMapsUrl(dest: Place, mode: TravelMode, origin: Place | null): string {
  const params = new URLSearchParams({
    api: '1',
    destination: dest.google_place_id ? `place_id:${dest.google_place_id}` : `${dest.lat},${dest.lng}`,
    travelmode: MAPS_TRAVELMODE[mode],
  })
  if (dest.google_place_id) params.set('destination_place_id', dest.google_place_id)
  if (origin?.lat != null && origin?.lng != null) {
    params.set('origin', origin.google_place_id ? `place_id:${origin.google_place_id}` : `${origin.lat},${origin.lng}`)
    if (origin.google_place_id) params.set('origin_place_id', origin.google_place_id)
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`
}

export function DirectionsPanel({ destination, previousPlace, userLocation, defaultMode = 'WALKING', onClose, onRouteComputed }: Props) {
  const [originType, setOriginType] = useState<OriginType>(userLocation ? 'gps' : 'previous')
  const [mode, setMode]             = useState<TravelMode>(defaultMode)
  const [loading, setLoading]       = useState(false)
  const [result,  setResult]        = useState<RouteResult | null>(null)
  const [error,   setError]         = useState<string | null>(null)
  const [mounted, setMounted]       = useState(false)
  const [collapsed, setCollapsed]   = useState(false)
  const routesLib = useMapsLibrary('routes')
  useEffect(() => { setMounted(true) }, [])
  // Collapse again every time the destination changes (fresh route = show summary)
  useEffect(() => { setCollapsed(false) }, [destination?.id])

  // Bucket coordinates to ~110m precision so GPS watchPosition's per-second
  // jitter does not re-fire the compute effect forever ("refresca cada
  // milisegundo" was that churn). Three decimals keeps us well within route
  // accuracy for any travel mode.
  const bucket = (n: number | null | undefined) => (n != null ? Math.round(n * 1000) / 1000 : null)
  const destLat = bucket(destination?.lat)
  const destLng = bucket(destination?.lng)
  const destPlaceId = destination?.google_place_id ?? null
  const userLat = bucket(userLocation?.lat)
  const userLng = bucket(userLocation?.lng)
  const prevLat = bucket(previousPlace?.lat)
  const prevLng = bucket(previousPlace?.lng)
  const prevPlaceId = previousPlace?.google_place_id ?? null

  const hasValidOrigin =
    (originType === 'gps' && userLat != null && userLng != null) ||
    (originType === 'previous' && prevLat != null && prevLng != null)

  // Force "previous" when GPS unavailable
  useEffect(() => {
    if (originType === 'gps' && userLat == null) setOriginType('previous')
  }, [originType, userLat])

  // Compute when inputs change. Deps are PRIMITIVES so reference churn from
  // realtime sync does not re-fire this effect; the bucket() rounding above
  // turns continuous GPS jitter into discrete updates.
  useEffect(() => {
    const origin: PlaceLocation | null =
      originType === 'gps' && userLat != null && userLng != null
        ? { lat: userLat, lng: userLng }
        : originType === 'previous' && prevLat != null && prevLng != null
          ? { lat: prevLat, lng: prevLng, googlePlaceId: prevPlaceId }
          : null
    if (destLat == null || destLng == null || !origin) {
      setResult(null); setError(null)
      onRouteComputed(null, null, mode)
      return
    }
    let cancelled = false
    setLoading(true); setError(null); setResult(null)
    if (!routesLib) return // wait for Maps JS; effect re-runs when it loads
    ;(async () => {
      try {
        const dest: PlaceLocation = { lat: destLat, lng: destLng, googlePlaceId: destPlaceId }
        const svc = new routesLib.DirectionsService()
        const r = await withRouteCache(origin, dest, mode, () => computeRouteClient(svc, origin, dest, mode))
        if (cancelled) return
        setResult(r)
        if (!r) {
          setError(
            mode === 'TRANSIT' || mode === 'TRANSIT_RAIL'
              ? 'No hay transporte público entre estos puntos según Google Directions. Intenta abrirlo en Google Maps que usa más fuentes de datos.'
            : mode === 'BICYCLING'
              ? 'No se encontró ruta en bici. Intenta a pie.'
            : 'No se encontró ruta'
          )
        }
        onRouteComputed(r, origin, mode)
      } catch {
        if (cancelled) return
        setError('Error al calcular ruta')
        toast.error('No se pudo calcular la ruta')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [destLat, destLng, destPlaceId, originType, userLat, userLng, prevLat, prevLng, prevPlaceId, mode, onRouteComputed, routesLib])

  const content = (
    <AnimatePresence>
      {destination && (
        <div
          data-tabi-version="directions-panel-v3"
          className="fixed left-1/2 -translate-x-1/2 z-[70] w-full max-w-[420px] px-3 pointer-events-none"
          style={{ top: 'calc(env(safe-area-inset-top, 0px) + 76px)' }}
        >
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0,   scale: 1    }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ duration: 0.24, ease: EASE }}
            className="bg-surface/96 backdrop-blur-xl rounded-2xl border border-ink/[0.08] shadow-modal overflow-hidden flex flex-col max-h-[60vh] pointer-events-auto"
          >

            {/* Header */}
            <div className="flex items-start justify-between gap-2 p-3 pb-2 border-b border-ink/[0.06]">
              <div className="flex-1 min-w-0">
                <p className="text-[11px] font-medium text-ink-faint">Cómo llegar a</p>
                <p className="text-[14px] font-semibold text-ink leading-tight truncate">{destination.title}</p>
              </div>
              <button
                onClick={() => setCollapsed(c => !c)}
                aria-label={collapsed ? 'Expandir' : 'Contraer'}
                title={collapsed ? 'Ver detalles' : 'Contraer para ver el mapa'}
                className="flex-shrink-0 p-1 rounded-md text-ink-faint hover:text-ink hover:bg-ink/[0.06] transition-colors"
              >
                {collapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
              </button>
              <button
                onClick={onClose}
                aria-label="Cerrar"
                className="flex-shrink-0 p-1 rounded-md text-ink-faint hover:text-ink hover:bg-ink/[0.06] transition-colors"
              >
                <X size={14} />
              </button>
            </div>

            {/* Collapsed summary — keep map visible while still showing what mode + duration */}
            {collapsed && (
              <div className="px-3 py-2.5 flex items-center justify-between gap-2">
                <p className="text-[12px] text-ink-muted leading-tight">
                  {result ? (
                    <>
                      <span className="font-display text-[16px] font-semibold text-ink tabular-nums">{fmtDur(result.durationMin)}</span>
                      <span className="ml-1.5">en {TRAVEL_MODE_CONFIG.find(c => c.id === mode)?.shortLabel.toLowerCase()}</span>
                    </>
                  ) : loading ? 'Calculando…' : 'Sin ruta'}
                </p>
                {destination && (
                  <a
                    href={buildGoogleMapsUrl(destination, mode, originType === 'gps' ? null : previousPlace)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-ink-muted hover:text-ink bg-ink/[0.04] hover:bg-ink/[0.08] transition-colors"
                  >
                    <ExternalLink size={11} />
                    Maps
                  </a>
                )}
              </div>
            )}

            {!collapsed && <>
            {/* Origin selector */}
            <div className="flex items-center gap-1 p-2 border-b border-ink/[0.06]">
              <button
                onClick={() => setOriginType('gps')}
                disabled={!userLocation}
                className={cn(
                  'flex-1 inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-[11.5px] font-medium transition-colors',
                  originType === 'gps' ? 'bg-brand-400 text-white' : 'text-ink-muted hover:text-ink hover:bg-ink/[0.04]',
                  !userLocation && 'opacity-40 cursor-not-allowed',
                )}
                title={!userLocation ? 'Activa tu ubicación para usar esta opción' : 'Desde tu ubicación actual'}
              >
                <Locate size={11} />
                Mi ubicación
              </button>
              <button
                onClick={() => setOriginType('previous')}
                disabled={!previousPlace}
                className={cn(
                  'flex-1 inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-[11.5px] font-medium transition-colors',
                  originType === 'previous' ? 'bg-brand-400 text-white' : 'text-ink-muted hover:text-ink hover:bg-ink/[0.04]',
                  !previousPlace && 'opacity-40 cursor-not-allowed',
                )}
                title={!previousPlace ? 'Es el primer lugar del día' : `Desde ${previousPlace.title}`}
              >
                <MapPin size={11} />
                {previousPlace ? <span className="truncate max-w-[120px]">{previousPlace.title}</span> : 'Lugar anterior'}
              </button>
            </div>

            {/* Mode selector */}
            <div className="flex items-center gap-0.5 px-2 py-2 border-b border-ink/[0.06]">
              {TRAVEL_MODE_CONFIG.map(({ id, icon: Icon, shortLabel }) => (
                <button
                  key={id}
                  onClick={() => setMode(id)}
                  className={cn(
                    'flex-1 inline-flex items-center justify-center gap-1 py-1 rounded-md text-[10.5px] font-semibold transition-colors',
                    mode === id
                      ? 'bg-ink/[0.08] text-ink'
                      : 'text-ink-faint hover:text-ink-muted hover:bg-ink/[0.04]',
                  )}
                >
                  <Icon size={11} />
                  <span className="tracking-tight">{shortLabel}</span>
                </button>
              ))}
            </div>

            {/* Result */}
            <div className="flex-1 overflow-y-auto">
              {loading && (
                <div className="flex items-center justify-center py-6 text-ink-faint">
                  <Loader2 size={16} className="animate-spin mr-2" />
                  <span className="text-[12px]">Calculando…</span>
                </div>
              )}
              {!loading && error && (
                <div className="px-3 py-4 text-center space-y-3">
                  <p className="text-[12px] text-ink-faint">{error}</p>
                  {destination && (
                    <a
                      href={buildGoogleMapsUrl(destination, mode, originType === 'gps' ? null : previousPlace)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[12.5px] font-semibold bg-brand-400 text-white hover:bg-brand-500 transition-colors"
                    >
                      <ExternalLink size={13} />
                      Abrir en Google Maps
                    </a>
                  )}
                </div>
              )}
              {!loading && !error && !hasValidOrigin && (
                <div className="px-3 py-4 text-center space-y-3">
                  <p className="text-[12px] text-ink-faint">
                    {originType === 'gps' ? 'Necesitas activar tu ubicación.' : 'No hay lugar anterior en este día.'}
                  </p>
                  {destination && (
                    <a
                      href={buildGoogleMapsUrl(destination, mode, originType === 'gps' ? null : previousPlace)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[12.5px] font-semibold bg-brand-400 text-white hover:bg-brand-500 transition-colors"
                    >
                      <ExternalLink size={13} />
                      Abrir en Google Maps
                    </a>
                  )}
                </div>
              )}
              {!loading && result && (
                <div className="p-3 space-y-2">
                  <div className="flex items-end justify-between gap-2">
                    <div className="flex items-baseline gap-2">
                      <p className="font-display text-[22px] font-semibold text-ink tabular-nums">{fmtDur(result.durationMin)}</p>
                      <p className="text-[12px] text-ink-faint">
                        en {TRAVEL_MODE_CONFIG.find(c => c.id === mode)?.shortLabel.toLowerCase()}
                      </p>
                    </div>
                    {destination && (
                      <a
                        href={buildGoogleMapsUrl(destination, mode, originType === 'gps' ? null : previousPlace)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-ink-muted hover:text-ink hover:bg-ink/[0.06] transition-colors"
                        title="Abrir en Google Maps"
                      >
                        <ExternalLink size={11} />
                        Google Maps
                      </a>
                    )}
                  </div>

                  {result.steps && result.steps.length > 0 && (
                    <ol className="space-y-1 mt-2 rounded-xl bg-surface-subtle/60 border border-ink/[0.06] divide-y divide-ink/[0.05]">
                      {result.steps.map((step, i) => (
                        <li key={i} className="px-3 py-2 flex items-start gap-2.5">
                          {step.kind === 'transit' ? (
                            <>
                              <span className="flex-shrink-0 mt-0.5 inline-flex items-center justify-center min-w-[28px] h-5 px-1.5 rounded text-[10.5px] font-bold text-white bg-brand-400">
                                {step.line || '·'}
                              </span>
                              <div className="flex-1 min-w-0">
                                <p className="text-[12px] text-ink leading-snug">
                                  <span className="font-medium">{step.vehicleType}</span>
                                  {step.headsign && <span className="text-ink-faint"> → {step.headsign}</span>}
                                </p>
                                <p className="text-[11px] text-ink-muted leading-snug mt-0.5">
                                  Sube en <span className="text-ink">{step.departureStop}</span>
                                  {step.departureTime && <span className="text-ink-faint"> · {step.departureTime}</span>}
                                </p>
                                <p className="text-[11px] text-ink-muted leading-snug">
                                  Baja en <span className="text-ink">{step.arrivalStop}</span>
                                  {step.arrivalTime && <span className="text-ink-faint"> · {step.arrivalTime}</span>}
                                </p>
                                <p className="text-[10.5px] text-ink-faint/70 mt-0.5">
                                  {step.numStops} {step.numStops === 1 ? 'parada' : 'paradas'}
                                </p>
                              </div>
                            </>
                          ) : (
                            <>
                              <span className="flex-shrink-0 mt-0.5 inline-flex items-center justify-center w-7 h-5 rounded text-[10.5px] font-medium text-ink-muted bg-ink/[0.06]">
                                {mode === 'DRIVING' ? '🚗' : mode === 'BICYCLING' ? '🚴' : '🚶'}
                              </span>
                              <div className="flex-1 min-w-0">
                                <p className="text-[12px] text-ink-muted leading-snug">{step.instruction}</p>
                                <p className="text-[10.5px] text-ink-faint/70 mt-0.5 tabular-nums">
                                  {step.durationMin} min{step.distanceM > 0 && ` · ${step.distanceM < 1000 ? `${step.distanceM} m` : `${(step.distanceM / 1000).toFixed(1)} km`}`}
                                </p>
                              </div>
                            </>
                          )}
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              )}
            </div>
            </>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )

  if (!mounted) return null
  return createPortal(content, document.body)
}
