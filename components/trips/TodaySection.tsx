'use client'
import { useEffect, useMemo, useState } from 'react'
import { BedDouble, Check, LocateFixed, MapPin, Navigation, PartyPopper } from 'lucide-react'
import { cn } from '@/lib/utils'
import { type TripWithStatus } from '@/lib/trips/queries'
import { type DayWithPlaces, type Place } from '@/lib/trips/places'
import { type Accommodation, getNightStayForDay } from '@/lib/trips/accommodations'
import { type Flight, type TransportType, getTransportForDay } from '@/lib/trips/flights'
import { type PlaceMap } from '@/components/itinerary/ItineraryBoard'
import { CATEGORY_CONFIG } from '@/components/itinerary/categoryConfig'
import { DAY_COLORS } from '@/lib/trips/routes'
import { getDayForecast, weatherMeta, type DayForecast } from '@/lib/weather/forecast'
import { track } from '@/lib/analytics'
import { tapLight, tapSuccess } from '@/lib/haptics'

// Modo Hoy — compañero de viaje mientras el viaje está EN CURSO: siguiente
// parada con distancia a pie desde el GPS, clima de hoy, transporte y hotel
// del día, y progreso de visitas. Cero coste de APIs: la distancia es
// haversine (estimación) y la navegación real la hace el deep link de Google
// Maps; el clima es Open-Meteo.

const fmtKm = (km: number) => (km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`)

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371, toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat), dLng = toRad(b.lng - a.lng)
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(s))
}

function localTodayIso(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Deep link universal: abre la app nativa de Google Maps con navegación. */
function navUrl(p: { lat: number | null; lng: number | null; google_place_id?: string | null }): string | null {
  if (p.lat == null || p.lng == null) return null
  const base = `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&travelmode=walking`
  return p.google_place_id ? `${base}&destination_place_id=${p.google_place_id}` : base
}

interface Props {
  trip: TripWithStatus
  itinerary: DayWithPlaces[]
  items: PlaceMap
  accommodations: Accommodation[]
  flights: Flight[]
  onPlaceFocus?: (place: Place) => void
}

export function TodaySection({ trip, itinerary, items, accommodations, flights, onPlaceFocus }: Props) {
  const todayIso = localTodayIso()
  const dayIndex = itinerary.findIndex(d => d.date === todayIso)
  const todayDay = dayIndex >= 0 ? itinerary[dayIndex] : null
  const places   = useMemo(
    () => (todayDay ? [...(items[todayDay.id] ?? [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)) : []),
    [todayDay, items],
  )
  const dayColor = DAY_COLORS[(dayIndex >= 0 ? dayIndex : 0) % DAY_COLORS.length]

  // Visitados — mismas claves localStorage que PlaceItem, para que el check
  // del itinerario y el del Modo Hoy sean el mismo estado.
  const [visited, setVisited] = useState<Set<string>>(new Set())
  useEffect(() => {
    try {
      const v = new Set<string>()
      for (const p of places) if (window.localStorage.getItem(`tabi:visited:${p.id}`) === '1') v.add(p.id)
      setVisited(v)
    } catch { /* storage no disponible */ }
  }, [places])

  const toggleVisited = (placeId: string) => {
    setVisited(prev => {
      const next = new Set(prev)
      const on = !next.has(placeId)
      if (on) next.add(placeId); else next.delete(placeId)
      try { window.localStorage.setItem(`tabi:visited:${placeId}`, on ? '1' : '0') } catch { /* ignore */ }
      // Éxito háptico al completar la última parada del día; toque normal si no.
      if (on && places.length > 0 && next.size === places.length) tapSuccess()
      else tapLight()
      return next
    })
  }

  const nextStop = places.find(p => !visited.has(p.id)) ?? null

  // GPS (una lectura al abrir + botón de refresco). Solo para estimar distancia.
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null)
  const [locating, setLocating] = useState(false)
  const locate = () => {
    if (!('geolocation' in navigator)) return
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      p => { setPos({ lat: p.coords.latitude, lng: p.coords.longitude }); setLocating(false) },
      () => setLocating(false),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 },
    )
  }
  useEffect(() => { locate() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { track('today_opened') }, [])

  const distanceKm = pos && nextStop && nextStop.lat != null && nextStop.lng != null
    ? haversineKm(pos, { lat: nextStop.lat, lng: nextStop.lng })
    : null
  const walkMin = distanceKm != null && distanceKm <= 5 ? Math.max(1, Math.round(distanceKm * 12)) : null

  // Clima de HOY (pronóstico real: hoy siempre está en la ventana de 16 días)
  const weatherAnchor = places.find(p => p.lat != null && p.lng != null) ?? null
  const [forecast, setForecast] = useState<DayForecast | null>(null)
  useEffect(() => {
    if (!weatherAnchor) return
    let alive = true
    getDayForecast(weatherAnchor.lat!, weatherAnchor.lng!, todayIso).then(f => { if (alive) setForecast(f) })
    return () => { alive = false }
  }, [weatherAnchor?.lat, weatherAnchor?.lng, todayIso]) // eslint-disable-line react-hooks/exhaustive-deps

  // "Esta noche duermes en" — en un día de cambio de hotel, la noche pertenece
  // al hotel en el que se hace check-in hoy, no al que se deja por la mañana
  // (getNightStayForDay resuelve esa prioridad; ver Ronda J).
  const stayTonight    = getNightStayForDay(accommodations, todayIso) ?? null
  const transportToday = getTransportForDay(flights, todayIso)

  const dateLabel = new Date(todayIso + 'T00:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })
  const doneCount = places.filter(p => visited.has(p.id)).length
  const allDone   = places.length > 0 && doneCount === places.length
  const meta      = forecast ? weatherMeta(forecast.code) : null
  const WeatherIcon = meta?.icon

  if (!todayDay) {
    return (
      <div className="max-w-xl">
        <div className="flex flex-col items-center text-center py-12">
          <div className="w-14 h-14 rounded-2xl bg-surface-subtle flex items-center justify-center mb-4">
            <Navigation size={24} className="text-ink-faint" />
          </div>
          <p className="font-display text-display-xs text-ink font-semibold">Hoy no toca viaje</p>
          <p className="text-ink-muted text-sm mt-2 text-balance">
            El Modo Hoy se activa los días del viaje para acompañarte parada a parada.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-xl space-y-4">

      {/* ── Cabecera del día ─────────────────────────────────────────── */}
      <div className="bg-surface rounded-2xl border border-ink/[0.06] shadow-card p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-widest" style={{ color: dayColor }}>
              Día {todayDay.day_number} de {itinerary.length}
            </p>
            <p className="font-display text-display-xs font-bold text-ink capitalize mt-0.5">{dateLabel}</p>
            {todayDay.title && <p className="text-sm text-ink-muted italic mt-0.5">{todayDay.title}</p>}
          </div>
          {forecast && WeatherIcon && meta && (
            <div className="flex flex-col items-end flex-shrink-0" title={meta.label}>
              <div className="flex items-center gap-1.5">
                <WeatherIcon size={20} className={meta.color} />
                <span className="text-lg font-bold text-ink tabular-nums">{Math.round(forecast.tMax)}°</span>
              </div>
              <p className="text-[11px] text-ink-faint">
                mín {Math.round(forecast.tMin)}°
                {forecast.precipProb != null && forecast.precipProb >= 40 && (
                  <span className="text-sky-600 dark:text-sky-300 font-semibold"> · ☂ {forecast.precipProb}%</span>
                )}
              </p>
            </div>
          )}
        </div>

        {places.length > 0 && (
          <div className="mt-4">
            <div className="flex items-center justify-between text-[11px] mb-1.5">
              <span className="font-medium text-ink-muted">{doneCount} de {places.length} paradas visitadas</span>
              {allDone && <span className="font-semibold text-emerald-600 dark:text-emerald-400">¡Día completado!</span>}
            </div>
            <div className="h-1.5 bg-surface-subtle rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{ width: `${places.length ? (doneCount / places.length) * 100 : 0}%`, background: dayColor }}
              />
            </div>
          </div>
        )}
      </div>

      {/* ── Transporte de hoy ────────────────────────────────────────── */}
      {transportToday.map(t => {
        const from = t.departure_airport || t.departure_city
        const to   = t.arrival_airport || t.arrival_city
        return (
          <div key={t.id} className="bg-surface rounded-2xl border border-ink/[0.06] shadow-card px-4 py-3 flex items-center gap-3">
            <span className="text-lg leading-none">{(t.transport_type as TransportType) === 'shinkansen' ? '🚅' : (t.transport_type as TransportType) === 'train' ? '🚄' : (t.transport_type as TransportType) === 'bus' ? '🚌' : '✈️'}</span>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-ink truncate">
                {[t.airline, t.flight_number].filter(Boolean).join(' ') || 'Transporte'}
                {(from || to) && <span className="font-normal text-ink-muted"> · {from} → {to}</span>}
              </p>
              {t.confirmation_no && <p className="text-[11px] text-ink-faint font-mono">Conf: {t.confirmation_no}</p>}
            </div>
            {t.departure_time && (
              <span className="text-sm font-bold tabular-nums text-ink flex-shrink-0">{t.departure_time.slice(0, 5)}</span>
            )}
          </div>
        )
      })}

      {/* ── Siguiente parada ─────────────────────────────────────────── */}
      {places.length === 0 ? (
        <div className="bg-surface rounded-2xl border border-ink/[0.06] shadow-card p-6 text-center">
          <p className="text-2xl mb-2">🌤️</p>
          <p className="font-display text-base font-semibold text-ink">Día libre</p>
          <p className="text-sm text-ink-muted mt-1 text-balance">Sin paradas planificadas para hoy. Improvisa — o añade algo desde el itinerario.</p>
        </div>
      ) : allDone ? (
        <div className="bg-surface rounded-2xl border border-ink/[0.06] shadow-card p-6 text-center">
          <PartyPopper size={28} className="mx-auto mb-2 text-brand-400" />
          <p className="font-display text-base font-semibold text-ink">¡Todo visitado!</p>
          <p className="text-sm text-ink-muted mt-1">Las {places.length} paradas de hoy, completadas. A disfrutar la noche.</p>
        </div>
      ) : nextStop && (
        <div className="bg-surface rounded-2xl border-2 shadow-card overflow-hidden" style={{ borderColor: `${dayColor}55` }}>
          {nextStop.photo_url && (
            <button type="button" onClick={() => onPlaceFocus?.(nextStop)} className="block w-full h-36 overflow-hidden bg-surface-subtle">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={nextStop.photo_url} alt={nextStop.title} className="w-full h-full object-cover" />
            </button>
          )}
          <div className="p-4 space-y-2.5">
            <p className="text-[10.5px] font-bold uppercase tracking-widest" style={{ color: dayColor }}>Siguiente parada</p>
            <div>
              <p className="font-display text-lg font-bold text-ink leading-tight">{nextStop.title}</p>
              <div className="flex items-center gap-2 mt-1 flex-wrap">
                {CATEGORY_CONFIG[nextStop.category] && (
                  <span className={cn('inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full', CATEGORY_CONFIG[nextStop.category].bg, CATEGORY_CONFIG[nextStop.category].text)}>
                    {CATEGORY_CONFIG[nextStop.category].label}
                  </span>
                )}
                {nextStop.address && (
                  <span className="text-[12px] text-ink-faint truncate">{nextStop.address.split(',')[0]}</span>
                )}
              </div>
            </div>

            {/* Distancia estimada desde el GPS */}
            <p className="flex items-center gap-1.5 text-[12.5px] text-ink-muted">
              <LocateFixed size={13} className={cn('flex-shrink-0', locating && 'animate-pulse')} />
              {distanceKm != null ? (
                <>A {fmtKm(distanceKm)}{walkMin != null && <> · ~{walkMin} min a pie</>}<span className="text-ink-faint/60"> (aprox.)</span></>
              ) : locating ? (
                'Buscando tu ubicación…'
              ) : (
                <button onClick={locate} className="underline underline-offset-2 hover:text-ink transition-colors">
                  Activa la ubicación para ver la distancia
                </button>
              )}
            </p>

            <div className="flex gap-2 pt-1">
              {navUrl(nextStop) && (
                <a
                  href={navUrl(nextStop)!}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => track('today_navigate')}
                  className="tap flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-brand-400 text-white text-sm font-semibold hover:bg-brand-500 transition-colors"
                >
                  <Navigation size={15} />
                  Cómo llegar
                </a>
              )}
              <button
                onClick={() => toggleVisited(nextStop.id)}
                className="tap flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl border border-ink/[0.12] text-sm font-semibold text-ink hover:bg-surface-subtle transition-colors"
              >
                <Check size={15} />
                Visitado
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Plan de hoy (lista completa) ─────────────────────────────── */}
      {places.length > 0 && (
        <div className="bg-surface rounded-2xl border border-ink/[0.06] shadow-card p-4 space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-widest text-ink-faint px-1 pb-1">Plan de hoy</p>
          {places.map((p, i) => {
            const done = visited.has(p.id)
            const isNext = nextStop?.id === p.id
            return (
              <div
                key={p.id}
                className={cn('flex items-center gap-2.5 px-2 py-1.5 rounded-xl', isNext && 'bg-surface-subtle')}
              >
                <span
                  className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold text-white flex-shrink-0 tabular-nums"
                  style={{ background: done ? '#A8A29E' : dayColor }}
                >
                  {i + 1}
                </span>
                <button
                  onClick={() => onPlaceFocus?.(p)}
                  className={cn('flex-1 min-w-0 text-left text-[13.5px] font-medium truncate transition-colors', done ? 'line-through text-ink-faint' : 'text-ink hover:text-brand-400')}
                >
                  {p.title}
                </button>
                {p.start_time && (
                  <span className="text-[11px] tabular-nums text-ink-faint flex-shrink-0">{p.start_time.slice(0, 5)}</span>
                )}
                <button
                  onClick={() => toggleVisited(p.id)}
                  aria-label={done ? 'Marcar como no visitado' : 'Marcar como visitado'}
                  className={cn(
                    'tap w-[20px] h-[20px] rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-colors',
                    done ? 'bg-brand-400 border-brand-400 text-white' : 'border-ink/20 text-transparent hover:border-brand-400',
                  )}
                >
                  <Check size={12} strokeWidth={3.5} />
                </button>
              </div>
            )
          })}
        </div>
      )}

      {/* ── Esta noche ───────────────────────────────────────────────── */}
      {stayTonight && (
        <div className="bg-surface rounded-2xl border border-ink/[0.06] shadow-card px-4 py-3 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-500/15 flex items-center justify-center flex-shrink-0">
            <BedDouble size={16} className="text-blue-600 dark:text-blue-300" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-medium text-ink-faint">Esta noche duermes en</p>
            <p className="text-sm font-semibold text-ink truncate">{stayTonight.name}</p>
          </div>
          {stayTonight.lat != null && stayTonight.lng != null && (
            <a
              href={navUrl({ lat: stayTonight.lat, lng: stayTonight.lng })!}
              target="_blank"
              rel="noopener noreferrer"
              title="Cómo llegar al hotel"
              className="p-2 rounded-xl text-ink-muted hover:text-brand-400 hover:bg-surface-subtle transition-colors flex-shrink-0"
            >
              <MapPin size={16} />
            </a>
          )}
        </div>
      )}
    </div>
  )
}
