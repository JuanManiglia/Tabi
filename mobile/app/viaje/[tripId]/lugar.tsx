import { useEffect, useRef, useState } from 'react'
import { Linking, PanResponder, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native'
import MapView, { Marker } from 'react-native-maps'
import Animated from 'react-native-reanimated'
import { Image } from 'expo-image'
import { photoSource } from '../../../data/photos'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { alpha, font, useTheme } from '../../../theme'
import { Chip, Enter, Scrim, Tap, useParallax } from '../../../ui'
import { notifyGroup } from '../../../data/live'
import { DEMO_TRIP_ID } from '../../../data/demo'
import { mutate, useTrip } from '../../../data/tripStore'
import { useSession } from '../../../data/auth'
import { CATEGORY_LABEL, mapsUrl, pad2, pickDayIndex, selectAllStops, selectDays, stopsOfDay } from '../../../data/places'
import { photoSrc, prefetchCards, useCard } from '../../../data/cards'
import { prefetchGuides, useGuide } from '../../../data/guides'
import { allFiles, useFileStates, useTripDocs } from '../../../data/docs'
import type { DocFile } from '../../../data/docs'
import { setUi } from '../../../data/uiState'
import { DARK_MAP } from '../../../ui/mapStyle'
import { GuideChip } from '../../../ui/GuideChip'
import { useDayPlan } from '../../../data/dayPlan'
import { useFileOpener } from '../../../ui/useFileOpener'
import { openStatus } from '@/lib/places/card'
import { matchBookings } from '@/lib/itinerary/fixed'

const HERO_H = 320

// Carrusel de fotos a pantalla completa de ancho, con contador.
function Gallery({ photos, width, height, counterTop, children }: { photos: string[]; width: number; height: number; counterTop: number; children?: React.ReactNode }) {
  const t = useTheme()
  const [page, setPage] = useState(0)
  const scroller = useRef<React.ComponentRef<typeof ScrollView>>(null)
  // Carrusel sin fin: una copia de la última foto delante y de la primera detrás.
  // Al parar sobre una copia se salta, sin animación, a la foto real.
  const loop = photos.length > 1
  const slides = loop ? [photos[photos.length - 1], ...photos, photos[0]] : photos
  const jump = (index: number) => scroller.current?.scrollTo({ x: index * width, animated: false })
  const onEnd = (x: number) => {
    const i = Math.round(x / width)
    if (!loop) return setPage(i)
    if (i === 0) { jump(photos.length); setPage(photos.length - 1) }
    else if (i === slides.length - 1) { jump(1); setPage(0) }
    else setPage(i - 1)
  }
  return (
    <View style={{ width, height }}>
      <ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        contentOffset={loop ? { x: width, y: 0 } : undefined}
        onLayout={() => { if (loop) jump(page + 1) }}
        onMomentumScrollEnd={e => onEnd(e.nativeEvent.contentOffset.x)}
        accessibilityLabel={`Fotos del lugar, ${photos.length}`}
      >
        {slides.map((src, i) => (
          <Image key={`${i}-${src}`} source={photoSource(src)} contentFit="cover" transition={200} style={{ width, height, backgroundColor: t.photo }} accessible={false} />
        ))}
      </ScrollView>
      {children}
      {photos.length > 1 ? (
        <View pointerEvents="none" style={{ position: 'absolute', right: 20, top: counterTop, backgroundColor: t.bg, paddingHorizontal: 8, height: 24, justifyContent: 'center' }}>
          <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.fg, letterSpacing: 0.66 }}>{pad2(page + 1)} / {pad2(photos.length)}</Text>
        </View>
      ) : null}
    </View>
  )
}

function durationLabel(min: number): string {
  if (min < 60) return `${min} MIN`
  const h = Math.floor(min / 60)
  const m = min % 60
  return m ? `${h} H ${pad2(m)}` : `${h} H`
}

export default function Lugar() {
  const t = useTheme()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { onScroll, imageStyle } = useParallax()
  const { tripId, id } = useLocalSearchParams<{ tripId: string; id?: string }>()
  const isDemo = tripId === DEMO_TRIP_ID
  const { session } = useSession()
  const { view } = useTrip(tripId)
  const all = selectAllStops(view)
  const days = selectDays(view)
  const fallbackDay = days[pickDayIndex(days)]
  // La parada mostrada es estado de la pantalla: pasar a la anterior o a la
  // siguiente no navega, así "atrás" vuelve siempre a donde se abrió la ficha.
  const [stopId, setStopId] = useState(id)
  const found = all.find(pl => pl.id === stopId)
  const dayStops = stopsOfDay(view, found ? found.dayId : (fallbackDay?.id ?? null))
  const place = found ?? dayStops.find(pl => !pl.visited) ?? dayStops[0]
  const cardId = !isDemo ? (place?.googlePlaceId ?? null) : null
  const card = useCard(cardId)
  const win = useWindowDimensions()
  const [hoursOpen, setHoursOpen] = useState(false)
  const guide = useGuide(cardId)
  const [guideBusy, setGuideBusy] = useState(cardId != null)
  // Ficha y guía del lugar: se piden al abrir si no estaban ya descargadas.
  useEffect(() => {
    if (!cardId) return
    let alive = true
    void prefetchCards([cardId])
    setGuideBusy(true)
    void prefetchGuides([cardId], { urgent: true }).finally(() => { if (alive) setGuideBusy(false) })
    return () => { alive = false }
  }, [cardId])
  // Entradas y reservas de esta parada (se guardan en el móvil con el viaje).
  const { docs } = useTripDocs(tripId, !isDemo)
  // Misma hora que en Hoy: la fija o la calculada.
  const dayPlan = useDayPlan(days.find(d => d.id === (found ? found.dayId : fallbackDay?.id)), dayStops, docs?.bookings ?? [], !isDemo)
  const stateOf = useFileStates()
  const opener = useFileOpener(tripId)
  // Deslizar a los lados pasa a la parada anterior o siguiente. Los destinos se
  // leen de una referencia porque el gesto se crea una sola vez.
  const swipeTo = useRef<{ prev: string | null; next: string | null }>({ prev: null, next: null })
  const scrollRef = useRef<Animated.ScrollView>(null)
  const goTo = (pid: string) => {
    setStopId(pid)
    setHoursOpen(false)
    scrollRef.current?.scrollTo({ y: 0, animated: false })
  }
  const goToRef = useRef(goTo)
  const order = place ? (found ? dayStops : stopsOfDay(view, place.dayId)) : []
  const at = place ? order.findIndex(pl => pl.id === place.id) : -1
  const prevId = order[at - 1]?.id ?? null
  const nextId = order[at + 1]?.id ?? null
  useEffect(() => {
    swipeTo.current = { prev: prevId, next: nextId }
    goToRef.current = goTo
  })
  const swipe = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 28 && Math.abs(g.dx) > Math.abs(g.dy) * 2.5,
    onPanResponderTerminationRequest: () => false,
    onPanResponderRelease: (_e, g) => {
      if (Math.abs(g.dx) < 70) return
      const target = g.dx < 0 ? swipeTo.current.next : swipeTo.current.prev
      if (target) goToRef.current(target)
    },
  })).current
  if (!place) return <View style={{ flex: 1, backgroundColor: t.bg }} />
  const places = found ? dayStops : stopsOfDay(view, place.dayId)
  const pos = places.findIndex(pl => pl.id === place.id)
  const prev = places[pos - 1]
  const nextPlace = places[pos + 1]
  const visited = place.visited
  const navUrl = isDemo ? null : mapsUrl(place)
  const navDisabled = !isDemo && navUrl == null
  const toggleVisited = () => {
    if (!visited && !isDemo) notifyGroup(tripId, 'visited', place.id)
    mutate(tripId, {
      table: 'places', rowId: place.id, kind: 'update',
      patch: visited
        ? { visited_at: null, visited_by: null }
        : { visited_at: new Date().toISOString(), visited_by: isDemo ? 'demo' : (session?.user.id ?? null) },
    })
  }
  const comoLlegar = () => { if (navUrl) void Linking.openURL(navUrl) }

  const dayDate = days.find(d => d.id === place.dayId)?.date ?? null
  const stopBookings = matchBookings(place, dayDate, docs?.bookings ?? [])
  const bookingFileIds = new Set(stopBookings.flatMap(b => b.files.map(f => f.id)))
  const stopFiles = allFiles(docs).filter(f => f.parentType === 'place' && f.parentId === place.id && !bookingFileIds.has(f.id))
  const hasTickets = stopBookings.length > 0 || stopFiles.length > 0
  const hasGeo = place.lat != null && place.lng != null
  const around = [prev, nextPlace].filter((s): s is NonNullable<typeof s> => s != null && s.lat != null && s.lng != null)
  const openMap = () => {
    setUi(tripId, { dayId: place.dayId, mapStopId: place.id })
    router.push({ pathname: '/viaje/[tripId]/mapa', params: { tripId } })
  }

  const mono = (size: number, extra: object = {}) => ({ fontFamily: font.mono, fontSize: size, ...extra })
  const h2 = { fontFamily: font.cond700, fontSize: 18, color: t.accentText, textTransform: 'uppercase' as const, letterSpacing: 1.08 }
  const link = { fontFamily: font.mono600, fontSize: 12, letterSpacing: 0.48, color: t.accentText }
  const body = { fontFamily: font.sans, fontSize: 15, lineHeight: 24, color: t.body }

  const row = (label: string, value: string, valueColor: string, trailing: React.ReactNode) => (
    <View style={{ minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: t.line }}>
      <Text style={mono(11, { width: 110, color: t.dim, letterSpacing: 0.66 })}>{label}</Text>
      <Text style={{ flex: 1, fontFamily: font.mono600, fontSize: 15, color: valueColor }}>{value}</Text>
      {trailing}
    </View>
  )
  const action = (label: string) => (
    <Pressable accessibilityRole="link" style={{ minHeight: 44, justifyContent: 'center' }}>
      <Text style={link}>{label}</Text>
    </Pressable>
  )
  const food = (name: string, jp: string, tag: string, tagColor: string, mins: string, last?: boolean) => (
    <View style={{ height: 46, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: last ? 0 : 1, borderBottomColor: t.line }}>
      <Text style={{ flex: 1, fontFamily: font.cond600, fontSize: 16, color: t.fg, textTransform: 'uppercase' }}>
        {name} <Text style={{ fontFamily: font.jp, fontSize: 13, fontWeight: '500', color: t.dim, textTransform: 'none' }}>{jp}</Text>
      </Text>
      <Text style={mono(11, { color: tagColor, letterSpacing: 0.44 })}>{tag}</Text>
      <Text style={mono(12, { color: t.dim })}>{mins}</Text>
    </View>
  )
  const cell = (label: string, value: string, first?: boolean) => (
    <View style={{ flex: 1, paddingVertical: 12, paddingHorizontal: 12, gap: 4, borderLeftWidth: first ? 0 : 1, borderLeftColor: t.line }}>
      <Text style={mono(10, { color: t.dim, letterSpacing: 1 })}>{label}</Text>
      <Text numberOfLines={1} style={{ fontFamily: font.mono600, fontSize: 16, color: t.fg }}>{value}</Text>
    </View>
  )
  const block = (label: string, text: string) => (
    <View style={{ backgroundColor: t.panel, borderLeftWidth: 3, borderLeftColor: t.line, padding: 14, gap: 6 }}>
      <Text style={mono(10, { color: t.dim, letterSpacing: 1 })}>{label}</Text>
      <Text style={body}>{text}</Text>
    </View>
  )

  const fileRow = (f: DocFile) => {
    const st = stateOf(f.id)
    const label = st === 'saved' ? 'GUARDADO' : st === 'loading' ? 'BAJANDO…' : st === 'error' ? 'REINTENTAR' : 'SIN BAJAR'
    return (
      <Tap
        key={f.id}
        accessibilityRole="button"
        accessibilityLabel={`Abrir ${f.name}. ${label}`}
        onPress={() => { void opener.open(f) }}
        style={{ minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, backgroundColor: t.bg, borderWidth: 1, borderColor: t.line }}
      >
        <Text numberOfLines={1} style={{ flex: 1, fontFamily: font.sans, fontSize: 14, color: t.fg }}>{f.name}</Text>
        <Text style={{ fontFamily: font.mono600, fontSize: 10, color: st === 'saved' ? t.ok : st === 'error' ? t.warn : t.dim, letterSpacing: 0.6 }}>{label}</Text>
        <Text style={{ fontFamily: font.mono600, fontSize: 12, color: t.accentText, letterSpacing: 0.48 }}>ABRIR</Text>
      </Tap>
    )
  }

  const categoryLabel = isDemo ? 'TEMPLO · HIGASHIYAMA' : (place.category ? (CATEGORY_LABEL[place.category] ?? 'OTRO') : null)
  const cardPhotos = card ? card.photos.map(n => photoSrc(n, 1000)) : []
  const photos = cardPhotos.length > 0 ? cardPhotos : place.photoUrl ? [place.photoUrl] : []
  const hasPhoto = photos.length > 0
  const open = card ? openStatus(card, new Date()) : null
  // weekdayText empieza en lunes; getDay() en domingo.
  const todayIdx = (new Date().getDay() + 6) % 7
  const ratingValue = card?.rating != null
    ? `${card.rating.toFixed(1)} ★${card.ratingCount != null ? ` · ${card.ratingCount >= 1000 ? `${Math.round(card.ratingCount / 100) / 10}K` : card.ratingCount}` : ''}`
    : null
  // Hora fija tal cual; la calculada lleva "~" para que se vea que es estimada.
  const planRow = dayPlan.rows[place.id]
  const timeValue = place.pinned
    ? (place.endTime ? `${place.time} → ${place.endTime}` : place.time)
    : planRow?.time ? `~${planRow.time}` : place.time
  const topBarH = insets.top + 58

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <Animated.ScrollView ref={scrollRef} onScroll={onScroll} scrollEventThrottle={16} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, paddingBottom: 20 }}>
        {hasPhoto ? (
          <View style={{ height: HERO_H + insets.top, backgroundColor: t.photo, overflow: 'hidden' }}>
            <Animated.View style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }, imageStyle]}>
              <Gallery key={`${place.id}-${photos.length}`}photos={photos} width={win.width} height={HERO_H + insets.top} counterTop={topBarH + 10}>
                <Scrim height={topBarH + 40} to="up" />
                <Scrim height={170} />
              </Gallery>
            </Animated.View>
          </View>
        ) : (
          <View style={{ height: topBarH + 12 }} />
        )}

        {/* Todo lo que hay bajo las fotos responde al gesto de pasar de parada */}
        <View {...swipe.panHandlers}>
        <Enter key={place.id} style={{ marginTop: hasPhoto ? -74 : 0, paddingHorizontal: 20, gap: 10 }}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {categoryLabel ? <Chip text={categoryLabel} bg={t.fg} fg={t.bg} /> : null}
            {visited ? <Chip text="HECHO" bg={t.ok} fg={t.bg} /> : null}
            {open && open.state !== 'unknown' ? <Chip text={open.state === 'open' ? 'ABIERTO' : 'CERRADO'} bg={open.state === 'open' ? t.panel : t.warnBg} fg={open.state === 'open' ? t.ok : t.warnText} /> : null}
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 }}>
            <View style={{ gap: 4, flex: 1 }}>
              {place.titleJa ? <Text style={{ fontFamily: font.jp, fontSize: 52, fontWeight: '700', lineHeight: 56, color: t.fg }}>{place.titleJa}</Text> : null}
              <Text accessibilityRole="header" style={{ fontFamily: font.cond700, fontSize: place.titleJa ? 26 : 38, lineHeight: place.titleJa ? 29 : 39, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.38 }}>{place.title}</Text>
            </View>
            {isDemo ? (
              <Pressable accessibilityRole="button" style={{ height: 44, paddingHorizontal: 14, borderWidth: 1, borderColor: t.fg, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontFamily: font.mono600, fontSize: 12, color: t.fg, letterSpacing: 0.48 }}>ENSEÑAR</Text>
              </Pressable>
            ) : null}
          </View>
        </Enter>

        <Enter index={1} style={{ marginTop: 18, marginHorizontal: 20, flexDirection: 'row', backgroundColor: t.panel }}>
          {cell('HORA', timeValue, true)}
          {place.durationMin != null ? cell('DURACIÓN', durationLabel(place.durationMin)) : null}
          {ratingValue ? cell('VALORACIÓN', ratingValue) : cell('PARADA', `${pad2(pos + 1)} / ${pad2(places.length)}`)}
        </Enter>

        {hasTickets ? (
          <Enter index={2} style={{ marginTop: 12, marginHorizontal: 20, backgroundColor: t.panel, borderLeftWidth: 3, borderLeftColor: t.accent, padding: 14, gap: 10 }}>
            <Text style={mono(10, { color: t.accentText, letterSpacing: 1 })}>TU ENTRADA O RESERVA</Text>
            {stopBookings.map(b => (
              <View key={b.id} style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
                  <Text numberOfLines={2} style={{ flex: 1, fontFamily: font.cond600, fontSize: 17, color: t.fg, textTransform: 'uppercase' }}>{b.title}</Text>
                  {b.time ? <Text style={{ fontFamily: font.mono600, fontSize: 14, color: t.fg }}>{b.time}</Text> : null}
                </View>
                {b.code ? (
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <Text style={mono(10, { color: t.dim, letterSpacing: 1, paddingTop: 3 })}>LOCALIZADOR</Text>
                    <Text selectable style={{ flex: 1, fontFamily: font.mono600, fontSize: 15, color: t.fg }}>{b.code}</Text>
                  </View>
                ) : null}
                {b.notes ? <Text style={{ fontFamily: font.sans, fontSize: 14, lineHeight: 21, color: t.body }}>{b.notes}</Text> : null}
                {b.files.map(fileRow)}
                {b.files.length === 0 ? <Text style={mono(11, { color: t.warn, letterSpacing: 0.44 })}>SIN ARCHIVO ADJUNTO</Text> : null}
              </View>
            ))}
            {stopFiles.map(fileRow)}
            {opener.notice ? <Text style={mono(11, { color: t.warn, letterSpacing: 0.44 })}>{opener.notice}</Text> : null}
          </Enter>
        ) : null}

        {card && (card.summary || card.weekdayText.length > 0 || card.website || card.phone) ? (
          <Enter index={2} style={{ marginTop: 12, marginHorizontal: 20, gap: 8 }}>
            {card.summary ? block('SOBRE EL LUGAR', card.summary) : null}

            {card.weekdayText.length > 0 ? (
              <View style={{ backgroundColor: t.panel, borderLeftWidth: 3, borderLeftColor: open?.state === 'open' ? t.ok : open?.state === 'closed' ? t.warn : t.line }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: hoursOpen }}
                  accessibilityLabel={`Horario. ${open?.label ?? ''}`}
                  onPress={() => setHoursOpen(v => !v)}
                  style={{ minHeight: 56, paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}
                >
                  <View style={{ gap: 4, flex: 1 }}>
                    <Text style={mono(10, { color: t.dim, letterSpacing: 1 })}>HORARIO</Text>
                    <Text numberOfLines={1} style={{ fontFamily: font.mono600, fontSize: 14, color: open?.state === 'open' ? t.ok : open?.state === 'closed' ? t.warn : t.fg }}>
                      {open?.label || 'VER SEMANA'}
                    </Text>
                  </View>
                  <Text style={{ fontFamily: font.mono600, fontSize: 12, color: t.accentText, letterSpacing: 0.48 }}>{hoursOpen ? 'CERRAR' : 'SEMANA'}</Text>
                </Pressable>
                {hoursOpen ? (
                  <View style={{ paddingHorizontal: 14, paddingBottom: 12, gap: 6 }}>
                    {card.weekdayText.map((line, i) => {
                      const cut = line.indexOf(':')
                      const dayName = cut > 0 ? line.slice(0, cut) : line
                      const hours = cut > 0 ? line.slice(cut + 1).trim() : ''
                      const isToday = i === todayIdx
                      return (
                        <View key={line} style={{ flexDirection: 'row', gap: 10 }}>
                          <Text style={{ width: 92, fontFamily: isToday ? font.mono600 : font.mono, fontSize: 12, color: isToday ? t.fg : t.dim, textTransform: 'uppercase' }}>{dayName}</Text>
                          <Text style={{ flex: 1, fontFamily: isToday ? font.mono600 : font.mono, fontSize: 12, color: isToday ? t.fg : t.body }}>{hours}</Text>
                        </View>
                      )
                    })}
                  </View>
                ) : null}
              </View>
            ) : null}

            {card.website || card.phone ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {card.website ? (
                  <Tap accessibilityRole="link" onPress={() => { void Linking.openURL(card.website!) }} style={{ flex: 1, height: 48, borderWidth: 1, borderColor: t.line, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ fontFamily: font.mono600, fontSize: 12, color: t.fg, letterSpacing: 0.72 }}>WEB OFICIAL ↗</Text>
                  </Tap>
                ) : null}
                {card.phone ? (
                  <Tap accessibilityRole="link" onPress={() => { void Linking.openURL(`tel:${card.phone!.replace(/[^+\d]/g, '')}`) }} style={{ flex: 1, height: 48, borderWidth: 1, borderColor: t.line, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ fontFamily: font.mono600, fontSize: 12, color: t.fg, letterSpacing: 0.72 }}>LLAMAR</Text>
                  </Tap>
                ) : null}
              </View>
            ) : null}
          </Enter>
        ) : null}

        {/* Guía del lugar: generada una vez a partir de Wikipedia y guardada en el móvil */}
        {guide && guide.status === 'ok' ? (
          <Enter index={3} style={{ marginTop: 24, paddingHorizontal: 20, gap: 18 }}>
            <View style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Text accessibilityRole="header" style={h2}>Qué es</Text>
                <View style={{ flex: 1, height: 1, backgroundColor: t.line }} />
                {guide.setting ? <Text style={mono(10, { color: t.dim, letterSpacing: 1 })}>{guide.setting.toUpperCase()}</Text> : null}
              </View>
              {guide.intro ? <Text style={{ ...body, fontSize: 16, lineHeight: 25, color: t.fg }}>{guide.intro}</Text> : null}
              {guide.history ? <Text style={body}>{guide.history}</Text> : null}
            </View>

            {guide.duration || guide.bestTime ? (
              <View style={{ backgroundColor: t.panel }}>
                {guide.duration ? (
                  <View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: guide.bestTime ? 1 : 0, borderBottomColor: t.line }}>
                    <Text style={mono(10, { width: 104, color: t.dim, letterSpacing: 1, paddingTop: 3 })}>VISITA</Text>
                    <Text style={{ flex: 1, fontFamily: font.mono600, fontSize: 14, color: t.fg }}>{guide.duration.toUpperCase()}</Text>
                  </View>
                ) : null}
                {guide.bestTime ? (
                  <View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 14, paddingVertical: 12 }}>
                    <Text style={mono(10, { width: 104, color: t.dim, letterSpacing: 1, paddingTop: 3 })}>MEJOR MOMENTO</Text>
                    <Text style={{ flex: 1, fontFamily: font.sans, fontSize: 14, lineHeight: 20, color: t.fg }}>{guide.bestTime}</Text>
                  </View>
                ) : null}
              </View>
            ) : null}

            {guide.highlights.length > 0 ? (
              <View style={{ gap: 4 }}>
                <Text accessibilityRole="header" style={{ ...h2, marginBottom: 4 }}>No te pierdas</Text>
                {guide.highlights.map((line, i) => (
                  <View key={line} style={{ flexDirection: 'row', gap: 12, paddingVertical: 10, borderBottomWidth: i < guide.highlights.length - 1 ? 1 : 0, borderBottomColor: t.line }}>
                    <Text style={{ width: 24, fontFamily: font.mono600, fontSize: 14, color: t.accentText, paddingTop: 2 }}>{pad2(i + 1)}</Text>
                    <Text style={{ ...body, flex: 1 }}>{line}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            {guide.tips.length > 0 ? (
              <View style={{ gap: 8 }}>
                <Text accessibilityRole="header" style={h2}>Antes de ir</Text>
                {guide.tips.map(line => (
                  <View key={line} style={{ flexDirection: 'row', gap: 12 }}>
                    <View style={{ width: 7, height: 7, backgroundColor: t.fg, marginTop: 9 }} />
                    <Text style={{ ...body, flex: 1 }}>{line}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            {guide.etiquette.length > 0 ? (
              <View style={{ backgroundColor: t.warnBg, borderLeftWidth: 3, borderLeftColor: t.warn, padding: 14, gap: 8 }}>
                <Text style={mono(10, { color: t.warn, letterSpacing: 1 })}>ETIQUETA</Text>
                {guide.etiquette.map(line => <Text key={line} style={{ fontFamily: font.sans, fontSize: 14, lineHeight: 21, color: t.warnText }}>{line}</Text>)}
              </View>
            ) : null}

            {/* Artículo de Japonismo sobre este lugar: solo enlace, su contenido no se copia */}
            {(guide.links ?? []).map(l => (
              <Tap
                key={l.url}
                accessibilityRole="link"
                accessibilityLabel={`Leer más en Japonismo: ${l.title}`}
                onPress={() => { void Linking.openURL(l.url) }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: t.panel, borderLeftWidth: 3, borderLeftColor: t.accent, padding: 14 }}
              >
                <View style={{ flex: 1, gap: 5 }}>
                  <Text style={mono(10, { color: t.accentText, letterSpacing: 1 })}>LEER MÁS EN JAPONISMO</Text>
                  <Text numberOfLines={2} style={{ fontFamily: font.sans, fontSize: 15, lineHeight: 21, color: t.fg }}>{l.title}</Text>
                </View>
                <Text style={{ fontFamily: font.mono600, fontSize: 18, color: t.accentText }}>↗</Text>
              </Tap>
            ))}

            <View style={{ gap: 4, paddingTop: 2 }}>
              <Text style={mono(10, { color: t.dim, letterSpacing: 0.7 })}>GUÍA GENERADA CON IA{guide.sources.length > 0 ? ' A PARTIR DE FUENTES LIBRES' : ''} · PUEDE CONTENER ERRORES</Text>
              {guide.sources.map(src => (
                <Pressable key={src.url} accessibilityRole="link" onPress={() => { void Linking.openURL(src.url) }} style={{ minHeight: 40, justifyContent: 'center' }}>
                  <Text numberOfLines={1} style={link}>{(src.kind ?? 'wikipedia').toUpperCase()} · {src.title.toUpperCase()} ↗</Text>
                </Pressable>
              ))}
            </View>
          </Enter>
        ) : cardId && guideBusy && !guide ? (
          <View style={{ marginTop: 24, marginHorizontal: 20, padding: 14, backgroundColor: t.panel, borderLeftWidth: 3, borderLeftColor: t.line }}>
            <Text style={mono(11, { color: t.dim, letterSpacing: 0.66 })}>PREPARANDO LA GUÍA DEL LUGAR…</Text>
          </View>
        ) : cardId && guide?.status === 'unknown' ? (
          // Sin fuentes suficientes: se dice, en vez de dejar un hueco que parece un fallo.
          <View style={{ marginTop: 24, marginHorizontal: 20, padding: 14, backgroundColor: t.panel, borderLeftWidth: 3, borderLeftColor: t.line, gap: 6 }}>
            <Text style={mono(11, { color: t.dim, letterSpacing: 0.66 })}>SIN GUÍA PARA ESTE LUGAR</Text>
            <Text style={{ fontFamily: font.sans, fontSize: 14, lineHeight: 21, color: t.body }}>No hay fuentes fiables suficientes para escribirla sin inventar.</Text>
          </View>
        ) : cardId && !guide ? (
          <View style={{ marginTop: 24, marginHorizontal: 20, padding: 14, backgroundColor: t.panel, borderLeftWidth: 3, borderLeftColor: t.warn, gap: 8 }}>
            <Text style={mono(11, { color: t.warn, letterSpacing: 0.66 })}>NO SE PUDO PREPARAR LA GUÍA</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setGuideBusy(true)
                void prefetchGuides([cardId], { urgent: true }).finally(() => setGuideBusy(false))
              }}
              style={{ minHeight: 40, justifyContent: 'center', alignSelf: 'flex-start' }}
            >
              <Text style={link}>REINTENTAR</Text>
            </Pressable>
          </View>
        ) : null}

        {isDemo ? (
          <View style={{ flexDirection: 'row', gap: 8, height: 132, marginTop: 12, marginHorizontal: 20 }}>
            <View style={{ flex: 2, backgroundColor: t.photo, justifyContent: 'flex-end', padding: 10 }}>
              <Text style={mono(10, { color: t.photoText, letterSpacing: 0.4 })}>FOTO · ESCENARIO DE MADERA</Text>
            </View>
            <View style={{ flex: 1, backgroundColor: t.map, justifyContent: 'flex-end', padding: 10 }}>
              <Text style={mono(10, { color: t.mapText, letterSpacing: 0.4 })}>MAPA</Text>
            </View>
          </View>
        ) : null}

        {!isDemo && hasGeo ? (
          <Enter index={3} style={{ marginTop: 24, marginHorizontal: 20 }}>
            <Tap accessibilityRole="button" accessibilityLabel="Abrir el mapa del día en esta parada" onPress={openMap} style={{ height: 160, backgroundColor: t.map, overflow: 'hidden' }}>
              {/* Mapa estático de orientación: no responde a gestos, el toque abre la pestaña Mapa */}
              <View pointerEvents="none" style={{ flex: 1 }}>
                <MapView
                  key={place.id}
                  style={{ flex: 1 }}
                  liteMode
                  customMapStyle={t.isDark ? DARK_MAP : []}
                  userInterfaceStyle={t.isDark ? 'dark' : 'light'}
                  toolbarEnabled={false}
                  scrollEnabled={false}
                  zoomEnabled={false}
                  rotateEnabled={false}
                  pitchEnabled={false}
                  initialRegion={{ latitude: place.lat!, longitude: place.lng!, latitudeDelta: 0.012, longitudeDelta: 0.012 }}
                >
                  {around.map(s => (
                    <Marker key={s.id} coordinate={{ latitude: s.lat!, longitude: s.lng! }} anchor={{ x: 0.5, y: 0.5 }}>
                      <View style={{ width: 14, height: 14, backgroundColor: '#0F1012', borderWidth: 2, borderColor: '#F2F0EA' }} />
                    </Marker>
                  ))}
                  <Marker coordinate={{ latitude: place.lat!, longitude: place.lng! }} anchor={{ x: 0.5, y: 0.5 }}>
                    <View style={{ width: 30, height: 30, backgroundColor: t.accent, borderWidth: 2, borderColor: '#0F1012', alignItems: 'center', justifyContent: 'center' }}>
                      <Text allowFontScaling={false} style={{ fontSize: 12, fontWeight: '700', color: '#0F1012', includeFontPadding: false }}>{pos + 1}</Text>
                    </View>
                  </Marker>
                </MapView>
              </View>
              <View pointerEvents="none" style={{ position: 'absolute', right: 0, bottom: 0, backgroundColor: t.bg, paddingHorizontal: 10, height: 28, justifyContent: 'center' }}>
                <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.fg, letterSpacing: 0.66 }}>VER EN EL MAPA →</Text>
              </View>
            </Tap>
          </Enter>
        ) : null}

        {!isDemo && (place.address || place.notes) ? (
          <Enter index={3} style={{ marginTop: 8, marginHorizontal: 20, gap: 8 }}>
            {place.address ? block('DIRECCIÓN', place.address) : null}
            {place.notes ? block('NOTAS', place.notes) : null}
          </Enter>
        ) : null}

        {isDemo ? (
          <>
            <View style={{ paddingHorizontal: 20, marginTop: 6 }}>
              {row('PABELLÓN', '06:00 → 18:00', t.fg, <Text style={mono(11, { color: t.warn, letterSpacing: 0.44 })}>ÚLT. 17:30</Text>)}
              {row('ENTRADA', '500¥ · ADJUNTA', t.ok, action('ABRIR'))}
              {row('GOSHUIN', '500¥ → 17:00', t.fg, action('GUARDAR'))}
              {row('TIEMPO 11:30', '14° NUBLADO', t.fg, <Text style={mono(11, { color: t.dim, letterSpacing: 0.44 })}>EXTERIOR</Text>)}
            </View>

            <View style={{ paddingTop: 20, paddingHorizontal: 20, gap: 10 }}>
              <Text accessibilityRole="header" style={h2}>Su historia</Text>
              <Text style={body}>Fundado en el año 778 junto a la cascada de Otowa, que le da nombre: «templo del agua pura». El escenario de madera del pabellón principal se levantó sobre la ladera sin un solo clavo, en la reconstrucción de 1633.</Text>
              <Text style={body}>Bebe de uno de los tres chorros de la cascada. Solo de uno: beber de los tres se considera avaricia.</Text>
              <View style={{ flexDirection: 'row', gap: 20 }}>
                {action('SEGUIR LEYENDO')}
                {action('JAPONISMO ↗')}
              </View>
            </View>

            <View style={{ paddingTop: 8, paddingHorizontal: 20 }}>
              <Text accessibilityRole="header" style={{ ...h2, marginBottom: 6 }}>Comer cerca</Text>
              {food('Yudofu', '湯豆腐', 'POR PROBAR', t.accentText, '4 MIN')}
              {food('Udon', 'うどん', 'ABIERTO', t.ok, '3 MIN', true)}
            </View>
          </>
        ) : null}

        </View>
      </Animated.ScrollView>
      {opener.viewerEl}

      {/* Volver: botón fijo y sólido, siempre visible aunque se haga scroll */}
      <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 8, left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Tap
          accessibilityRole="button"
          accessibilityLabel="Volver"
          onPress={() => (router.canGoBack() ? router.back() : router.replace({ pathname: '/viaje/[tripId]', params: { tripId } }))}
          hitSlop={8}
          style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: alpha(t.bg, 0.72) }}
        >
          <Text style={{ fontFamily: font.mono600, fontSize: 20, lineHeight: 22, color: t.fg }}>←</Text>
        </Tap>
        <GuideChip tripId={tripId} enabled={!isDemo} />
      </View>

      <View style={{ paddingTop: 12, paddingHorizontal: 20, paddingBottom: 16 + insets.bottom, borderTopWidth: 1, borderTopColor: t.line, gap: 8 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {/* Etiqueta y minutos en dos textos de una línea: juntos se partían en pantallas estrechas */}
          <Tap
            accessibilityRole="button"
            accessibilityLabel={place.walkMin != null ? `Cómo llegar, ${place.walkMin} minutos` : 'Cómo llegar'}
            disabled={navDisabled}
            onPress={comoLlegar}
            style={{ flex: 1.6, height: 56, backgroundColor: t.accent, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, gap: 8, opacity: navDisabled ? 0.4 : 1 }}
          >
            <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: font.cond700, fontSize: 17, color: t.onAccent, textTransform: 'uppercase', letterSpacing: 0.68 }}>Cómo llegar</Text>
            <Text numberOfLines={1} style={{ fontFamily: font.mono600, fontSize: 13, color: t.onAccent }}>{place.walkMin != null ? `${place.walkMin} MIN` : '→'}</Text>
          </Tap>
          <Tap accessibilityRole="button" onPress={toggleVisited} style={{ flex: 1, height: 56, borderWidth: 1.5, borderColor: visited ? t.ok : t.fg, alignItems: 'center', justifyContent: 'center' }}>
            <Text numberOfLines={1} style={{ fontFamily: font.cond700, fontSize: 17, color: visited ? t.ok : t.fg, textTransform: 'uppercase', letterSpacing: 0.68 }}>{visited ? 'Deshacer' : 'Visitado'}</Text>
          </Tap>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
          {prev ? (
            <Pressable accessibilityRole="button" onPress={() => goTo(prev.id)} style={{ minHeight: 44, justifyContent: 'center', flexShrink: 1 }}>
              <Text numberOfLines={1} style={mono(12, { color: t.dim, letterSpacing: 0.48 })}>← {pad2(pos)} {prev.title.toUpperCase()}</Text>
            </Pressable>
          ) : <View />}
          {nextPlace ? (
            <Pressable accessibilityRole="button" onPress={() => goTo(nextPlace.id)} style={{ minHeight: 44, justifyContent: 'center', flexShrink: 1 }}>
              <Text numberOfLines={1} style={mono(12, { color: t.dim, letterSpacing: 0.48 })}>{pad2(pos + 2)} {nextPlace.title.toUpperCase()} →</Text>
            </Pressable>
          ) : <View />}
        </View>
      </View>
    </View>
  )
}
