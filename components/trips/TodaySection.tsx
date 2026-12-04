'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { BedDouble, Bell, BellOff, Check, LocateFixed, MapPin, Navigation, PartyPopper, WifiOff } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { type TripWithStatus } from '@/lib/trips/queries'
import { type DayWithPlaces, type Place } from '@/lib/trips/places'
import { type Accommodation, getNightStayForDay } from '@/lib/trips/accommodations'
import { type Flight, type TransportType, TRANSPORT_CONFIG, getTransportForDay } from '@/lib/trips/flights'
import { type PlaceMap } from '@/components/itinerary/ItineraryBoard'
import { CATEGORY_CONFIG } from '@/components/itinerary/categoryConfig'
import { DAY_COLORS, TRAVEL_MODE_CONFIG, type TravelMode } from '@/lib/trips/routes'
import { MODE_VERB } from '@/components/itinerary/SegmentConnector'
import {
  estimateArrivals, effectiveDwellMin, parseHM, fmtHM,
  firstLiveAnchorPlace, buildApproxDurations, mergeSegmentDurations,
} from '@/lib/trips/schedule'
import { useLiveGps } from '@/lib/hooks/useLiveGps'
import { useLiveFirstLeg } from '@/lib/hooks/useLiveFirstLeg'
import { useDayAlerts } from '@/lib/hooks/useDayAlerts'
import { requestNotificationPermission } from '@/lib/capacitor'
import { getDayForecast, weatherMeta, type DayForecast } from '@/lib/weather/forecast'
import { track } from '@/lib/analytics'
import { tapLight, tapSuccess } from '@/lib/haptics'
import { type SegmentRoute } from '@/lib/offline/segmentRoutes'
import { fmtFare } from '@/lib/trips/segments'
import { useCurrency } from '@/lib/context/CurrencyContext'

// Modo Hoy — compañero de viaje mientras el viaje está EN CURSO: "¿dónde
// estoy y qué toca ahora?" de un vistazo. Ronda M unifica esto con el MISMO
// motor de tiempos que el itinerario (lib/trips/schedule.ts + useLiveGps/
// useLiveFirstLeg) — antes esta sección calculaba su propia distancia
// haversine de un solo tiro; ahora comparte cronograma, GPS en vivo y modos
// de tramo con DayColumn, así que nunca puede mostrar un número distinto.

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
  segmentModes: Record<string, TravelMode>
  segmentDurations: Record<string, number | null>
  /** F5 — línea/sentido/paradas/tarifa por tramo transit, única fuente en
   *  TripDetailView: alimenta la línea resumen bajo la tarjeta "Siguiente". */
  segmentRoutes?: Record<string, SegmentRoute>
  /** F5 — señal online/offline única de TripDetailView; pill "guardado · sin
   *  conexión" cuando el tramo de "Siguiente" viene del store. */
  online?: boolean
  onPlaceFocus?: (place: Place) => void
  /** Ronda R (R2) — hora de cierre (min desde medianoche) por parada, misma
   *  caché compartida (place_hours) que ya usa el aviso ámbar del
   *  itinerario — para "{Lugar} cierra a las {hora}". Opcional: sin ella
   *  (llamador que no la calcula), ese aviso simplemente no dispara nunca. */
  closingByPlaceId?: Record<string, number>
}

export function TodaySection({ trip, itinerary, items, accommodations, flights, segmentModes, segmentDurations, segmentRoutes = {}, online = true, onPlaceFocus, closingByPlaceId = {} }: Props) {
  const tripCurrency = useCurrency()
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

  useEffect(() => { track('today_opened') }, [])

  // ── Reloj EN VIVO (solo tiene sentido si hoy es día de viaje) ──────────
  const [nowMin, setNowMin] = useState(() => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() })
  const hasToday = !!todayDay
  useEffect(() => {
    if (!hasToday) return
    const tick = () => { const d = new Date(); setNowMin(d.getHours() * 60 + d.getMinutes()) }
    tick()
    const id = setInterval(tick, 60_000)
    return () => clearInterval(id)
  }, [hasToday])

  // GPS en vivo (mismo hook que DayColumn/MobileMapDaySheet — preferencia
  // compartida vía localStorage) — la parada ancla es la primera sin
  // visitar cuyo horario no la fije ya en el futuro (mismo criterio EXACTO
  // que estimateArrivals, ver firstLiveAnchorPlace).
  const gps = useLiveGps()
  const toggleLiveGps = async () => {
    if (gps.enabled) { gps.disable(); return }
    const ok = await gps.enable()
    if (!ok) { toast.error('No se pudo acceder a tu ubicación — revisa el permiso de localización'); return }
    // Ronda R (R2) — primera vez que se activa En vivo en este dispositivo
    // (sin preferencia de Avisos guardada todavía): informa de que vienen
    // encendidos por defecto, mockup aprobado.
    try {
      if (window.localStorage.getItem(`tabi:alerts:${trip.id}`) === null) {
        toast('Avisos activados', { description: 'Te avisaremos cuando toque salir o un sitio esté por cerrar.' })
      }
    } catch { /* ignore */ }
  }
  const anchorPlace = useMemo(
    () => (todayDay ? firstLiveAnchorPlace(places, nowMin, visited) : null),
    [todayDay, places, nowMin, visited],
  )
  const anchorMode = useMemo((): TravelMode => {
    if (!anchorPlace) return 'WALKING'
    const idx = places.findIndex(p => p.id === anchorPlace.id)
    const prev = idx > 0 ? places[idx - 1] : null
    return prev ? (segmentModes[`${prev.id}-${anchorPlace.id}`] ?? 'WALKING') : 'WALKING'
  }, [anchorPlace, places, segmentModes])
  const firstLeg = useLiveFirstLeg(
    gps.enabled ? gps.position : null,
    anchorPlace?.lat != null && anchorPlace?.lng != null
      ? { lat: anchorPlace.lat, lng: anchorPlace.lng, google_place_id: anchorPlace.google_place_id }
      : null,
    anchorMode,
  )

  // Cronograma — mismo pipeline que DayColumn: aproximado por distancia+modo,
  // real (Google Directions) siempre pisa, encadenado en vivo desde ahora.
  const approxDurations = useMemo(() => buildApproxDurations(places, segmentModes), [places, segmentModes])
  const effectiveSegmentDurations = useMemo(
    () => mergeSegmentDurations(approxDurations, segmentDurations),
    [approxDurations, segmentDurations],
  )
  const effectiveDayEndMin   = todayDay?.day_end_min   ?? trip.day_end_min
  const effectiveDayStartMin = todayDay?.day_start_min ?? trip.day_start_min
  const { arrivals } = useMemo(
    () => estimateArrivals(places, effectiveSegmentDurations, {
      nowMin, visitedIds: visited, dayEndMin: effectiveDayEndMin, defaultStartMin: effectiveDayStartMin,
      firstLegTravelMin: firstLeg.min ?? undefined,
    }),
    [places, effectiveSegmentDurations, nowMin, visited, effectiveDayEndMin, effectiveDayStartMin, firstLeg.min],
  )
  // Llegada de una parada: hora fija si la tiene, si no la estimada por el
  // motor (arrivals no incluye las de hora fija futura, ver schedule.ts).
  const arrivalOf = useCallback((p: Place): number | null => arrivals[p.id] ?? parseHM(p.start_time), [arrivals])
  // Minutos de trayecto mostrados entre dos tarjetas — se derivan de la
  // DIFERENCIA de llegadas ya calculada (nunca de un lookup aparte de
  // segmentDurations), para que el número nunca pueda desalinearse del ETA
  // que se muestra al lado (el bug histórico que documenta mergeSegmentDurations).
  const minutesBetween = useCallback((from: Place, to: Place): number | null => {
    const a = arrivalOf(from), b = arrivalOf(to)
    if (a == null || b == null) return null
    return Math.max(0, b - (a + effectiveDwellMin(from)))
  }, [arrivalOf])

  const pending = useMemo(() => places.filter(p => !visited.has(p.id)), [places, visited])

  // Ronda R (R2) — Avisos del día: toggle persistido por viaje (mismo patrón
  // que tabi:visited). Por defecto ON si nunca se ha tocado — el gate real
  // es `alertsEnabled && gps.enabled` más abajo, así que en la práctica "se
  // activa al activar En vivo" sin necesitar lógica de default aparte.
  const alertsStorageKey = `tabi:alerts:${trip.id}`
  const [alertsEnabled, setAlertsEnabled] = useState(true)
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(alertsStorageKey)
      setAlertsEnabled(saved === null ? true : saved === '1')
    } catch { /* ignore */ }
  }, [alertsStorageKey])
  const toggleAlerts = async () => {
    const next = !alertsEnabled
    if (next) {
      const granted = await requestNotificationPermission()
      if (!granted) { toast.error('Activa las notificaciones en Ajustes del sistema para recibir avisos'); return }
    }
    setAlertsEnabled(next)
    try { window.localStorage.setItem(alertsStorageKey, next ? '1' : '0') } catch { /* ignore */ }
  }

  // Trayecto HACIA cada parada pendiente para los avisos — mismo criterio
  // que nextLegMin/nextLegMode de más abajo, generalizado a cualquier
  // parada de la lista (no solo "la siguiente").
  const travelMinTo = useCallback((placeId: string): number | undefined => {
    if (anchorPlace?.id === placeId) return firstLeg.min ?? undefined
    const idx = places.findIndex(p => p.id === placeId)
    if (idx <= 0) return undefined
    return effectiveSegmentDurations[`${places[idx - 1].id}-${placeId}`] ?? undefined
  }, [anchorPlace, firstLeg.min, places, effectiveSegmentDurations])
  const travelModeTo = useCallback((placeId: string): TravelMode => {
    if (anchorPlace?.id === placeId) return anchorMode
    const idx = places.findIndex(p => p.id === placeId)
    if (idx <= 0) return 'WALKING'
    return segmentModes[`${places[idx - 1].id}-${placeId}`] ?? 'WALKING'
  }, [anchorPlace, anchorMode, places, segmentModes])

  useDayAlerts({
    tripId: trip.id,
    todayIso,
    pendingPlaces: pending,
    nowMin,
    arrivalOf: useCallback((id: string) => {
      const p = pending.find(pp => pp.id === id)
      return p ? arrivalOf(p) : null
    }, [pending, arrivalOf]),
    travelMinTo,
    travelModeTo,
    closingByPlaceId,
    enabled: gps.enabled && alertsEnabled,
  })

  const currentIdx = useMemo(
    () => pending.findIndex(p => {
      const arr = arrivalOf(p)
      return arr != null && nowMin >= arr && nowMin < arr + effectiveDwellMin(p)
    }),
    [pending, arrivalOf, nowMin],
  )
  // "Lugar actual" = la parada cuya ventana [llegada, llegada+estancia]
  // contiene ahora mismo; si ninguna, la tarjeta "Ahora" pasa a "Siguiente"
  // con ETA (aún no has llegado, o el GPS dice que sigues en camino).
  const currentPlace = currentIdx >= 0 ? pending[currentIdx] : null
  const nextPlace     = currentIdx >= 0 ? (pending[currentIdx + 1] ?? null) : (pending[0] ?? null)
  const laterPlace    = currentIdx >= 0 ? (pending[currentIdx + 2] ?? null) : (pending[1] ?? null)

  const currentArrival  = currentPlace ? arrivalOf(currentPlace) : null
  const currentDwell    = currentPlace ? effectiveDwellMin(currentPlace) : 0
  const currentEndMin   = currentArrival != null ? currentArrival + currentDwell : null
  const remainMin       = currentEndMin != null ? Math.max(0, currentEndMin - nowMin) : null
  const progressPct     = currentArrival != null && currentDwell > 0
    ? Math.min(100, Math.max(0, ((nowMin - currentArrival) / currentDwell) * 100))
    : 0

  // El trayecto GPS→primera-parada solo aplica cuando "siguiente" ES la
  // parada ancla del motor (nadie más recibe ese trayecto, ver schedule.ts).
  const nextIsGpsAnchor = !currentPlace && !!nextPlace && anchorPlace?.id === nextPlace.id
  const nextLegMin = nextIsGpsAnchor
    ? firstLeg.min
    : (currentPlace && nextPlace ? minutesBetween(currentPlace, nextPlace) : null)
  const nextLegMode: TravelMode = nextIsGpsAnchor
    ? anchorMode
    : (currentPlace && nextPlace ? (segmentModes[`${currentPlace.id}-${nextPlace.id}`] ?? 'WALKING') : 'WALKING')
  const laterLegMin  = nextPlace && laterPlace ? minutesBetween(nextPlace, laterPlace) : null
  const laterLegMode: TravelMode = nextPlace && laterPlace ? (segmentModes[`${nextPlace.id}-${laterPlace.id}`] ?? 'WALKING') : 'WALKING'

  // F5 — pasos transit del tramo actual→siguiente (el tramo ancla, GPS→primera
  // parada, no es un segmento persistido: nadie lo guarda, así que no aplica aquí).
  const nextSegKey = !nextIsGpsAnchor && currentPlace && nextPlace ? `${currentPlace.id}-${nextPlace.id}` : null
  const nextRoute = nextSegKey ? segmentRoutes[nextSegKey] : undefined
  const nextFirstTransit = nextRoute?.steps.find(s => s.kind === 'transit')

  // "Esta noche duermes en" — en un día de cambio de hotel, la noche pertenece
  // al hotel en el que se hace check-in hoy, no al que se deja por la mañana
  // (getNightStayForDay resuelve esa prioridad; ver Ronda J).
  const stayTonight    = getNightStayForDay(accommodations, todayIso) ?? null
  const transportToday = getTransportForDay(flights, todayIso)

  // Clima de HOY (pronóstico real: hoy siempre está en la ventana de 16 días)
  const weatherAnchor = places.find(p => p.lat != null && p.lng != null) ?? null
  const [forecast, setForecast] = useState<DayForecast | null>(null)
  useEffect(() => {
    if (!weatherAnchor) return
    let alive = true
    getDayForecast(weatherAnchor.lat!, weatherAnchor.lng!, todayIso).then(f => { if (alive) setForecast(f) })
    return () => { alive = false }
  }, [weatherAnchor?.lat, weatherAnchor?.lng, todayIso]) // eslint-disable-line react-hooks/exhaustive-deps

  const dateLabel = new Date(todayIso + 'T00:00:00')
    .toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short' })
    .replace(',', '')
  const doneCount = places.filter(p => visited.has(p.id)).length
  const allDone   = places.length > 0 && doneCount === places.length
  const meta      = forecast ? weatherMeta(forecast.code) : null
  const WeatherIcon = meta?.icon
  // Fila destacada del "Plan de hoy": la parada activa, o si no hay ninguna
  // en curso, la próxima por llegar.
  const highlightId = currentPlace?.id ?? nextPlace?.id ?? null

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
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="font-display text-display-xs font-bold text-ink capitalize leading-tight">
                {dateLabel}
                <span className="font-sans text-sm font-semibold text-ink-muted normal-case"> · Día {todayDay.day_number}</span>
              </p>
              <div className="flex-shrink-0 flex items-center gap-2.5">
                {gps.enabled ? (
                  <button
                    type="button"
                    onClick={toggleLiveGps}
                    className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-400"
                    title="GPS en vivo activado — toca para apagar"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    En vivo
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={toggleLiveGps}
                    className="inline-flex items-center gap-1 text-[10.5px] font-medium text-ink-faint hover:text-ink-muted transition-colors"
                    title="Activar GPS en vivo: ancla la hora a tu posición real"
                  >
                    <LocateFixed size={11} />
                    Activar ubicación
                  </button>
                )}
                {/* Ronda R (R2) — "Avisos": junto a En vivo, solo tiene
                    sentido con GPS activado (los avisos exigen los dos a la
                    vez). Notificaciones "Toca salir hacia X" / "X cierra a
                    las Y" — locales, sin servidor. */}
                {gps.enabled && (
                  <button
                    type="button"
                    onClick={toggleAlerts}
                    className={cn(
                      'inline-flex items-center gap-1 text-[10.5px] font-medium transition-colors',
                      alertsEnabled ? 'text-brand-500 font-semibold' : 'text-ink-faint hover:text-ink-muted',
                    )}
                    title={alertsEnabled ? 'Avisos activados — toca para apagar' : 'Avisar cuando toque salir o un sitio esté por cerrar'}
                  >
                    {alertsEnabled ? <Bell size={11} /> : <BellOff size={11} />}
                    Avisos
                  </button>
                )}
              </div>
            </div>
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
        // Ronda S2 — icono lucide del TRANSPORT_CONFIG compartido (antes
        // emojis 🚅🚄🚌✈️ cableados aquí, sin ferry y prohibidos como icono).
        const meta = TRANSPORT_CONFIG[(t.transport_type as TransportType) ?? 'flight'] ?? TRANSPORT_CONFIG.flight
        const Icon = meta.icon
        return (
          <div key={t.id} className="bg-surface rounded-2xl border border-ink/[0.06] shadow-card px-4 py-3 flex items-center gap-3">
            <div className={cn('w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0', meta.tile)}>
              <Icon size={15} className={meta.color} />
            </div>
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

      {/* ── Ahora / Siguiente / +1 ───────────────────────────────────── */}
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
      ) : (
        <>
          {currentPlace && (
            <button
              type="button"
              onClick={() => onPlaceFocus?.(currentPlace)}
              className="tap w-full text-left bg-gradient-to-br from-brand-400 to-brand-500 rounded-2xl shadow-card p-5 text-white"
            >
              <p className="text-[10.5px] font-bold uppercase tracking-widest text-white/80">Ahora</p>
              <p className="font-display text-xl font-bold mt-1 leading-tight">{currentPlace.title}</p>
              {remainMin != null && currentEndMin != null && (
                <p className="text-[13px] text-white/85 mt-1.5">
                  Quedan ~{remainMin} min de visita · hasta {fmtHM(currentEndMin)}
                </p>
              )}
              <div className="h-1 bg-white/25 rounded-full overflow-hidden mt-3">
                <div className="h-full bg-white rounded-full transition-all duration-500" style={{ width: `${progressPct}%` }} />
              </div>
            </button>
          )}

          {nextPlace && (
            <button
              type="button"
              onClick={() => onPlaceFocus?.(nextPlace)}
              className="tap w-full text-left bg-surface rounded-2xl border-2 shadow-card p-4"
              style={{ borderColor: `${dayColor}55` }}
            >
              <div className="flex items-start gap-3">
                <span
                  className="w-7 h-7 rounded-full flex items-center justify-center text-[12px] font-bold text-white flex-shrink-0 tabular-nums mt-0.5"
                  style={{ background: dayColor }}
                >
                  {places.findIndex(p => p.id === nextPlace.id) + 1}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-[10.5px] font-bold uppercase tracking-widest text-ink-faint">
                    {currentPlace ? 'Siguiente parada' : 'Siguiente'}
                  </p>
                  <p className="font-display text-[17px] md:text-base font-bold text-ink leading-tight mt-0.5">{nextPlace.title}</p>
                  {(CATEGORY_CONFIG[nextPlace.category] || nextPlace.address) && (
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      {CATEGORY_CONFIG[nextPlace.category] && (
                        <span className={cn('inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full', CATEGORY_CONFIG[nextPlace.category].bg, CATEGORY_CONFIG[nextPlace.category].text)}>
                          {CATEGORY_CONFIG[nextPlace.category].label}
                        </span>
                      )}
                      {nextPlace.address && <span className="text-[13.5px] md:text-[12px] leading-[1.5] md:leading-normal text-ink-muted md:text-ink-faint truncate">{nextPlace.address.split(',')[0]}</span>}
                    </div>
                  )}
                  {nextLegMin != null ? (
                    <p className={cn('text-[13.5px] md:text-[12.5px] leading-[1.5] md:leading-normal text-ink-muted mt-1.5', nextIsGpsAnchor && firstLeg.isApprox && 'italic')}>
                      {nextLegMin} min {MODE_VERB[nextLegMode]}{nextIsGpsAnchor && ' desde tu posición'}
                    </p>
                  ) : nextIsGpsAnchor && !gps.enabled ? (
                    <span
                      role="button"
                      tabIndex={0}
                      onClick={e => { e.stopPropagation(); toggleLiveGps() }}
                      onKeyDown={e => { if (e.key === 'Enter') { e.stopPropagation(); toggleLiveGps() } }}
                      className="inline-block text-[13.5px] md:text-[12.5px] text-ink-muted underline underline-offset-2 hover:text-ink transition-colors mt-1.5"
                    >
                      Activa la ubicación para ver el trayecto
                    </span>
                  ) : nextIsGpsAnchor ? (
                    <p className="text-[13.5px] md:text-[12.5px] text-ink-faint mt-1.5">Calculando trayecto…</p>
                  ) : null}
                </div>
                {(() => {
                  const eta = arrivalOf(nextPlace)
                  return eta != null ? (
                    <div className="text-right flex-shrink-0">
                      <p className="text-xl font-bold text-brand-400 tabular-nums leading-none">{fmtHM(eta)}</p>
                      <p className="text-[10px] text-ink-faint mt-0.5">llegada</p>
                    </div>
                  ) : null
                })()}
              </div>
              {/* F5 — línea/sentido/paradas/tarifa del tramo hacia "Siguiente",
                  guardados en el dispositivo (segmentRoutes). */}
              {nextFirstTransit && (
                <div className="mt-3 pt-3 border-t border-ink/[0.08] flex items-center gap-2">
                  {(() => {
                    const Icon = TRAVEL_MODE_CONFIG.find(c => c.id === nextLegMode)?.icon
                    return Icon ? <Icon size={13} className="text-ink-faint flex-shrink-0" /> : null
                  })()}
                  <p className="flex-1 min-w-0 text-[13px] text-ink-muted truncate">
                    {nextFirstTransit.line || nextFirstTransit.lineName}
                    {nextFirstTransit.headsign && ` hacia ${nextFirstTransit.headsign}`}
                    {nextFirstTransit.numStops > 0 && ` · ${nextFirstTransit.numStops} ${nextFirstTransit.numStops === 1 ? 'parada' : 'paradas'}`}
                    {nextRoute?.fare && ` · ${fmtFare(nextRoute.fare, tripCurrency, null)}`}
                  </p>
                  {!online && (
                    <span className="inline-flex items-center gap-1 flex-shrink-0 text-[10.5px] font-semibold text-ink-faint px-2 py-0.5 rounded-full bg-ink/[0.06]">
                      <WifiOff size={10} />
                      guardado · sin conexión
                    </span>
                  )}
                </div>
              )}
            </button>
          )}

          {nextPlace && laterPlace && laterLegMin != null && (
            <div className="pl-4 flex items-center gap-1.5 text-[11px] text-ink-faint/70">
              {(() => {
                const Icon = TRAVEL_MODE_CONFIG.find(c => c.id === laterLegMode)?.icon
                return Icon ? <Icon size={11} /> : null
              })()}
              <span>{laterLegMin} min {MODE_VERB[laterLegMode]}</span>
            </div>
          )}

          {laterPlace && (
            <button
              type="button"
              onClick={() => onPlaceFocus?.(laterPlace)}
              className="tap w-full text-left bg-surface-subtle rounded-2xl border border-ink/[0.06] px-4 py-3"
            >
              <div className="flex items-center gap-3">
                <span className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold text-white flex-shrink-0 tabular-nums bg-[#A8A29E]">
                  {places.findIndex(p => p.id === laterPlace.id) + 1}
                </span>
                <p className="flex-1 min-w-0 text-[15px] md:text-[13.5px] font-semibold md:font-medium text-ink-muted truncate">{laterPlace.title}</p>
                {(() => {
                  const eta = arrivalOf(laterPlace)
                  return eta != null ? <span className="text-[13.5px] md:text-[12px] leading-[1.5] md:leading-normal text-ink-muted md:text-ink-faint tabular-nums flex-shrink-0">~{fmtHM(eta)} aprox.</span> : null
                })()}
              </div>
            </button>
          )}
        </>
      )}

      {/* ── Plan de hoy (lista completa) ─────────────────────────────── */}
      {places.length > 0 && (
        <div className="bg-surface rounded-2xl border border-ink/[0.06] shadow-card p-4 space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-widest text-ink-faint px-1 pb-1">Plan de hoy</p>
          {places.map((p, i) => {
            const done = visited.has(p.id)
            const isHighlighted = highlightId === p.id
            return (
              <div
                key={p.id}
                className={cn('flex items-center gap-2.5 px-2 py-1.5 rounded-xl', isHighlighted && 'bg-surface-subtle')}
              >
                <span
                  className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold text-white flex-shrink-0 tabular-nums"
                  style={{ background: done ? '#A8A29E' : dayColor }}
                >
                  {i + 1}
                </span>
                <button
                  onClick={() => onPlaceFocus?.(p)}
                  className={cn('flex-1 min-w-0 text-left text-[15px] md:text-[13.5px] font-semibold md:font-medium truncate transition-colors', done ? 'line-through text-ink-faint' : 'text-ink hover:text-brand-400')}
                >
                  {p.title}
                </button>
                {p.start_time && (
                  <span className="text-[13px] md:text-[11px] text-ink-muted md:text-ink-faint tabular-nums flex-shrink-0">{p.start_time.slice(0, 5)}</span>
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

      {/* ── Acciones fijas: ir al hotel / cómo llegar a la siguiente ──── */}
      {((stayTonight && navUrl(stayTonight)) || (nextPlace && navUrl(nextPlace))) && (
        <div className="flex gap-2">
          {stayTonight && navUrl(stayTonight) && (
            <a
              href={navUrl(stayTonight)!}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => track('today_navigate_hotel')}
              className="tap flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-brand-400/10 text-brand-500 text-sm font-semibold hover:bg-brand-400/15 transition-colors"
            >
              <BedDouble size={15} />
              Ir al hotel
            </a>
          )}
          {nextPlace && navUrl(nextPlace) && (
            <a
              href={navUrl(nextPlace)!}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => track('today_navigate')}
              className="tap flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-brand-400 text-white text-sm font-semibold hover:bg-brand-500 transition-colors"
            >
              <Navigation size={15} />
              Cómo llegar
            </a>
          )}
        </div>
      )}
    </div>
  )
}
