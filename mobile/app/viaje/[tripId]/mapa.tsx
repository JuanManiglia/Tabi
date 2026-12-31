import { useEffect, useRef, useState } from 'react'
import { Modal, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native'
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
import { pad2, pickDayIndex, selectDays, stopsOfDay } from '../../../data/places'
import { useDayPlan } from '../../../data/dayPlan'
import { useTripDocs } from '../../../data/docs'

const GAP = 8

export default function Mapa() {
  const t = useTheme()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const win = useWindowDimensions()
  const { tripId } = useLocalSearchParams<{ tripId: string }>()
  const isDemo = tripId === DEMO_TRIP_ID
  const { session } = useSession()
  const { view } = useTrip(tripId)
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
  // Solo las paradas con coordenadas se pueden pintar; se conserva su número en el día.
  const geo = shown
    .map((s, i) => ({ s, n: i + 1 }))
    .filter((x): x is { s: typeof x.s & { lat: number; lng: number }; n: number } => x.s.lat != null && x.s.lng != null)
  const missing = shown.length - geo.length
  // El hotel de las reservas: de dónde sale la ruta y adónde vuelve (una sola marca si es el mismo).
  const base = geo.length > 0 ? dayPlan.base : { start: null, end: null }
  const hotels = [base.start, base.end].filter((h, i, all): h is NonNullable<typeof h> => h != null && all.findIndex(o => o != null && o.lat === h.lat && o.lng === h.lng) === i)
  const next = shown.find(s => !s.visited)
  const selected = geo.find(x => x.s.id === selectedId) ?? geo.find(x => x.s === next) ?? geo[0] ?? null
  const cardW = Math.min(win.width - 72, 340)

  const fit = () => {
    if (geo.length === 0) return
    if (geo.length === 1 && hotels.length === 0) {
      map.current?.animateToRegion({ latitude: geo[0].s.lat, longitude: geo[0].s.lng, latitudeDelta: 0.012, longitudeDelta: 0.012 }, 350)
      return
    }
    map.current?.fitToCoordinates([...geo.map(x => ({ latitude: x.s.lat, longitude: x.s.lng })), ...hotels.map(h => ({ latitude: h.lat, longitude: h.lng }))], {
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
  const bottomH = geo.length > 0 ? 118 : 0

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
          customMapStyle={t.isDark ? DARK_MAP : []}
          userInterfaceStyle={t.isDark ? 'dark' : 'light'}
          showsUserLocation={located}
          showsMyLocationButton={false}
          showsCompass={false}
          toolbarEnabled={false}
          mapPadding={{ top: topH, right: 0, bottom: bottomH, left: 0 }}
          onMapReady={frame}
          initialRegion={first
            ? { latitude: first.lat, longitude: first.lng, latitudeDelta: 0.05, longitudeDelta: 0.05 }
            : { latitude: 36.2, longitude: 138.2, latitudeDelta: 12, longitudeDelta: 12 }}
        >
          {geo.length + hotels.length > 1 ? (
            <Polyline
              coordinates={[
                ...(base.start ? [{ latitude: base.start.lat, longitude: base.start.lng }] : []),
                ...geo.map(x => ({ latitude: x.s.lat, longitude: x.s.lng })),
                ...(base.end ? [{ latitude: base.end.lat, longitude: base.end.lng }] : []),
              ]}
              strokeColor={t.isDark ? '#9DA1A6' : '#5C6166'}
              strokeWidth={2}
              lineDashPattern={[8, 6]}
            />
          ) : null}
          {hotels.map(h => (
            <Marker key={`hotel-${h.lat},${h.lng}`} coordinate={{ latitude: h.lat, longitude: h.lng }} anchor={{ x: 0.5, y: 0.5 }} zIndex={0} accessibilityLabel={`Hotel: ${h.title}`}>
              <View style={{ width: 26, height: 26, backgroundColor: '#F2F0EA', borderWidth: 2, borderColor: '#0F1012', alignItems: 'center', justifyContent: 'center' }}>
                <Text allowFontScaling={false} style={{ fontSize: 12, fontWeight: '700', color: '#0F1012', includeFontPadding: false }}>H</Text>
              </View>
            </Marker>
          ))}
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
        <View style={{ position: 'absolute', right: 14, top: topH + 12, gap: 8 }}>
          {square('◎', 'Mi posición', () => { void locate() }, located)}
          {geo.length > 0 ? square('▣', 'Ver todas las paradas', fit) : null}
        </View>

        {notice ? (
          <View style={{ position: 'absolute', left: 20, right: 74, top: topH + 12, backgroundColor: t.warnBg, paddingHorizontal: 12, paddingVertical: 9 }}>
            <Text style={{ fontFamily: font.mono, fontSize: 11, color: t.warnText, letterSpacing: 0.44 }}>{notice}</Text>
          </View>
        ) : (
          <View pointerEvents="box-none" style={{ position: 'absolute', left: 20, right: 74, top: topH + 12, gap: 8, alignItems: 'flex-start' }}>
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
                  {s.photoUrl ? <Image source={photoSource(s.photoUrl)} contentFit="cover" transition={150} style={{ width: 86, opacity: s.visited ? 0.5 : 1 }} accessible={false} /> : null}
                </Tap>
              )
            })}
          </ScrollView>
        ) : null}
      </View>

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
