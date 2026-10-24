'use client'
import { memo, useEffect, useMemo, useRef, type ReactNode } from 'react'
import { Map, useMap, useMapsLibrary } from '@vis.gl/react-google-maps'
import { type Place } from '@/lib/trips/places'
import { useIsDark } from '@/lib/hooks/useIsDark'
import { createPlacePinElement, ensurePinStyles } from '@/lib/maps/placePin'
import { cn } from '@/lib/utils'

export type MapMode = 'mine' | 'json' | 'both'

const MODES: Array<{ id: MapMode; label: string }> = [
  { id: 'mine', label: 'Tuya' },
  { id: 'json', label: 'JSON' },
  { id: 'both', label: 'Ambas' },
]

type Located = Place & { lat: number; lng: number }
const isLocated = (p: Place): p is Located => p.lat != null && p.lng != null

// ─── Capas (sin props inline hacia el mapa: arrays memoizados por quien llama) ──

/** Ruta recta entre paradas. Sólida = tu versión; discontinua = la del JSON. */
function RouteLine({ places, color, dashed }: { places: Located[]; color: string; dashed: boolean }) {
  const map = useMap()
  useEffect(() => {
    if (!map || places.length < 2) return
    const path = places.map(p => ({ lat: p.lat, lng: p.lng }))
    const line = dashed
      ? new google.maps.Polyline({
          path, geodesic: true, strokeColor: color, strokeOpacity: 0, zIndex: 2,
          // Trazo discontinuo: una raya corta repetida cada 12 px.
          icons: [{ icon: { path: 'M 0,-1 0,1', strokeColor: color, strokeOpacity: 0.95, scale: 3.5 }, offset: '0', repeat: '12px' }],
          map,
        })
      : new google.maps.Polyline({ path, geodesic: true, strokeColor: color, strokeOpacity: 0.9, strokeWeight: 6, zIndex: 3, map })
    return () => { line.setMap(null) }
  }, [map, places, color, dashed])
  return null
}

/** Pines numerados. Los del JSON llevan anillo blanco grueso y algo de transparencia. */
function Pins({ places, color, json }: { places: Located[]; color: string; json: boolean }) {
  const map = useMap()
  const markerLib = useMapsLibrary('marker')
  useEffect(() => {
    if (!map || !markerLib) return
    ensurePinStyles()
    const markers = places.map((p, i) => {
      const el = createPlacePinElement({ category: p.category, orderNumber: i + 1, color })
      if (json) {
        el.style.opacity = '0.85'
        el.querySelector('path')?.setAttribute('stroke-width', '4')
      }
      return new markerLib.AdvancedMarkerElement({
        map, position: { lat: p.lat, lng: p.lng }, content: el, title: p.title, zIndex: json ? 1 : 2,
      })
    })
    return () => { markers.forEach(m => { m.map = null }) }
  }, [map, markerLib, places, color, json])
  return null
}

/** Reencuadra al cambiar de día o de capas (`fitKey`), no con cada render. */
function FitBounds({ points, fitKey }: { points: Array<{ lat: number; lng: number }>; fitKey: string }) {
  const map = useMap()
  const pointsRef = useRef(points)
  pointsRef.current = points
  useEffect(() => {
    if (!map) return
    const pts = pointsRef.current
    if (pts.length === 0) return
    if (pts.length === 1) { map.setCenter(pts[0]); map.setZoom(15); return }
    const bounds = new google.maps.LatLngBounds()
    pts.forEach(p => bounds.extend(p))
    map.fitBounds(bounds, { top: 70, bottom: 70, left: 60, right: 60 })
  }, [map, fitKey])
  return null
}

interface Props {
  mine: Place[]
  json: Place[] | null
  color: string
  mode: MapMode
  onModeChange: (mode: MapMode) => void
  /** Cambia al cambiar de día: dispara el reencuadre. */
  dayKey: string
  badge: string
  /** Sin JSON cargado: solo tu ruta, sin conmutador ni leyenda. */
  minimal?: boolean
  /** Panel que se pinta sobre el mapa, pegado a la izquierda (historial del día). */
  overlay?: ReactNode
}

function CompareMapImpl({ mine, json, color, mode, onModeChange, dayKey, badge, minimal, overlay }: Props) {
  const isDark = useIsDark()
  const mineLocated = useMemo(() => mine.filter(isLocated), [mine])
  const jsonLocated = useMemo(() => (json ?? []).filter(isLocated), [json])
  const showMine = minimal || mode !== 'json'
  const showJson = !minimal && !!json && mode !== 'mine'
  const visible = useMemo(
    () => [...(showMine ? mineLocated : []), ...(showJson ? jsonLocated : [])].map(p => ({ lat: p.lat, lng: p.lng })),
    [showMine, showJson, mineLocated, jsonLocated],
  )
  const center = useMemo(() => visible[0] ?? { lat: 35.68, lng: 139.76 }, [visible])

  return (
    <div className="relative min-w-0 min-h-0 bg-surface-subtle overflow-hidden">
      <Map
        key={isDark ? 'dark' : 'light'}
        mapId={isDark ? (process.env.NEXT_PUBLIC_GOOGLE_MAP_ID_DARK ?? 'DEMO_MAP_ID') : (process.env.NEXT_PUBLIC_GOOGLE_MAP_ID_LIGHT ?? 'DEMO_MAP_ID')}
        colorScheme={isDark ? 'DARK' : 'LIGHT'}
        defaultCenter={center}
        defaultZoom={13}
        gestureHandling="greedy"
        mapTypeControl={false}
        streetViewControl={false}
        fullscreenControl={false}
        style={{ width: '100%', height: '100%' }}
      >
        {showMine && <RouteLine places={mineLocated} color={color} dashed={false} />}
        {showJson && <RouteLine places={jsonLocated} color={color} dashed />}
        {showJson && <Pins places={jsonLocated} color={color} json />}
        {showMine && <Pins places={mineLocated} color={color} json={false} />}
        <FitBounds points={visible} fitKey={`${dayKey}:${minimal ? 'min' : mode}`} />
      </Map>

      {!minimal && (
        <div className="absolute top-3.5 left-3.5 flex p-[3px] rounded-xl bg-surface shadow-card" role="group" aria-label="Capas del mapa">
          {MODES.map(m => (
            <button
              key={m.id}
              type="button"
              aria-pressed={mode === m.id}
              onClick={() => onModeChange(m.id)}
              className={cn(
                'px-3 py-1.5 rounded-[9px] text-xs font-semibold transition-colors',
                mode === m.id ? 'bg-brand-50 dark:bg-brand-400/15 text-brand-700 dark:text-brand-300' : 'text-ink-muted hover:text-ink',
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
      )}

      {!minimal && (
        <div className="absolute left-3.5 bottom-3.5 flex gap-3.5 px-[11px] py-[7px] rounded-[10px] bg-surface shadow-card text-2xs font-medium text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <svg width="22" height="6" aria-hidden><line x1="0" y1="3" x2="22" y2="3" stroke={color} strokeWidth="3.5" strokeLinecap="round" /></svg>
            Tu versión
          </span>
          <span className="inline-flex items-center gap-1.5">
            <svg width="22" height="6" aria-hidden><line x1="0" y1="3" x2="22" y2="3" stroke={color} strokeWidth="3.5" strokeDasharray="5 4" /></svg>
            Versión del JSON
          </span>
        </div>
      )}

      <div className="absolute right-3.5 bottom-3.5 px-[11px] py-1.5 rounded-full bg-surface shadow-card text-2xs font-semibold text-ink-muted">
        {badge}
      </div>
      {overlay}
    </div>
  )
}

export const CompareMap = memo(CompareMapImpl)
