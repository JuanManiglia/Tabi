import { useEffect, useMemo, useRef, useState } from 'react'
import { Modal, Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native'
import MapView, { Marker, Polyline } from 'react-native-maps'
import * as Location from 'expo-location'
import { Image } from 'expo-image'
import { photoSource } from '../../../data/photos'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { font, useTheme } from '../../../theme'
import { DayStrip, TabBar, Tap } from '../../../ui'
import { DARK_MAP } from '../../../ui/mapStyle'
import { GuideChip } from '../../../ui/GuideChip'
import { RainPanel, RainUndoBar } from '../../../ui/RainPanel'
import { setRainPreview, useRainPlan } from '../../../data/rainPlan'
import { DEMO_TRIP_ID } from '../../../data/demo'
import { refresh, useTrip } from '../../../data/tripStore'
import { subscribeTrip } from '../../../data/remote'
import { useSession } from '../../../data/auth'
import { getUi, setUi } from '../../../data/uiState'
import { pad2, pickDayIndex, routeOfDay, selectDays, stopsOfDay, toStop, withVias } from '../../../data/places'
import { boxFromCorners, boxTooBig, dedupePois, detourMin, distanceToPathM, insertionIndex, placeLabels, toScreen, visiblePois } from '@/lib/places/nearby'
import type { Poi, PoiGroup } from '@/lib/places/nearby'
import { loadNearby } from '../../../data/nearby'
import { prefetchCards, useCard } from '../../../data/cards'
import { loadPoiPhoto, resolvePlace } from '../../../data/poiPhoto'
import type { PoiPhoto } from '../../../data/poiPhoto'
import { PoiFilters, PoiMarker, PoiTag, PointCard } from '../../../ui/map/NearbyUi'
import { ViaSheet } from '../../../ui/map/ViaSheet'
import { addPoint, enrichStop, pointOf } from '../../../ui/map/addPoint'
import { removeFromRoute } from '../../../ui/map/viaActions'
import { inheritModes, legBetween, useDayPlan } from '../../../data/dayPlan'
import { useLegPaths, useLegTimes } from '../../../data/routes'
import type { LegRequest } from '../../../data/routes'
import { legMode } from '@/lib/itinerary/dayPlan'
import { isTransitLeg } from '@/lib/maps/legTimes'
import { fmtHM, parseHM } from '@/lib/trips/schedule'
import { isOpenAt } from '@/lib/places/card'
import { useTripDocs } from '../../../data/docs'

const GAP = 8

const hasPoint = (s: { lat: number | null; lng: number | null }) => s.lat != null && s.lng != null
// El hotel o el punto elegido como extremo de un tramo: sin modo puesto a mano.
const nodeOf = (p: { lat: number; lng: number }) => ({ lat: p.lat, lng: p.lng, nextMode: null, googlePlaceId: null })
const latLng = (p: { lat: number; lng: number }) => ({ latitude: p.lat, longitude: p.lng })

export default function Mapa() {
  const t = useTheme()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const win = useWindowDimensions()
  const { tripId } = useLocalSearchParams<{ tripId: string }>()
  const isDemo = tripId === DEMO_TRIP_ID
  const { session } = useSession()
  const { view, dead } = useTrip(tripId)
  // Día y parada enfocada se recuerdan por viaje (ver data/uiState).
  const [dayId, setDayId] = useState<string | null>(() => getUi(tripId).dayId)
  const [selectedId, setSelectedId] = useState<string | null>(() => getUi(tripId).mapStopId)
  const [located, setLocated] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const map = useRef<MapView>(null)
  const cards = useRef<React.ComponentRef<typeof ScrollView>>(null)

  useEffect(() => {
    if (isDemo) return
    void refresh(tripId)
    return subscribeTrip(tripId)
  }, [tripId, isDemo])

  const days = selectDays(view)
  const asked = dayId ? days.findIndex(d => d.id === dayId) : -1
  const dayIdx = Math.min(Math.max(asked >= 0 ? asked : pickDayIndex(days), 0), Math.max(days.length - 1, 0))
  const day = days[dayIdx]
  const { docs } = useTripDocs(tripId, !isDemo)
  // Misma hora que en Hoy: la fija o la calculada.
  const rawStops = stopsOfDay(view, day?.id ?? null)
  const dayPlan = useDayPlan(day, rawStops, docs?.bookings ?? [], !isDemo)
  const stops = dayPlan.places
  // Lluvia del día: las paradas que se mojan se marcan y las salidas se abren desde aquí.
  const rainPlan = useRainPlan({ tripId, isDemo, day, days, view, places: stops, rawPlaces: rawStops, docs, stay: Object.fromEntries(Object.entries(dayPlan.rows).map(([id, r]) => [id, r.stayMin])) })
  const [rainOpen, setRainOpen] = useState(false)
  // Vista previa de una propuesta: se alterna entre el día como está y como quedaría.
  const previewing = rainPlan.preview != null && rainPlan.proposal != null
  const [showProposal, setShowProposal] = useState(true)
  const proposed = previewing && showProposal
  const shown = proposed && rainPlan.proposal ? rainPlan.proposal : stops
  const wetIds = new Set(proposed ? rainPlan.proposalWet : rainPlan.rainyStops.map(s => s.id))
  const rainCount = rainPlan.rainyStops.length
  const endPreview = () => {
    setRainPreview(tripId, null)
    setShowProposal(true)
  }
  const applyPreview = () => {
    if (rainPlan.preview === 'swap') rainPlan.applySwap()
    else rainPlan.applyReplan()
    setShowProposal(true)
  }
  // Puntos de guía del día que se ve (o del que propone el cambio por lluvia).
  const shownDayId = proposed && rainPlan.preview === 'swap' && rainPlan.swapDay ? rainPlan.swapDay.id : day?.id ?? null
  const dayRoute = routeOfDay(view, shownDayId)
  const vias = dayRoute.filter((s): s is typeof s & { lat: number; lng: number } => s.via && s.lat != null && s.lng != null)
  // El recorrido que se dibuja: las paradas tal como se enseñan, con los puntos de guía en su hueco.
  const drawn = inheritModes(withVias(shown, dayRoute)).filter(hasPoint)
  const path = drawn.map(pointOf).filter((p): p is NonNullable<typeof p> => p != null)

  // «Qué hay cerca»: puntos de OpenStreetMap de la zona visible, y el elegido.
  const [pois, setPois] = useState<Poi[] | null>(null)
  const [poiGroup, setPoiGroup] = useState<PoiGroup | null>(null)
  const [picked, setPicked] = useState<Poi | null>(null)
  const [loadingPois, setLoadingPois] = useState(false)
  const [cardH, setCardH] = useState(118)
  const [added, setAdded] = useState<{ id: string; name: string; via: boolean } | null>(null)
  const [viaId, setViaId] = useState<string | null>(null)
  const myVias = useRef<string[]>([])
  // Al añadir o deshacer desde el mapa no se reencuadra: se sigue mirando la misma zona.
  const keepFrame = useRef(false)
  const liveView = useRef(view)
  useEffect(() => { liveView.current = view })
  // Lo que ya está en el viaje no se ofrece.
  const nearbyShown = useMemo(() => (pois ? visiblePois(dedupePois(pois, view.places.map(toStop)), poiGroup) : []), [pois, view.places, poiGroup])
  // Región visible y ancho del mapa: para saber dónde caben los nombres.
  const [region, setRegion] = useState<{ latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number } | null>(null)
  const [mapW, setMapW] = useState(0)
  // Foto del punto elegido; mientras no haya resultado suyo, se está buscando.
  const [shot, setShot] = useState<{ id: string; photo: PoiPhoto | null } | null>(null)
  useEffect(() => {
    if (!picked) return
    let alive = true
    void loadPoiPhoto(picked).then(photo => { if (alive) setShot({ id: picked.id, photo }) })
    return () => {
      alive = false
      setShot(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked?.id])
  // Ficha de Google del punto elegido: se carga sola al tocarlo. `done`: ya no hay nada más que esperar.
  const withCard = !isDemo && session != null
  const [place, setPlace] = useState<{ id: string; placeId: string | null; done: boolean } | null>(null)
  useEffect(() => {
    if (!picked || !withCard) return
    const id = picked.id
    let alive = true
    void (async () => {
      const res = await resolvePlace(picked)
      if (!alive) return
      if (!res.ok) {
        setPlace({ id, placeId: null, done: true })
        if (res.reason === 'límite') setNotice('LÍMITE DE BÚSQUEDAS ALCANZADO: PRUEBA MÁS TARDE')
        if (res.reason === 'sin red') setNotice('SIN CONEXIÓN: NO SE PUEDE CARGAR LA FICHA')
        return
      }
      setPlace({ id, placeId: res.placeId, done: false })
      await prefetchCards([res.placeId])
      if (alive) setPlace({ id, placeId: res.placeId, done: true })
    })()
    return () => {
      alive = false
      setPlace(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked?.id, withCard])
  const found = picked && place?.id === picked.id ? place : null
  const card = useCard(found?.placeId ?? null)
  const exists = (id: string) => liveView.current.places.some(p => p.id === id)

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 6000)
    return () => clearTimeout(timer)
  }, [notice])
  useEffect(() => {
    if (!added) return
    const timer = setTimeout(() => setAdded(null), 8000)
    return () => clearTimeout(timer)
  }, [added])
  // El servidor rechaza un punto de guía si le falta la migración 065: se avisa.
  useEffect(() => {
    if (!dead.some(d => myVias.current.indexOf(d.op.rowId) >= 0)) return
    myVias.current = []
    setAdded(null)
    setNotice('NO SE PUDO GUARDAR EL PUNTO DE GUÍA')
  }, [dead])

  const searchNearby = async () => {
    if (loadingPois) return
    setLoadingPois(true)
    setNotice(null)
    try {
      const bounds = await map.current?.getMapBoundaries()
      if (!bounds) return
      // Por si el mapa aún no ha avisado de su región.
      const { northEast: ne, southWest: sw } = bounds
      setRegion({ latitude: (ne.latitude + sw.latitude) / 2, longitude: (ne.longitude + sw.longitude) / 2, latitudeDelta: ne.latitude - sw.latitude, longitudeDelta: ne.longitude - sw.longitude })
      const box = boxFromCorners(bounds.northEast, bounds.southWest)
      if (boxTooBig(box)) {
        setNotice('ACERCA EL MAPA PARA VER QUÉ HAY CERCA')
        return
      }
      const res = await loadNearby(box)
      if (!res.ok) {
        setNotice(res.reason === 'sin red' ? 'SIN CONEXIÓN: NO SE PUEDE VER QUÉ HAY CERCA' : 'No se han podido cargar. Prueba en un momento.')
        return
      }
      setPois(res.pois)
      setPicked(null)
      if (res.pois.length === 0) setNotice('NO HAY PUNTOS EN ESTA ZONA')
    } catch {
      setNotice('No se han podido cargar. Prueba en un momento.')
    } finally {
      setLoadingPois(false)
    }
  }

  const add = (kind: 'stop' | 'via') => {
    if (!day || !picked) return
    keepFrame.current = kind === 'stop'
    const id = addPoint({
      tripId, dayId: day.id, poi: picked, kind, route: routeOfDay(view, day.id),
      ends: { start: dayPlan.base.start, end: dayPlan.base.end },
      userId: session?.user.id ?? null,
    })
    if (kind === 'via') myVias.current.push(id)
    else if (session) void enrichStop(tripId, id, picked, () => exists(id))
    setAdded({ id, name: picked.name, via: kind === 'via' })
    setPicked(null)
  }
  const undoAdd = () => {
    if (!added) return
    keepFrame.current = !added.via
    removeFromRoute(tripId, added.id)
    setAdded(null)
  }

  // Solo las paradas con coordenadas se pueden pintar; se conserva su número en el día.
  const geo = shown
    .map((s, i) => ({ s, n: i + 1 }))
    .filter((x): x is { s: typeof x.s & { lat: number; lng: number }; n: number } => x.s.lat != null && x.s.lng != null)
  const missing = shown.length - geo.length
  // El hotel de las reservas: de dónde sale la ruta y adónde vuelve (una sola marca si es el mismo).
  const base = geo.length > 0 && !(proposed && rainPlan.preview === 'swap') ? dayPlan.base : { start: null, end: null }
  const hotels = [base.start, base.end].filter((h, i, all): h is NonNullable<typeof h> => h != null && all.findIndex(o => o != null && o.lat === h.lat && o.lng === h.lng) === i)
  const next = shown.find(s => !s.visited)
  const selected = geo.find(x => x.s.id === selectedId) ?? geo.find(x => x.s === next) ?? geo[0] ?? null
  const cardW = Math.min(win.width - 72, 340)

  // El recorrido tramo a tramo: hotel de salida, paradas y puntos de guía, hotel de vuelta.
  const nodes = [...(base.start ? [nodeOf(base.start)] : []), ...drawn, ...(base.end ? [nodeOf(base.end)] : [])]
  const segments = nodes.slice(1).map((b, i) => ({ from: nodes[i], to: b, leg: legBetween(nodes[i], b) }))

  // Desvío si el punto elegido entrara en el día: tramos A→P y P→B donde lo pondría «añadir».
  let detour: { toP: LegRequest | null; fromP: LegRequest | null; direct: LegRequest | null; leaveMin: number | null } | null = null
  if (picked && withCard && !previewing && day) {
    const route = inheritModes(routeOfDay(view, day.id))
    const at = insertionIndex(picked, route.map(pointOf), { start: dayPlan.base.start, end: dayPlan.base.end })
    const before = route.slice(0, at).filter(hasPoint)
    const prev = before[before.length - 1]
    const a = prev ?? (dayPlan.base.start ? nodeOf(dayPlan.base.start) : null)
    const next = route.slice(at).filter(hasPoint)[0] ?? (dayPlan.base.end ? nodeOf(dayPlan.base.end) : null)
    const p = nodeOf(picked)
    const mode = a ? legMode(a, next ?? p) : next ? legMode(p, next) : null
    if (route.some(hasPoint) && mode) {
      // A una parada que se añade cerca se va andando.
      const own = isTransitLeg(mode) ? 'WALKING' : mode
      // Hora de salida de A: la del hotel, o la de la parada más lo que se está en ella.
      const row = prev ? dayPlan.rows[prev.id] : null
      const arrived = parseHM(prev ? row?.time : dayPlan.base.start?.time)
      detour = {
        toP: a ? legBetween(a, p, own) : null,
        fromP: next ? legBetween(p, next, own) : null,
        direct: a && next ? legBetween(a, next) : null,
        leaveMin: a && arrived != null ? arrived + (row?.stayMin ?? 0) : null,
      }
    }
  }
  const detourLegs = [detour?.toP, detour?.fromP].filter((l): l is LegRequest => l != null)
  const paths = useLegPaths([...segments.map(s => s.leg).filter((l): l is LegRequest => l != null), ...detourLegs], withCard)
  const times = useLegTimes(detour?.direct ? [...detourLegs, detour.direct] : detourLegs, withCard)
  let pickedFit: { detourMin: number | null; arriveAt: string | null; openThen: boolean | null } | null = null
  if (detour) {
    const minutes = (l: LegRequest | null) => (l ? times[l.key] : null)
    const toP = minutes(detour.toP)
    const fromP = minutes(detour.fromP)
    // En un extremo del día solo hay un tramo y ese es el desvío.
    const extra = detour.toP && detour.fromP ? detourMin(toP, fromP, minutes(detour.direct)) : (detour.toP ? toP : fromP) ?? null
    const arrive = detour.leaveMin != null && toP != null ? detour.leaveMin + toP : null
    // Pasada la medianoche cuenta el horario del día siguiente.
    const openThen = arrive != null && card && day?.date ? isOpenAt(card, (new Date(`${day.date}T12:00:00`).getDay() + Math.floor(arrive / 1440)) % 7, arrive % 1440) : null
    pickedFit = { detourMin: extra, arriveAt: arrive != null ? fmtHM(arrive) : null, openThen }
  }
  const routeColor = t.isDark ? '#9DA1A6' : '#5C6166'

  const picture = picked && shot?.id === picked.id ? shot : null
  const photoState = !picture ? 'loading' : picture.photo ? 'ready' : 'none'

  // Marcas de paradas y hotel (y el icono del mapa elegido): los nombres no las pisan.
  const blocks = [
    ...geo.map(x => ({ lat: x.s.lat, lng: x.s.lng })),
    ...hotels.map(h => ({ lat: h.lat, lng: h.lng })),
    ...(picked && picked.group == null ? [{ lat: picked.lat, lng: picked.lng }] : []),
  ]
  const blocksKey = blocks.map(b => `${b.lat},${b.lng}`).join(';')
  const labels = useMemo((): Record<string, 'right' | 'left'> => {
    if (!region || !mapW || !(region.longitudeDelta > 0) || !(region.latitudeDelta > 0)) return {}
    // El alto de la zona visible sale de la escala horizontal (Mercator): así no
    // dependen los cálculos de los márgenes del mapa.
    const size = { width: mapW, height: mapW * region.latitudeDelta / (region.longitudeDelta * Math.cos(region.latitude * Math.PI / 180)) }
    const ordered = picked ? [...nearbyShown.filter(p => p.id === picked.id), ...nearbyShown.filter(p => p.id !== picked.id)] : nearbyShown
    return placeLabels(
      ordered.map(p => ({ id: p.id, name: p.name, ...toScreen(p, region, size) })),
      {
        ...size,
        obstacles: blocks.map(b => {
          const at = toScreen(b, region, size)
          return { x: at.x - 13, y: at.y - 13, w: 26, h: 26 }
        }),
      },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nearbyShown, picked?.id, region, mapW, blocksKey])

  const fit = () => {
    const all = [...path, ...hotels]
    if (all.length === 0) return
    if (all.length === 1) {
      map.current?.animateToRegion({ latitude: all[0].lat, longitude: all[0].lng, latitudeDelta: 0.012, longitudeDelta: 0.012 }, 350)
      return
    }
    map.current?.fitToCoordinates(all.map(p => ({ latitude: p.lat, longitude: p.lng })), {
      edgePadding: { top: 60, right: 50, bottom: 60, left: 50 }, animated: true,
    })
  }

  // Encuadre: si se volvió con una parada enfocada, se retoma ahí (mapa y
  // tarjeta); si no, se muestran todas las del día.
  const frame = () => {
    const i = selectedId ? geo.findIndex(x => x.s.id === selectedId) : -1
    if (i < 0) return fit()
    map.current?.animateToRegion({ latitude: geo[i].s.lat, longitude: geo[i].s.lng, latitudeDelta: 0.008, longitudeDelta: 0.008 }, 0)
    cards.current?.scrollTo({ x: i * (cardW + GAP), animated: false })
  }
  const geoKey = geo.map(x => x.s.id).join(',')
  useEffect(() => {
    if (keepFrame.current) {
      keepFrame.current = false
      return
    }
    const id = setTimeout(frame, 250)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day?.id, geoKey])

  const focus = (id: string, scrollCard: boolean) => {
    const i = geo.findIndex(x => x.s.id === id)
    if (i < 0) return
    setSelectedId(id)
    setUi(tripId, { mapStopId: id })
    map.current?.animateToRegion({ latitude: geo[i].s.lat, longitude: geo[i].s.lng, latitudeDelta: 0.008, longitudeDelta: 0.008 }, 350)
    if (scrollCard) cards.current?.scrollTo({ x: i * (cardW + GAP), animated: true })
  }

  const selectDay = (i: number) => {
    const id = days[i]?.id ?? null
    setDayId(id)
    setSelectedId(null)
    setPicked(null)
    setAdded(null)
    setUi(tripId, { dayId: id, hoyY: 0, mapStopId: null })
    cards.current?.scrollTo({ x: 0, animated: false })
  }

  const locate = async () => {
    try {
      const perm = await Location.requestForegroundPermissionsAsync()
      if (perm.status !== 'granted') {
        setNotice('SIN PERMISO DE UBICACIÓN')
        return
      }
      setLocated(true)
      setNotice(null)
      const pos = await Location.getLastKnownPositionAsync() ?? await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
      map.current?.animateToRegion({ latitude: pos.coords.latitude, longitude: pos.coords.longitude, latitudeDelta: 0.01, longitudeDelta: 0.01 }, 400)
    } catch {
      setNotice('NO SE PUDO OBTENER LA UBICACIÓN')
    }
  }

  const openLugar = (id: string) => router.push({ pathname: '/viaje/[tripId]/lugar', params: { tripId, id } })
  const goBack = () => router.replace(session ? '/viajes' : '/login')
  const first = geo[0]?.s
  const topH = insets.top + (days.length > 1 ? 122 : 56)
  const bottomH = picked ? cardH : geo.length > 0 ? 118 : 0
  // Las fichas de filtro ocupan una franja bajo la cabecera.
  const overTop = topH + (pois ? 52 : 12)

  const square = (label: string, a11y: string, onPress: () => void, active?: boolean) => (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y} onPress={onPress} style={{ width: 46, height: 46, backgroundColor: active ? t.accent : t.bg, borderWidth: 1, borderColor: active ? t.accent : t.line, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: font.mono600, fontSize: 16, color: active ? t.onAccent : t.fg }}>{label}</Text>
    </Pressable>
  )

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={{ flex: 1 }}>
        <MapView
          ref={map}
          style={{ flex: 1 }}
          onLayout={e => setMapW(e.nativeEvent.layout.width)}
          onRegionChangeComplete={r => setRegion(r)}
          customMapStyle={t.isDark ? DARK_MAP : []}
          userInterfaceStyle={t.isDark ? 'dark' : 'light'}
          showsUserLocation={located}
          showsMyLocationButton={false}
          showsCompass={false}
          toolbarEnabled={false}
          mapPadding={{ top: topH, right: 0, bottom: bottomH, left: 0 }}
          onMapReady={frame}
          // Solo el mapa de Google avisa al tocar uno de sus iconos.
          onPoiClick={Platform.OS === 'android' ? e => {
            const { coordinate, name, placeId } = e.nativeEvent
            const [first, second] = name.split('\n')
            setPicked({ id: `map/${placeId}`, name: first.trim(), nameJa: second?.trim() || null, lat: coordinate.latitude, lng: coordinate.longitude, group: null, label: 'LUGAR DEL MAPA', category: 'custom', cuisine: null, hours: null, commonsFile: null, wikidata: null })
          } : undefined}
          initialRegion={first
            ? { latitude: first.lat, longitude: first.lng, latitudeDelta: 0.05, longitudeDelta: 0.05 }
            : { latitude: 36.2, longitude: 138.2, latitudeDelta: 12, longitudeDelta: 12 }}
        >
          {/* Continua: trazado real. Discontinua: recta. De puntos: en tren o bus, sin trazado. */}
          {segments.map(({ from, to, leg }, i) => {
            const real = leg ? paths[leg.key] : undefined
            const style = real ? 'real' : withCard && leg && isTransitLeg(leg.mode) ? 'transit' : 'straight'
            return (
              // El tipo va en la clave: Android no quita el punteado a una línea ya pintada.
              <Polyline
                key={`leg-${i}-${style}`}
                coordinates={real ? real.map(latLng) : [latLng({ lat: from.lat!, lng: from.lng! }), latLng({ lat: to.lat!, lng: to.lng! })]}
                strokeColor={routeColor}
                strokeWidth={2}
                lineDashPattern={style === 'real' ? undefined : style === 'transit' ? [2, 8] : [8, 6]}
              />
            )
          })}
          {/* Cómo se desviaría el día con el punto elegido */}
          {detourLegs.map((leg, i) => (
            <Polyline key={`detour-${i}-${leg.key}`} coordinates={(paths[leg.key] ?? [leg.from, leg.to]).map(latLng)} strokeColor={t.accent} strokeWidth={3} lineDashPattern={[8, 6]} zIndex={1} />
          ))}
          {hotels.map(h => (
            <Marker key={`hotel-${h.lat},${h.lng}`} coordinate={{ latitude: h.lat, longitude: h.lng }} anchor={{ x: 0.5, y: 0.5 }} zIndex={0} accessibilityLabel={`Hotel: ${h.title}`}>
              <View style={{ width: 26, height: 26, backgroundColor: '#F2F0EA', borderWidth: 2, borderColor: '#0F1012', alignItems: 'center', justifyContent: 'center' }}>
                <Text allowFontScaling={false} style={{ fontSize: 12, fontWeight: '700', color: '#0F1012', includeFontPadding: false }}>H</Text>
              </View>
            </Marker>
          ))}
          {vias.map(v => (
            <Marker key={`via-${v.id}`} coordinate={{ latitude: v.lat, longitude: v.lng }} anchor={{ x: 0.5, y: 0.5 }} zIndex={1} onPress={() => setViaId(v.id)} accessibilityLabel={`Punto de guía: ${v.title}`}>
              <View collapsable={false} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ width: 12, height: 12, backgroundColor: '#0F1012', borderWidth: 2, borderColor: t.accent, transform: [{ rotate: '45deg' }] }} />
              </View>
            </Marker>
          ))}
          {nearbyShown.map(p => <PoiMarker key={`poi-${p.id}`} poi={p} on={picked?.id === p.id} onPress={() => setPicked(p)} />)}
          {/* El nombre va en su propia marca; el lector de pantalla ya lee la del cuadrado. */}
          {nearbyShown.map(p => {
            const side = labels[p.id]
            if (!side) return null
            return (
              <Marker key={`tag-${p.id}-${side}`} coordinate={{ latitude: p.lat, longitude: p.lng }} anchor={{ x: side === 'right' ? 0 : 1, y: 0.5 }} zIndex={picked?.id === p.id ? 4 : 0} onPress={() => setPicked(p)} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <PoiTag name={p.name} side={side} />
              </Marker>
            )
          })}
          {/* Un icono del mapa tocado directamente no tiene marca propia: se pone una */}
          {picked && picked.group == null ? (
            <Marker key={picked.id} coordinate={{ latitude: picked.lat, longitude: picked.lng }} anchor={{ x: 0.5, y: 0.5 }} zIndex={4} accessibilityLabel={picked.name}>
              <View style={{ width: 16, height: 16, backgroundColor: '#F2F0EA', borderWidth: 2, borderColor: '#0F1012' }} />
            </Marker>
          ) : null}
          {geo.map(({ s, n }) => {
            const isSel = selected?.s.id === s.id
            const isNext = s === next
            // Pendientes en oscuro con borde; solo la siguiente y las hechas llevan color.
            const bg = s.visited ? t.ok : isNext ? t.accent : '#0F1012'
            // Sobre el verde va el color de fondo del tema: en claro el verde es oscuro.
            const fg = s.visited ? t.bg : isNext ? '#0F1012' : '#F2F0EA'
            // Bajo la lluvia: borde ámbar, sin perder el color de siguiente o pendiente.
            const isWet = wetIds.has(s.id)
            const edge = isWet ? t.warn : s.visited || isNext ? '#0F1012' : '#F2F0EA'
            const size = isSel ? 38 : 30
            return (
              // Sin tracksViewChanges={false}: con él, algunos marcadores se
              // capturaban antes de pintar el número y salían vacíos.
              <Marker
                key={s.id}
                coordinate={{ latitude: s.lat, longitude: s.lng }}
                anchor={{ x: 0.5, y: 0.5 }}
                zIndex={isSel ? 3 : isNext ? 2 : 1}
                onPress={() => focus(s.id, true)}
                accessibilityLabel={`Parada ${n}: ${s.title}${isWet ? '. Coincide con la lluvia' : ''}`}
              >
                <View style={{ width: size, height: size, backgroundColor: bg, borderWidth: isSel || isWet ? 3 : 2, borderColor: edge, alignItems: 'center', justifyContent: 'center' }}>
                  <Text allowFontScaling={false} style={{ fontSize: isSel ? 15 : 12, fontWeight: '700', color: fg, includeFontPadding: false }}>{n}</Text>
                </View>
              </Marker>
            )
          })}
        </MapView>

        {/* Cabecera sobre el mapa */}
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, paddingTop: insets.top + 6, paddingBottom: 10, backgroundColor: t.bg, borderBottomWidth: 1, borderBottomColor: t.line, gap: 4 }}>
          <View style={{ paddingHorizontal: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Pressable accessibilityRole="button" onPress={goBack} style={{ minHeight: 44, justifyContent: 'center' }}>
              <Text style={{ fontFamily: font.mono600, fontSize: 13, color: t.fg, letterSpacing: 0.52 }}>← VIAJES</Text>
            </Pressable>
            <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: font.mono600, fontSize: 11, color: missing > 0 ? t.warn : t.dim, letterSpacing: 0.66 }}>
              {geo.length === 0 ? 'SIN PARADAS EN EL MAPA' : missing > 0 ? `${missing} SIN UBICACIÓN` : `${pad2(geo.length)} PARADAS`}
            </Text>
          </View>
          {days.length > 1 ? <DayStrip days={days} index={dayIdx} onSelect={selectDay} /> : null}
        </View>

        {/* Controles */}
        <View style={{ position: 'absolute', right: 14, top: overTop, gap: 8 }}>
          {square('◎', 'Mi posición', () => { void locate() }, located)}
          {geo.length > 0 ? square('▣', 'Ver todas las paradas', fit) : null}
          {pois ? square('×', 'Ocultar los puntos cercanos', () => { setPois(null); setPicked(null) }) : null}
        </View>

        {pois ? (
          <View style={{ position: 'absolute', left: 0, right: 0, top: topH + 4 }}>
            <PoiFilters value={poiGroup} onChange={g => { setPoiGroup(g); setPicked(null) }} />
          </View>
        ) : null}

        {notice ? (
          <View accessibilityLiveRegion="polite" style={{ position: 'absolute', left: 20, right: 74, top: overTop, backgroundColor: t.warnBg, paddingHorizontal: 12, paddingVertical: 9 }}>
            <Text style={{ fontFamily: font.mono, fontSize: 11, color: t.warnText, letterSpacing: 0.44 }}>{notice}</Text>
          </View>
        ) : (
          <View pointerEvents="box-none" style={{ position: 'absolute', left: 20, right: 74, top: overTop, gap: 8, alignItems: 'flex-start' }}>
            {rainPlan.undo ? <View style={{ alignSelf: 'stretch' }}><RainUndoBar plan={rainPlan} /></View> : null}
            {previewing ? (
              <View style={{ alignSelf: 'stretch', backgroundColor: t.bg, borderWidth: 1.5, borderColor: t.warn, padding: 8, gap: 8 }}>
                <Text numberOfLines={1} style={{ fontFamily: font.mono600, fontSize: 10, color: t.dim, letterSpacing: 0.9 }}>
                  {rainPlan.preview === 'swap' && rainPlan.swapDay ? `PROPUESTA · CAMBIAR POR EL DÍA ${pad2(rainPlan.swapDay.number)}` : 'PROPUESTA · CAMBIAR EL ORDEN'}
                </Text>
                <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 6 }}>
                  {([[false, 'COMO ESTÁ'], [true, 'CON EL CAMBIO']] as const).map(([value, text]) => (
                    <Pressable key={text} accessibilityRole="radio" accessibilityState={{ selected: showProposal === value }} onPress={() => setShowProposal(value)} style={{ flex: 1, height: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: showProposal === value ? t.fg : t.panel }}>
                      <Text numberOfLines={1} style={{ fontFamily: font.mono600, fontSize: 11, color: showProposal === value ? t.bg : t.fg, letterSpacing: 0.7 }}>{text}</Text>
                    </Pressable>
                  ))}
                </View>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <Tap accessibilityRole="button" onPress={applyPreview} style={{ flex: 1.3, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: t.accent }}>
                    <Text style={{ fontFamily: font.cond700, fontSize: 15, color: t.onAccent, textTransform: 'uppercase', letterSpacing: 0.75 }}>Aplicar</Text>
                  </Tap>
                  <Tap accessibilityRole="button" onPress={endPreview} style={{ flex: 1, height: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: t.fg }}>
                    <Text style={{ fontFamily: font.cond700, fontSize: 15, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.75 }}>Salir</Text>
                  </Tap>
                </View>
              </View>
            ) : rainCount > 0 ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`${rainPlan.label ?? 'Lluvia'}. ${rainCount} paradas se mojan. Ver cómo evitarla`} onPress={() => setRainOpen(true)} style={{ height: 40, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: t.bg, borderWidth: 1.5, borderColor: t.warn }}>
                <Text style={{ fontFamily: font.mono600, fontSize: 12, color: t.fg, letterSpacing: 0.6 }}>{rainPlan.label ?? 'LLUVIA'}</Text>
                <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.warn, letterSpacing: 0.7 }}>{rainCount === 1 ? '1 PARADA' : `${rainCount} PARADAS`} →</Text>
              </Pressable>
            ) : null}
            <GuideChip tripId={tripId} enabled={!isDemo} />
          </View>
        )}

        {/* Tarjetas de las paradas: deslizar mueve el mapa */}
        {geo.length > 0 ? (
          <ScrollView
            ref={cards}
            horizontal
            // Tapadas por la tarjeta del punto: tampoco las lee el lector de pantalla.
            accessibilityElementsHidden={picked != null}
            importantForAccessibility={picked ? 'no-hide-descendants' : 'auto'}
            showsHorizontalScrollIndicator={false}
            snapToInterval={cardW + GAP}
            decelerationRate="fast"
            onMomentumScrollEnd={e => {
              const i = Math.min(Math.max(Math.round(e.nativeEvent.contentOffset.x / (cardW + GAP)), 0), geo.length - 1)
              if (geo[i].s.id !== selected?.s.id) focus(geo[i].s.id, false)
            }}
            style={{ position: 'absolute', left: 0, right: 0, bottom: 12, flexGrow: 0 }}
            contentContainerStyle={{ paddingHorizontal: 20, gap: GAP }}
          >
            {geo.map(({ s, n }) => {
              const isSel = selected?.s.id === s.id
              const isNext = s === next
              const tag = s.visited ? 'HECHO' : isNext ? 'SIGUIENTE' : s.tag ?? ''
              return (
                <Tap
                  key={s.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Parada ${n}. ${s.time}. ${s.title}. Abrir ficha`}
                  onPress={() => (isSel ? openLugar(s.id) : focus(s.id, true))}
                  style={{ width: cardW, height: 94, flexDirection: 'row', backgroundColor: t.bg, borderWidth: 1, borderColor: isSel ? t.fg : t.line, borderLeftWidth: 3, borderLeftColor: s.visited ? t.ok : isNext ? t.accent : t.line }}
                >
                  <View style={{ flex: 1, paddingHorizontal: 12, paddingVertical: 10, justifyContent: 'space-between' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={{ fontFamily: font.mono600, fontSize: 12, color: t.dim, letterSpacing: 0.6 }}>{pad2(n)}</Text>
                      <Text style={{ fontFamily: font.mono600, fontSize: 14, color: s.visited ? t.done : t.fg }}>{s.time}</Text>
                      {tag ? <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: font.mono600, fontSize: 10, letterSpacing: 0.7, color: s.visited ? t.ok : isNext ? t.accentText : t.dim }}>{tag}</Text> : null}
                    </View>
                    <Text numberOfLines={2} style={{ fontFamily: font.cond700, fontSize: 18, lineHeight: 20, color: s.visited ? t.done : t.fg, textTransform: 'uppercase', letterSpacing: 0.18 }}>{s.title}</Text>
                    <Text style={{ fontFamily: font.mono, fontSize: 10, color: isSel ? t.accentText : t.dim, letterSpacing: 0.7 }}>{isSel ? 'VER FICHA →' : 'VER EN EL MAPA'}</Text>
                  </View>
                  {s.photoUrl ? <Image source={photoSource(s.photoUrl, 250)} contentFit="cover" transition={150} style={{ width: 86, opacity: s.visited ? 0.5 : 1 }} accessible={false} /> : null}
                </Tap>
              )
            })}
          </ScrollView>
        ) : null}

        {pois && !picked ? (
          <View pointerEvents="none" style={{ position: 'absolute', left: 8, bottom: geo.length > 0 ? 112 : 10, paddingHorizontal: 6, paddingVertical: 2, backgroundColor: t.bg }}>
            <Text style={{ fontFamily: font.mono600, fontSize: 9, color: t.dim, letterSpacing: 0.7 }}>© OPENSTREETMAP</Text>
          </View>
        ) : null}

        {added && !picked ? (
          <View accessibilityLiveRegion="polite" style={{ position: 'absolute', left: 20, right: 20, bottom: geo.length > 0 ? 176 : 72, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 12, backgroundColor: t.bg, borderWidth: 1.5, borderColor: t.fg }}>
            <Text numberOfLines={1} style={{ flex: 1, fontFamily: font.mono600, fontSize: 11, color: t.fg, letterSpacing: 0.6 }}>{added.via ? 'PUNTO DE GUÍA' : 'PARADA'} · {added.name.toUpperCase()}</Text>
            <Pressable accessibilityRole="button" onPress={undoAdd} style={{ minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' }}>
              <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.accentText, letterSpacing: 0.8 }}>DESHACER</Text>
            </Pressable>
          </View>
        ) : null}

        {day && !previewing && !picked ? (
          <Tap accessibilityRole="button" accessibilityState={{ busy: loadingPois, disabled: loadingPois }} disabled={loadingPois} onPress={() => { void searchNearby() }} style={{ position: 'absolute', right: 14, bottom: geo.length > 0 ? 118 : 16, height: 48, paddingHorizontal: 16, justifyContent: 'center', backgroundColor: t.panel, borderWidth: 1.5, borderColor: t.fg }}>
            <Text style={{ fontFamily: font.cond700, fontSize: 15, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.6 }}>{loadingPois ? 'Buscando…' : 'Qué hay cerca'}</Text>
          </Tap>
        ) : null}

        {picked ? (
          <PointCard
            poi={picked}
            distanceM={distanceToPathM(picked, path)}
            fit={pickedFit}
            canAdd={day != null && !previewing}
            photo={picture?.photo ?? null}
            photoState={photoState}
            card={card}
            cardState={!withCard ? 'off' : card ? 'ready' : found?.done ? 'missing' : 'loading'}
            onAdd={add}
            onClose={() => setPicked(null)}
            onHeight={setCardH}
          />
        ) : null}
      </View>

      {viaId ? <ViaSheet tripId={tripId} viaId={viaId} onClose={() => setViaId(null)} /> : null}

      <TabBar active="mapa" bottom={insets.bottom} onPress={{
        hoy: () => router.replace({ pathname: '/viaje/[tripId]', params: { tripId } }),
        viaje: () => router.replace({ pathname: '/viaje/[tripId]/plan', params: { tripId } }),
        entradas: () => router.replace({ pathname: '/viaje/[tripId]/entradas', params: { tripId } }),
      }} />

      {rainOpen && day ? (
        <Modal visible transparent animationType="slide" onRequestClose={() => setRainOpen(false)} statusBarTranslucent>
          <View style={{ flex: 1, justifyContent: 'flex-end' }}>
            <Pressable accessibilityLabel="Cerrar" onPress={() => setRainOpen(false)} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)' }} />
            <View style={{ maxHeight: '85%', backgroundColor: t.panel }}>
              <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 8 }}>
                <RainPanel plan={rainPlan} day={day} stops={stops} startOpen onApplied={() => setRainOpen(false)} onPreview={option => { setShowProposal(true); setRainPreview(tripId, option); setRainOpen(false) }} />
              </ScrollView>
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  )
}
