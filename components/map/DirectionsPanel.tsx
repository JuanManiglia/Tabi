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
import { type RouteResult, type PlaceLocation } from '@/app/actions/routes'
import { withRouteCache } from '@/lib/maps/routeClientCache'
import { computeRouteClient } from '@/lib/maps/computeRouteClient'
import { buildGoogleMapsUrl } from '@/lib/maps/gmapsDirections'
import { saveSegmentRoute } from '@/lib/offline/segmentRoutes'
import { useCurrency } from '@/lib/context/CurrencyContext'
import { TransitStepsCard } from '@/components/itinerary/TransitStepsCard'

interface Props {
  tripId: string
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

export function DirectionsPanel({ tripId, destination, previousPlace, userLocation, defaultMode = 'WALKING', onClose, onRouteComputed }: Props) {
  const tripCurrency = useCurrency()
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
            mode === 'TRANSIT' || mode === 'TRANSIT_RAIL' || mode === 'SHINKANSEN'
              ? 'No hay transporte público entre estos puntos según Google Directions. Intenta abrirlo en Google Maps que usa más fuentes de datos.'
            : mode === 'BICYCLING'
              ? 'No se encontró ruta en bici. Intenta a pie.'
            : 'No se encontró ruta'
          )
        }
        onRouteComputed(r, origin, mode)
        // F5 — el origen "parada anterior" es el único que corresponde a un
        // tramo real del itinerario (el GPS no es una parada persistida);
        // guardarlo en el store es lo que deja "Ver ruta sin red" funcionando
        // después. Best-effort — saveSegmentRoute nunca lanza.
        if (r && originType === 'previous' && previousPlace?.id && destination?.id) {
          void saveSegmentRoute(tripId, previousPlace.id, destination.id, mode, r)
        }
      } catch {
        if (cancelled) return
        setError('Error al calcular ruta')
        toast.error('No se pudo calcular la ruta')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [destLat, destLng, destPlaceId, originType, userLat, userLng, prevLat, prevLng, prevPlaceId, mode, onRouteComputed, routesLib, tripId, previousPlace?.id, destination?.id])

  const content = (
    <AnimatePresence>
      {destination && (
        <div
          data-tabi-version="directions-panel-v4"
          className="fixed left-1/2 -translate-x-1/2 z-[70] w-full max-w-[420px] px-3 pointer-events-none"
          style={{ top: 'calc(env(safe-area-inset-top, 0px) + 76px)' }}
        >
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0,   scale: 1    }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ duration: 0.24, ease: EASE }}
            className="bg-surface rounded-2xl border border-ink/[0.08] shadow-modal overflow-hidden flex flex-col max-h-[60vh] pointer-events-auto"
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
                    <div className="mt-2">
                      <TransitStepsCard
                        steps={result.steps}
                        fare={result.fare ?? null}
                        tripCurrency={tripCurrency}
                        savedAt={null}
                        mode={mode}
                        online
                        gmapsUrl={destination ? buildGoogleMapsUrl(destination, mode, originType === 'gps' ? null : previousPlace) : undefined}
                      />
                    </div>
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
