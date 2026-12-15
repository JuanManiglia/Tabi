import { useEffect, useRef, useState } from 'react'
import { AppState, Linking, Modal, Pressable, ScrollView, Text, View } from 'react-native'
import { Image } from 'expo-image'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { font, useTheme } from '../../../theme'
import { Chip, DayStrip, Enter, Scrim, TabBar, Tap } from '../../../ui'
import { StopEditor } from '../../../ui/StopEditor'
import { AddStop } from '../../../ui/AddStop'
import { PHOTO_BASE } from '../../../data/search'
import { newId, newStopRow } from '@/lib/places/search'
import type { PlaceHit } from '@/lib/places/search'
import { DEMO_TRIP_ID, setDemoNet } from '../../../data/demo'
import { lastLocalEdit, mutate, refresh, useTrip } from '../../../data/tripStore'
import { memberName, notifyGroup, setFollowing, startGuide, stopGuide, useTripLive } from '../../../data/live'
import { diffNotices } from '@/lib/live/notices'
import type { LiveStop } from '@/lib/live/notices'
import { subscribeTrip } from '../../../data/remote'
import { useSession } from '../../../data/auth'
import { prefetchCards, useCards } from '../../../data/cards'
import { dayBands, visitFit, windowFit } from '@/lib/places/card'
import type { VisitFit } from '@/lib/places/card'
import { prefetchGuides, useSettings, useVisitHours } from '../../../data/guides'
import type { Stop } from '../../../data/places'
import { proposeReplan } from '@/lib/weather/replan'
import { fixedStopIds } from '@/lib/itinerary/fixed'
import { retimeSwap } from '@/lib/itinerary/retime'
import { autoStayMin } from '@/lib/itinerary/dayPlan'
import { useDayPlan } from '../../../data/dayPlan'
import { TimeGrid, stayLabel } from '../../../ui/TimeGrid'
import { allFiles, useTripDocs } from '../../../data/docs'
import { getUi, setUi } from '../../../data/uiState'
import { prefetchWeather, useDayWeather, weatherKey } from '../../../data/weather'
import { centroid, isRainyAt, rainLabel, weatherText } from '@/lib/weather/hourly'
import { formatDayDate, localDateString, legUrl, mapsUrl, pad2, pickDayIndex, selectAllStops, selectDays, stopsOfDay } from '../../../data/places'

export default function Hoy() {
  const t = useTheme()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { tripId } = useLocalSearchParams<{ tripId: string }>()
  const isDemo = tripId === DEMO_TRIP_ID
  const { session } = useSession()
  const { view, pending, dead, online } = useTrip(tripId)
  // Día y posición de la lista se recuerdan por viaje (ver data/uiState).
  const [dayId, setDayId] = useState<string | null>(() => getUi(tripId).dayId)
  const [startY] = useState(() => getUi(tripId).hoyY)
  const list = useRef<React.ComponentRef<typeof ScrollView>>(null)
  const restored = useRef(false)

  // Viaje real: una descarga al abrir y escucha de cambios mientras la pantalla vive.
  useEffect(() => {
    if (isDemo) return
    void refresh(tripId)
    const unsubscribe = subscribeTrip(tripId)
    // Al volver a la app desde otra (Maps, cámara…) se piden los cambios del grupo:
    // con la app en segundo plano el aviso en tiempo real puede haberse perdido.
    const sub = AppState.addEventListener('change', state => { if (state === 'active') void refresh(tripId) })
    return () => {
      sub.remove()
      unsubscribe()
    }
  }, [tripId, isDemo])

  const days = selectDays(view)
  const asked = dayId ? days.findIndex(d => d.id === dayId) : -1
  const dayIdx = Math.min(Math.max(asked >= 0 ? asked : pickDayIndex(days), 0), Math.max(days.length - 1, 0))
  const selectDay = (i: number) => {
    const id = days[i]?.id ?? null
    setDayId(id)
    setUi(tripId, { dayId: id, hoyY: 0, mapStopId: null })
    list.current?.scrollTo({ y: 0, animated: false })
  }
  const day = days[dayIdx]
  const rawPlaces = stopsOfDay(view, day?.id ?? null)
  const { docs } = useTripDocs(tripId, !isDemo)

  // Horario del día (data/dayPlan): la hora de cada parada, fija o calculada.
  const plan = useDayPlan(day, rawPlaces, docs?.bookings ?? [], !isDemo)
  const { startMin, places } = plan
  const next = places.find(pl => !pl.visited)
  const nextPos = next ? places.indexOf(next) + 1 : 0
  const doneCount = places.filter(pl => pl.visited).length

  // Fichas de las paradas del día: se bajan al abrirlo para tenerlas sin cobertura.
  const cardIds = isDemo ? '' : places.map(pl => pl.googlePlaceId).filter(Boolean).join(',')
  useEffect(() => {
    if (!cardIds) return
    const ids = cardIds.split(',')
    // Primero las fichas (la guía se apoya en ellas), luego las guías.
    void prefetchCards(ids).then(() => prefetchGuides(ids))
  }, [cardIds])

  // Horario oficial de cada parada para el día de la semana que toca.
  const cards = useCards(isDemo ? [] : places.map(pl => pl.googlePlaceId))
  const guideHours = useVisitHours(isDemo ? [] : places.map(pl => pl.googlePlaceId))
  const weekday = day?.date ? new Date(`${day.date}T12:00:00`).getDay() : null
  const minOf = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5))
  // Horario que cuenta para una parada, por orden: el puesto a mano, la franja real
  // de visita según la guía (pabellón principal, última entrada) y el de Google.
  const hoursOf = (s: Stop, arriveMin: number, stayMin: number): { fit: VisitFit | null; what: string | null } => {
    if (s.category === 'hotel' || s.category === 'transport') return { fit: null, what: null }
    if (s.openMin != null && s.closeMin != null) return { fit: windowFit(s.openMin, s.closeMin, arriveMin, stayMin), what: null }
    const gh = s.googlePlaceId ? guideHours[s.googlePlaceId] : undefined
    if (gh) return { fit: windowFit(minOf(gh.opens), minOf(gh.closes), arriveMin, stayMin), what: gh.what.toUpperCase() }
    const card = s.googlePlaceId ? cards[s.googlePlaceId] : undefined
    return { fit: card && weekday != null ? visitFit(card, weekday, arriveMin, stayMin) : null, what: null }
  }
  // El mismo horario, en franjas, para dibujarlo en el editor de la parada.
  const officialHours = (s: Stop) => {
    if (s.category === 'hotel' || s.category === 'transport') return null
    const gh = s.googlePlaceId ? guideHours[s.googlePlaceId] : undefined
    if (gh) return { bands: [{ openMin: minOf(gh.opens), closeMin: minOf(gh.closes) }], always: false, source: `GUÍA · ${gh.what.toUpperCase()}` }
    const card = s.googlePlaceId ? cards[s.googlePlaceId] : undefined
    const bands = card && weekday != null ? dayBands(card, weekday) : null
    if (!card || bands == null) return null
    const source = card.hoursFrom ? `GOOGLE · FICHA ${card.hoursFrom.name.toUpperCase()}` : 'GOOGLE'
    return bands === 'always' ? { bands: [], always: true, source } : { bands, always: false, source }
  }

  // Clima del día en el punto medio de sus paradas; se guarda para verlo sin cobertura.
  const point = isDemo ? null : centroid(places)
  const wKey = weatherKey(day?.date ?? null, point)
  const weather = useDayWeather(wKey)
  useEffect(() => {
    if (wKey) void prefetchWeather([{ date: day?.date ?? null, point }])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wKey])
  const rain = weather ? rainLabel(weather) : null
  const isToday = day?.date === localDateString()
  const nowTemp = weather && isToday ? weather.hours.find(h => h.hour === new Date().getHours())?.temp ?? null : null
  const tempText = !weather ? null
    : nowTemp != null ? `${Math.round(nowTemp)}°`
      : weather.tempMax != null && weather.tempMin != null ? `${Math.round(weather.tempMax)}° / ${Math.round(weather.tempMin)}°`
        : null
  const rainyStops = weather ? places.filter(pl => !pl.visited && isRainyAt(weather, pl.time)) : []
  const visitHours = weather ? weather.hours.filter(h => h.hour >= 7 && h.hour <= 22 && (h.temp != null || h.rainProb != null)) : []

  const dateLabel = formatDayDate(day?.date ?? null)
  const dayLine = day ? `DÍA ${pad2(day.number)} / ${pad2(day.total)}${dateLabel ? ` · ${dateLabel}` : ''}` : 'SIN DÍAS'
  const title = !day ? 'Viaje' : isDemo ? (day.city ?? 'Viaje') : (day.title ?? `DÍA ${day.number}`)

  const openLugar = (id: string) => router.push({ pathname: '/viaje/[tripId]/lugar', params: { tripId, id } })
  const goBack = () => router.replace(session ? '/viajes' : '/login')
  // Los avisos al grupo solo salen si este móvil es el guía (lo comprueba notifyGroup).
  const markVisited = (id: string) => {
    mutate(tripId, {
      table: 'places', rowId: id, kind: 'update',
      patch: { visited_at: new Date().toISOString(), visited_by: isDemo ? 'demo' : (session?.user.id ?? null) },
    })
    if (!isDemo) notifyGroup(tripId, 'visited', id)
  }
  // Edición del día: los cambios pasan por la misma cola que "visitado", así que
  // funcionan sin cobertura y se envían al volver la red.
  const [editing, setEditing] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const editStop = editId ? places.find(pl => pl.id === editId) ?? null : null
  const patchStop = (id: string, patch: Record<string, unknown>) => {
    mutate(tripId, { table: 'places', rowId: id, kind: 'update', patch })
    if (!isDemo) notifyGroup(tripId, 'plan')
  }
  const [startOpen, setStartOpen] = useState(false)
  const [startH, setStartH] = useState(9)
  const [startM, setStartM] = useState(0)
  const openStart = () => {
    setStartH(Math.floor(startMin / 60))
    setStartM(startMin % 60)
    setStartOpen(true)
  }
  const saveStart = () => {
    const value = startH * 60 + startM
    if (day && value !== startMin) {
      mutate(tripId, { table: 'trip_days', rowId: day.id, kind: 'update', patch: { day_start_min: value } })
      if (!isDemo) notifyGroup(tripId, 'plan')
    }
    setStartOpen(false)
  }
  const moveStop = (i: number, dir: -1 | 1) => {
    const j = i + dir
    if (j < 0 || j >= places.length) return
    // Se renumera el día entero: el orden guardado puede venir repetido o con huecos.
    const order = [...places]
    order[i] = places[j]
    order[j] = places[i]
    // Las dos que se cruzan recalculan su hora; el resto solo se renumera.
    const upper = places[Math.min(i, j)]
    const lower = places[Math.max(i, j)]
    // Solo se cruzan las horas si las dos son fijas; las calculadas se recolocan solas.
    const times = upper.pinned && lower.pinned ? retimeSwap(upper, lower) : null
    order.forEach((s, k) => {
      const retimed = times ? (s.id === upper.id ? times.upper : s.id === lower.id ? times.lower : null) : null
      if (retimed || s.sortOrder !== k) patchStop(s.id, { ...(retimed ?? {}), sort_order: k })
    })
  }
  const moveToDay = (id: string, dayId: string) => {
    const target = stopsOfDay(view, dayId)
    const last = target.reduce((max, s) => Math.max(max, s.sortOrder), -1)
    patchStop(id, { trip_day_id: dayId, sort_order: last + 1 })
  }
  const deleteStop = (id: string) => {
    mutate(tripId, { table: 'places', rowId: id, kind: 'delete' })
    if (!isDemo) notifyGroup(tripId, 'plan')
  }
  // Lluvia: propuesta de cruzar paradas al aire libre con otras bajo techo. El
  // interior/exterior sale de la guía de cada lugar; sin guía, no se sabe.
  const settings = useSettings(places.map(pl => pl.googlePlaceId ?? '').filter(Boolean))
  // Las paradas con entrada o reserva con hora no se mueven solas.
  const fixedIds = fixedStopIds(
    rawPlaces, day?.date ?? null, docs?.bookings ?? [],
    new Set(allFiles(docs).filter(f => f.parentType === 'place' && f.parentId).map(f => f.parentId as string)),
  )
  const replan = weather && rainyStops.length > 0
    ? proposeReplan(places.map(pl => ({
      id: pl.id, title: pl.title, time: pl.time, visited: pl.visited, sortOrder: pl.sortOrder, fixed: fixedIds.has(pl.id),
      setting: pl.googlePlaceId ? settings[pl.googlePlaceId] ?? null : null,
    })), weather)
    : null
  const [replanOpen, setReplanOpen] = useState(false)
  const applyReplan = () => {
    if (!replan) return
    replan.changes.forEach(c => patchStop(c.id, { start_time: `${c.toTime}:00`, sort_order: c.sortOrder }))
    setReplanOpen(false)
  }

  // Parada nueva al final del día; se crea en el móvil y se envía por la cola.
  const [adding, setAdding] = useState(false)
  const addStop = (input: { hit?: PlaceHit; title?: string }) => {
    if (!day) return
    const last = places.reduce((max, s) => Math.max(max, s.sortOrder), -1)
    const base = newStopRow({ id: newId(), tripId, dayId: day.id, sortOrder: last + 1, hit: input.hit ?? null, title: input.title, photoBase: PHOTO_BASE })
    // Quién la añadió, como hace la web (la demo no tiene usuario).
    const row = !isDemo && session?.user.id ? { ...base, added_by: session.user.id } : base
    mutate(tripId, { table: 'places', rowId: row.id, kind: 'insert', row })
    if (!isDemo) notifyGroup(tripId, 'plan')
  }

  // Grupo en vivo: quién guía y avisos de lo que hacen los demás. Solo tiene
  // sentido con más de una persona en el viaje.
  const live = useTripLive(tripId, !isDemo)
  const meId = session?.user.id ?? null
  const inGroup = !isDemo && live.members.length > 1
  const iGuide = live.guideId != null && live.guideId === meId
  const guideName = memberName(live.members, live.guideId)
  const [guideBusy, setGuideBusy] = useState(false)
  const [guideError, setGuideError] = useState<string | null>(null)
  const toggleGuide = async () => {
    if (guideBusy) return
    setGuideBusy(true)
    setGuideError(null)
    const res = iGuide ? await stopGuide(tripId) : await startGuide(tripId)
    setGuideBusy(false)
    if (!res.ok) {
      setGuideError(res.reason === 'offline' ? 'SIN CONEXIÓN · PRUEBA CUANDO VUELVA LA RED'
        : res.reason === 'forbidden' ? 'SOLO QUIEN PUEDE EDITAR EL VIAJE PUEDE GUIAR'
          : 'NO SE PUDO CAMBIAR EL GUÍA')
    }
  }
  // Avisos: se compara cada foto de las paradas con la anterior. Los cambios
  // hechos en este móvil no avisan; tampoco si el usuario va a su aire.
  const [notice, setNotice] = useState<string | null>(null)
  const prevStops = useRef<LiveStop[] | null>(null)
  const liveSig = isDemo ? '' : JSON.stringify(selectAllStops(view).map((pl): LiveStop => ({
    id: pl.id, title: pl.title, visited: pl.visited, visitedBy: pl.visitedBy, time: pl.time, sortOrder: pl.sortOrder,
  })))
  const noticeCtx = useRef({ meId, following: live.following, members: live.members, guideId: live.guideId })
  useEffect(() => {
    noticeCtx.current = { meId, following: live.following, members: live.members, guideId: live.guideId }
  })
  useEffect(() => {
    if (!liveSig) return
    const now = JSON.parse(liveSig) as LiveStop[]
    const before = prevStops.current
    prevStops.current = now
    const ctx = noticeCtx.current
    if (!before || before.length === 0 || !ctx.following || ctx.members.length < 2) return
    const mine = Date.now() - lastLocalEdit(tripId) < 4000
    const found = diffNotices(before, now, { meId: ctx.meId }).filter(n => n.kind === 'visited' || !mine)
    const seen = found.find(n => n.kind === 'visited')
    if (seen && seen.kind === 'visited') {
      const who = memberName(ctx.members, seen.by)
      const role = seen.by != null && seen.by === ctx.guideId ? 'GUÍA · ' : ''
      setNotice(`${role}${(who ?? 'ALGUIEN').toUpperCase()} MARCÓ ${seen.title.toUpperCase()}${seen.nextTitle ? ` · SIGUIENTE: ${seen.nextTitle.toUpperCase()}` : ''}`)
    } else if (found.length > 0) {
      setNotice('EL PLAN DEL VIAJE CAMBIÓ')
    }
  }, [liveSig, tripId])
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 8000)
    return () => clearTimeout(timer)
  }, [notice])

  const navUrl = next && !isDemo ? mapsUrl(next) : null
  const comoLlegar = () => { if (navUrl) void Linking.openURL(navUrl) }
  const navDisabled = !isDemo && navUrl == null

  const stat = (label: string, value: string, color?: string) => (
    <View style={{ flex: 1, backgroundColor: t.bg, padding: 10, gap: 3 }}>
      <Text style={{ fontFamily: font.mono, fontSize: 10, color: t.dim, letterSpacing: 0.6 }}>{label}</Text>
      <Text style={{ fontFamily: font.mono600, fontSize: 15, color: color ?? t.fg }}>{value}</Text>
    </View>
  )

  const status = pending > 0
    ? { text: `SIN ENVIAR · ${pending}`, color: t.warn }
    : dead.length > 0
      ? { text: `${dead.length} RECHAZADOS`, color: t.warn }
      : { text: 'AL DÍA', color: t.ok }

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={{ paddingTop: 6 + insets.top, paddingHorizontal: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Pressable accessibilityRole="button" onPress={goBack} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text style={{ fontFamily: font.mono600, fontSize: 13, color: t.fg, letterSpacing: 0.52 }}>← VIAJES</Text>
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
          <View style={{ width: 7, height: 7, backgroundColor: status.color }} />
          <Text style={{ fontFamily: font.mono600, fontSize: 11, color: status.color, letterSpacing: 0.66 }}>{status.text}</Text>
        </View>
      </View>

      {days.length > 1 ? (
        <View style={{ paddingTop: 4, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: t.line }}>
          <DayStrip days={days} index={dayIdx} onSelect={selectDay} />
        </View>
      ) : null}

      <ScrollView
        ref={list}
        style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1, paddingBottom: 20 }}
        scrollEventThrottle={64}
        onScroll={e => setUi(tripId, { hoyY: e.nativeEvent.contentOffset.y })}
        onContentSizeChange={(_w, h) => {
          // Al volver, la lista se recoloca donde estaba en cuanto tiene altura suficiente.
          if (restored.current || startY <= 0 || h < startY) return
          restored.current = true
          list.current?.scrollTo({ y: startY, animated: false })
        }}
      >
        <View style={{ paddingTop: 18, paddingHorizontal: 20, gap: 8 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 }}>
            <View style={{ gap: 6, flexShrink: 1 }}>
              <Text style={{ fontFamily: font.mono500, fontSize: 12, color: t.dim, letterSpacing: 0.72 }}>{dayLine}</Text>
              <Text accessibilityRole="header" style={{ fontFamily: font.cond700, fontSize: 40, lineHeight: 40, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.3 }}>
                {title}
                {isDemo && day?.cityJa ? <Text style={{ fontFamily: font.jp, fontSize: 24, fontWeight: '500', color: t.dim, textTransform: 'none' }}> {day.cityJa}</Text> : null}
              </Text>
            </View>
            {isDemo ? (
              <View style={{ alignItems: 'flex-end', gap: 4 }}>
                <Text style={{ fontFamily: font.mono600, fontSize: 24, color: t.fg }}>14°</Text>
                <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.warn, letterSpacing: 0.66 }}>LLUVIA 15–17</Text>
              </View>
            ) : tempText ? (
              <View style={{ alignItems: 'flex-end', gap: 4 }} accessible accessibilityLabel={`Clima: ${tempText}. ${rain ?? weatherText(weather?.code ?? null)}`}>
                <Text style={{ fontFamily: font.mono600, fontSize: nowTemp != null ? 24 : 17, color: t.fg }}>{tempText}</Text>
                <Text style={{ fontFamily: font.mono600, fontSize: 11, color: rain ? t.warn : t.dim, letterSpacing: 0.66 }}>{rain ?? weatherText(weather?.code ?? null)}</Text>
              </View>
            ) : null}
          </View>

          {places.length > 0 ? (
            <View style={{ gap: 7, paddingTop: 6 }} accessible accessibilityLabel={`${doneCount} de ${places.length} paradas hechas`}>
              <View style={{ flexDirection: 'row', gap: 3 }}>
                {places.map(pl => (
                  <View key={pl.id} style={{ flex: 1, height: 5, backgroundColor: pl.visited ? t.ok : pl === next ? t.accent : t.line }} />
                ))}
              </View>
              <Text style={{ fontFamily: font.mono, fontSize: 11, color: t.dim, letterSpacing: 0.66 }}>{pad2(doneCount)} / {pad2(places.length)} HECHAS</Text>
            </View>
          ) : null}
        </View>

        {/* Clima por horas: temperatura y probabilidad de lluvia de 07 a 22 */}
        {visitHours.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginTop: 14 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 4 }}>
            {visitHours.map(h => {
              const wet = (h.rainProb ?? 0) >= 50
              const current = isToday && h.hour === new Date().getHours()
              return (
                <View key={h.hour} accessible accessibilityLabel={`${h.hour} horas, ${h.temp != null ? Math.round(h.temp) : '--'} grados, lluvia ${h.rainProb ?? 0} por ciento`} style={{ width: 46, paddingVertical: 8, alignItems: 'center', gap: 4, backgroundColor: wet ? t.warnBg : t.panel, borderTopWidth: 2, borderTopColor: current ? t.accent : wet ? t.warn : t.panel }}>
                  <Text style={{ fontFamily: font.mono, fontSize: 10, color: wet ? t.warnText : t.dim, letterSpacing: 0.5 }}>{pad2(h.hour)}</Text>
                  <Text style={{ fontFamily: font.mono600, fontSize: 14, color: wet ? t.warnText : t.fg }}>{h.temp != null ? `${Math.round(h.temp)}°` : '--'}</Text>
                  <Text style={{ fontFamily: wet ? font.mono600 : font.mono, fontSize: 10, color: wet ? t.warn : t.dim }}>{h.rainProb != null ? `${Math.round(h.rainProb)}%` : '·'}</Text>
                </View>
              )
            })}
          </ScrollView>
        ) : null}

        {/* Grupo en vivo: quién guía, y seguirle o guiar */}
        {inGroup ? (
          <View style={{ marginTop: 14, marginHorizontal: 20, borderLeftWidth: 3, borderLeftColor: live.guideId ? t.accent : t.line, backgroundColor: t.panel, paddingVertical: 10, paddingHorizontal: 12, gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <View style={{ flexShrink: 1, gap: 3 }}>
                <Text style={{ fontFamily: font.mono, fontSize: 10, color: t.dim, letterSpacing: 0.6 }}>GRUPO · {live.members.length} PERSONAS</Text>
                <Text numberOfLines={1} style={{ fontFamily: font.mono600, fontSize: 13, color: t.fg, letterSpacing: 0.52 }}>
                  {iGuide ? 'ESTÁS GUIANDO' : live.guideId ? `GUÍA: ${(guideName ?? 'ALGUIEN DEL GRUPO').toUpperCase()}` : 'NADIE GUÍA AHORA'}
                </Text>
              </View>
              {live.guideId && !iGuide ? (
                <Pressable
                  accessibilityRole="switch"
                  accessibilityState={{ checked: live.following }}
                  accessibilityLabel="Seguir al guía"
                  onPress={() => setFollowing(tripId, !live.following)}
                  style={{ minHeight: 44, paddingHorizontal: 12, justifyContent: 'center', backgroundColor: live.following ? t.accent : t.bg, borderWidth: 1, borderColor: live.following ? t.accent : t.line }}
                >
                  <Text style={{ fontFamily: font.mono600, fontSize: 11, color: live.following ? t.onAccent : t.fg, letterSpacing: 0.88 }}>{live.following ? 'SIGUIENDO' : 'SEGUIR AL GUÍA'}</Text>
                </Pressable>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ disabled: guideBusy, busy: guideBusy }}
                  disabled={guideBusy}
                  onPress={() => { void toggleGuide() }}
                  style={{ minHeight: 44, paddingHorizontal: 12, justifyContent: 'center', backgroundColor: t.bg, borderWidth: 1, borderColor: t.line, opacity: guideBusy ? 0.5 : 1 }}
                >
                  <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.fg, letterSpacing: 0.88 }}>{iGuide ? 'DEJAR DE GUIAR' : 'GUIAR AL GRUPO'}</Text>
                </Pressable>
              )}
            </View>
            {guideError ? <Text accessibilityLiveRegion="polite" style={{ fontFamily: font.mono600, fontSize: 11, color: t.warn, letterSpacing: 0.66 }}>{guideError}</Text> : null}
          </View>
        ) : null}

        {next ? (
          <Enter key={next.id} style={{ marginTop: 18, marginHorizontal: 20, backgroundColor: t.panel, overflow: 'hidden' }}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Abrir ${next.title}`} onPress={() => openLugar(next.id)}>
              {next.photoUrl ? (
                <View style={{ height: 170, backgroundColor: t.photo }}>
                  <Image source={next.photoUrl} contentFit="cover" transition={250} style={{ flex: 1 }} accessible={false} />
                  <Scrim height={90} color={t.panel} />
                </View>
              ) : null}
              <View style={{ paddingHorizontal: 16, paddingTop: next.photoUrl ? 0 : 16, marginTop: next.photoUrl ? -13 : 0, gap: 12 }}>
                <Chip text={`SIGUIENTE · ${pad2(nextPos)}/${pad2(places.length)}`} bg={t.accent} fg={t.onAccent} />
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 }}>
                  <View style={{ gap: 4, flex: 1 }}>
                    {next.titleJa ? <Text style={{ fontFamily: font.jp, fontSize: 34, fontWeight: '700', lineHeight: 38, color: t.fg }}>{next.titleJa}</Text> : null}
                    <Text numberOfLines={3} style={{ fontFamily: font.cond700, fontSize: next.titleJa ? 22 : 30, lineHeight: next.titleJa ? 25 : 31, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.3 }}>{next.title}</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ fontFamily: font.mono600, fontSize: 40, lineHeight: 42, color: t.accentText }}>{next.time}</Text>
                    {next.walkMin != null ? <Text style={{ fontFamily: font.mono, fontSize: 12, color: t.dim, marginTop: 2 }}>{next.walkMin} MIN A PIE</Text> : null}
                  </View>
                </View>
              </View>
            </Pressable>

            <View style={{ padding: 16, paddingTop: 14, gap: 10 }}>
              {isDemo ? (
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {stat('PABELLÓN', '→ 18:00')}
                  {stat('ENTRADA', 'ADJUNTA', t.ok)}
                  {stat('GOSHUIN', 'SÍ · 500¥')}
                </View>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Tap accessibilityRole="button" disabled={navDisabled} onPress={comoLlegar} style={{ flex: 1.3, height: 54, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center', opacity: navDisabled ? 0.4 : 1 }}>
                  <Text numberOfLines={1} style={{ fontFamily: font.cond700, fontSize: 17, color: t.onAccent, textTransform: 'uppercase', letterSpacing: 0.68 }}>Cómo llegar</Text>
                </Tap>
                <Tap accessibilityRole="button" onPress={() => markVisited(next.id)} style={{ flex: 1, height: 54, borderWidth: 1.5, borderColor: t.fg, alignItems: 'center', justifyContent: 'center' }}>
                  <Text numberOfLines={1} style={{ fontFamily: font.cond700, fontSize: 17, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.68 }}>Visitado</Text>
                </Tap>
              </View>
            </View>
          </Enter>
        ) : places.length > 0 ? (
          <Enter style={{ marginTop: 18, marginHorizontal: 20, padding: 18, gap: 6, backgroundColor: t.panel, borderLeftWidth: 3, borderLeftColor: t.ok }}>
            <Text accessibilityRole="header" style={{ fontFamily: font.cond700, fontSize: 32, lineHeight: 34, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.3 }}>Día completo</Text>
            <Text style={{ fontFamily: font.mono, fontSize: 12, color: t.ok, letterSpacing: 0.6 }}>{pad2(places.length)} PARADAS HECHAS</Text>
          </Enter>
        ) : (
          <View style={{ marginTop: 18, marginHorizontal: 20, padding: 18, gap: 6, backgroundColor: t.panel, borderLeftWidth: 3, borderLeftColor: t.line }}>
            <Text style={{ fontFamily: font.cond700, fontSize: 24, color: t.fg, textTransform: 'uppercase' }}>Día sin paradas</Text>
            <Text style={{ fontFamily: font.sans, fontSize: 15, lineHeight: 24, color: t.body }}>Añade la primera desde aquí o desde la web.</Text>
            {day ? (
              <Tap accessibilityRole="button" onPress={() => setAdding(true)} style={{ marginTop: 8, height: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: t.accent }}>
                <Text style={{ fontFamily: font.mono600, fontSize: 18, color: t.onAccent }}>+</Text>
                <Text style={{ fontFamily: font.cond700, fontSize: 16, color: t.onAccent, textTransform: 'uppercase', letterSpacing: 0.8 }}>Añadir parada</Text>
              </Tap>
            ) : null}
          </View>
        )}

        {isDemo ? (
          <View style={{ marginTop: 12, marginHorizontal: 20, paddingVertical: 6, paddingHorizontal: 14, backgroundColor: t.warnBg, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <Text style={{ flexShrink: 1, fontFamily: font.sans, fontSize: 13, lineHeight: 17.55, color: t.warnText }}>Yasaka-jinja queda bajo la lluvia</Text>
            <Pressable accessibilityRole="link" style={{ minHeight: 44, justifyContent: 'center' }}>
              <Text style={{ fontFamily: font.mono600, fontSize: 12, color: t.warn, letterSpacing: 0.48 }}>REORDENAR</Text>
            </Pressable>
          </View>
        ) : null}

        {rainyStops.length > 0 ? (
          <View accessibilityRole="alert" style={{ marginTop: 12, marginHorizontal: 20, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: t.warnBg, borderLeftWidth: 3, borderLeftColor: t.warn, gap: 4 }}>
            <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.warn, letterSpacing: 0.66 }}>{rain ?? 'LLUVIA'}</Text>
            <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 18, color: t.warnText }}>
              {rainyStops.length === 1
                ? `${rainyStops[0].title} coincide con la lluvia.`
                : `${rainyStops.length} paradas coinciden con la lluvia: ${rainyStops.slice(0, 3).map(s => s.title).join(', ')}${rainyStops.length > 3 ? '…' : ''}.`}
            </Text>

            {/* Propuesta: cruzar paradas al aire libre con otras bajo techo en horas secas */}
            {replan && !replanOpen ? (
              <Pressable accessibilityRole="button" onPress={() => setReplanOpen(true)} style={{ minHeight: 40, justifyContent: 'center', alignSelf: 'flex-start' }}>
                <Text style={{ fontFamily: font.mono600, fontSize: 12, color: t.warn, letterSpacing: 0.6 }}>VER PROPUESTA PARA EVITARLA →</Text>
              </Pressable>
            ) : null}
            {replan && replanOpen ? (
              <View style={{ marginTop: 6, gap: 8 }}>
                <Text style={{ fontFamily: font.mono600, fontSize: 10, color: t.warn, letterSpacing: 1 }}>PROPUESTA: INTERCAMBIAR HORAS</Text>
                {replan.changes.map(c => (
                  <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Text numberOfLines={1} style={{ flex: 1, fontFamily: font.cond600, fontSize: 15, color: t.warnText, textTransform: 'uppercase' }}>{c.title}</Text>
                    <Text style={{ fontFamily: font.mono, fontSize: 12, color: t.warnText }}>{c.fromTime}</Text>
                    <Text style={{ fontFamily: font.mono600, fontSize: 12, color: t.warn }}>→ {c.toTime}</Text>
                  </View>
                ))}
                {replan.stillWet.length > 0 ? (
                  <Text style={{ fontFamily: font.sans, fontSize: 12, lineHeight: 17, color: t.warnText }}>
                    {replan.stillWet.length === 1 ? 'Una parada sigue bajo la lluvia: no hay hueco bajo techo para cambiarla.' : `${replan.stillWet.length} paradas siguen bajo la lluvia: no hay huecos bajo techo para cambiarlas.`}
                  </Text>
                ) : null}
                {replan.fixedWet.length > 0 ? (
                  <Text style={{ fontFamily: font.sans, fontSize: 12, lineHeight: 17, color: t.warnText }}>
                    {replan.fixedWet.length === 1 ? 'Una parada con entrada o reserva queda bajo la lluvia: no se mueve.' : `${replan.fixedWet.length} paradas con entrada o reserva quedan bajo la lluvia: no se mueven.`}
                  </Text>
                ) : null}
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 2 }}>
                  <Tap accessibilityRole="button" onPress={applyReplan} style={{ flex: 1.3, height: 46, alignItems: 'center', justifyContent: 'center', backgroundColor: t.warn }}>
                    <Text style={{ fontFamily: font.cond700, fontSize: 15, color: t.warnBg, textTransform: 'uppercase', letterSpacing: 0.75 }}>Aplicar</Text>
                  </Tap>
                  <Tap accessibilityRole="button" onPress={() => setReplanOpen(false)} style={{ flex: 1, height: 46, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: t.warn }}>
                    <Text style={{ fontFamily: font.cond700, fontSize: 15, color: t.warn, textTransform: 'uppercase', letterSpacing: 0.75 }}>Ahora no</Text>
                  </Tap>
                </View>
              </View>
            ) : null}
          </View>
        ) : null}

        {places.length > 0 ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingTop: 26, paddingBottom: 8 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Hora de salida del día: ${pad2(Math.floor(startMin / 60))}:${pad2(startMin % 60)}. Cambiar`} onPress={openStart} hitSlop={8} style={{ height: 32, paddingHorizontal: 10, justifyContent: 'center', borderWidth: 1, borderColor: t.accent }}>
              <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.accentText, letterSpacing: 0.88 }}>SALIDA {pad2(Math.floor(startMin / 60))}:{pad2(startMin % 60)}</Text>
            </Pressable>
            {plan.endMin != null ? <Text style={{ fontFamily: font.mono, fontSize: 11, color: t.dim, letterSpacing: 0.66 }}>FIN ~{pad2(Math.floor(Math.min(plan.endMin, 1439) / 60))}:{pad2(Math.min(plan.endMin, 1439) % 60)}</Text> : null}
            <View style={{ flex: 1, height: 1, backgroundColor: t.line }} />
            <Pressable accessibilityRole="button" accessibilityState={{ selected: editing }} onPress={() => setEditing(v => !v)} hitSlop={10} style={{ height: 32, paddingHorizontal: 12, justifyContent: 'center', backgroundColor: editing ? t.accent : t.panel }}>
              <Text style={{ fontFamily: font.mono600, fontSize: 11, color: editing ? t.onAccent : t.fg, letterSpacing: 0.88 }}>{editing ? 'LISTO' : 'EDITAR'}</Text>
            </Pressable>
          </View>
        ) : null}

        <View style={{ paddingHorizontal: 20 }}>
          {places.map((s, i) => {
            const done = s.visited
            const isNext = s === next
            const wet = !done && (s.tag === 'LLUVIA' || rainyStops.includes(s))
            const food = !done && s.kind === 'food'
            const doneBy = done && s.visitedBy !== meId ? memberName(live.members, s.visitedBy) : null
            const row = plan.rows[s.id]
            // Minutos de retraso sobre una hora fija, y encaje con el horario oficial del lugar.
            const lateMin = row?.lateAt && row.time ? minOf(row.lateAt) - minOf(row.time) : null
            const { fit, what } = !done && row?.time ? hoursOf(s, minOf(row.time), row.stayMin) : { fit: null, what: null }
            const subject = what ? `${what} · ` : ''
            const trouble = done || !row ? null
              : lateMin != null ? (lateMin <= 15 ? `VAS JUSTO · ~${lateMin} MIN TARDE` : `NO LLEGAS · ~${lateMin} MIN TARDE`)
                : row.clash ? `COINCIDE CON ${row.clash}`
                  : fit ? (fit.kind === 'closedDay' ? 'CERRADO ESE DÍA'
                    : fit.kind === 'early' ? `${subject}AÚN CERRADO · ABRE ${fit.opens}`
                      : fit.kind === 'late' ? `${subject}YA CERRADO · CERRÓ ${fit.closed}`
                        : `${subject}CIERRA ${fit.closes} · TE QUEDAN ${fit.leftMin} MIN`)
                    : row.overflow ? 'MUY TARDE PARA HOY' : null
            const detail = [fixedIds.has(s.id) ? 'CON RESERVA' : s.pinned ? 'HORA FIJA' : null, row ? stayLabel(row.stayMin) : null].filter(Boolean).join(' · ')
            const tag = done ? (doneBy ? `HECHO · ${doneBy.toUpperCase()}` : 'HECHO')
              : trouble ?? (isNext ? (wet ? 'SIGUIENTE · LLUVIA' : `SIGUIENTE · ${detail}`)
                : wet ? 'LLUVIA'
                  : s.tag ?? detail)
            const tagColor = done ? t.ok : trouble || wet ? t.warn : isNext ? t.accentText : t.dim
            const travel = row && row.travelMin != null && i < places.length - 1
              ? `${row.travelReal ? '' : '≈ '}${row.travelMin} MIN ${row.mode === 'WALKING' ? 'A PIE' : row.mode === 'DRIVING' ? 'EN COCHE' : row.mode === 'BICYCLING' ? 'EN BICI' : row.mode === 'TRANSIT' ? 'EN BUS' : row.mode ? 'EN TREN' : 'DE TRASLADO'}`
              : null
            // Tramo sin tiempo real (transporte en Japón): el horario exacto está en Google Maps.
            const after = places[i + 1]
            const legLink = travel && row && !row.travelReal && after && !isDemo ? legUrl(s, after, row.mode) : null
            return (
              <Enter key={s.id} index={i + 1}>
                <Pressable accessibilityRole="button" accessibilityLabel={editing ? `Editar ${s.title}` : `${s.time}. ${s.title}. ${tag}`} onPress={() => (editing ? setEditId(s.id) : openLugar(s.id))} style={{ minHeight: 62, flexDirection: 'row', alignItems: 'stretch' }}>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Hora de ${s.title}: ${s.time}, ${s.pinned ? 'fija' : 'calculada'}. Cambiar hora o duración`} onPress={() => setEditId(s.id)} style={{ width: 52, justifyContent: 'center' }}>
                    <Text style={{ fontFamily: s.pinned || isNext ? font.mono600 : font.mono, fontSize: 15, color: done ? t.done : s.pinned ? t.fg : t.body }}>{s.time}</Text>
                  </Pressable>
                  {/* Raíl: línea continua con un nodo cuadrado por parada */}
                  <View style={{ width: 22, alignItems: 'center', justifyContent: 'center' }}>
                    <View style={{ position: 'absolute', top: i === 0 ? '50%' : 0, bottom: i === places.length - 1 ? '50%' : 0, width: 1.5, backgroundColor: t.line }} />
                    <View style={{ width: isNext ? 12 : 9, height: isNext ? 12 : 9, backgroundColor: done ? t.ok : isNext ? t.accent : t.bg, borderWidth: done || isNext ? 0 : 1.5, borderColor: t.dim }} />
                  </View>
                  <View style={{ flex: 1, justifyContent: 'center', paddingLeft: 10, paddingVertical: 10, gap: 3 }}>
                    <Text numberOfLines={1} style={{ fontFamily: font.cond600, fontSize: 17, textTransform: 'uppercase', color: done ? t.done : food ? t.accentText : t.fg, textDecorationLine: done ? 'line-through' : 'none' }}>{s.title}</Text>
                    {tag ? <Text style={{ fontFamily: done || wet || isNext ? font.mono600 : font.mono, fontSize: 10, letterSpacing: 0.7, color: tagColor }}>{tag}</Text> : null}
                  </View>
                  {editing ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 8 }}>
                      {([[-1, '↑', 'Subir'], [1, '↓', 'Bajar']] as const).map(([dir, symbol, verb]) => {
                        const off = dir === -1 ? i === 0 : i === places.length - 1
                        return (
                          <Pressable key={symbol} accessibilityRole="button" accessibilityLabel={`${verb} ${s.title}`} disabled={off} onPress={() => moveStop(i, dir)} style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: t.panel, opacity: off ? 0.3 : 1 }}>
                            <Text style={{ fontFamily: font.mono600, fontSize: 17, color: t.fg }}>{symbol}</Text>
                          </Pressable>
                        )
                      })}
                      <Pressable accessibilityRole="button" accessibilityLabel={`Más opciones de ${s.title}`} onPress={() => setEditId(s.id)} style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: t.panel }}>
                        <Text style={{ fontFamily: font.mono600, fontSize: 17, color: t.accentText }}>⋯</Text>
                      </Pressable>
                    </View>
                  ) : s.photoUrl ? (
                    <View style={{ justifyContent: 'center', paddingLeft: 10 }}>
                      <Image source={s.photoUrl} contentFit="cover" transition={150} style={{ width: 46, height: 46, opacity: done ? 0.45 : 1 }} accessible={false} />
                    </View>
                  ) : null}
                </Pressable>
                {travel && !done ? (
                  legLink ? (
                    <Pressable accessibilityRole="link" accessibilityLabel={`Traslado a la siguiente parada: ${travel}. Ver el trayecto en Google Maps`} onPress={() => { void Linking.openURL(legLink) }} hitSlop={{ top: 8, bottom: 8 }} style={{ marginLeft: 84, paddingBottom: 6, flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      <Text style={{ fontFamily: font.mono, fontSize: 10, color: t.dim, letterSpacing: 0.7 }}>↓ {travel}</Text>
                      <Text style={{ fontFamily: font.mono600, fontSize: 10, color: t.accentText, letterSpacing: 0.7 }}>VER EN MAPS ↗</Text>
                    </Pressable>
                  ) : (
                    <Text accessibilityLabel={`Traslado a la siguiente parada: ${travel}`} style={{ marginLeft: 84, paddingBottom: 6, fontFamily: font.mono, fontSize: 10, color: t.dim, letterSpacing: 0.7 }}>↓ {travel}</Text>
                  )
                ) : null}
              </Enter>
            )
          })}
        </View>

        {editing && day ? (
          <Tap accessibilityRole="button" onPress={() => setAdding(true)} style={{ marginTop: 12, marginHorizontal: 20, height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, borderWidth: 1.5, borderColor: t.accent }}>
            <Text style={{ fontFamily: font.mono600, fontSize: 18, color: t.accentText }}>+</Text>
            <Text style={{ fontFamily: font.cond700, fontSize: 16, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.8 }}>Añadir parada</Text>
          </Tap>
        ) : null}

        {/* Solo demo: simula la red sin depender de la conexión real */}
        {isDemo ? (
          <Pressable accessibilityRole="button" onPress={() => setDemoNet(!online)} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 20, marginTop: 16 }}>
            <Text style={{ fontFamily: font.mono, fontSize: 11, color: t.dim }}>{online ? 'DEMO · RED: SÍ' : 'DEMO · RED: NO'}</Text>
          </Pressable>
        ) : null}
      </ScrollView>

      {notice ? (
        <Pressable accessibilityRole="alert" accessibilityLiveRegion="assertive" accessibilityHint="Toca para cerrar el aviso" onPress={() => setNotice(null)} style={{ minHeight: 48, paddingVertical: 10, paddingHorizontal: 20, justifyContent: 'center', backgroundColor: t.accent }}>
          <Text style={{ fontFamily: font.mono600, fontSize: 12, lineHeight: 17, color: t.onAccent, letterSpacing: 0.6 }}>{notice}</Text>
        </Pressable>
      ) : null}

      <TabBar active="hoy" bottom={insets.bottom} onPress={{
        mapa: () => {
          // El mapa abre en el día que se está viendo.
          if (day) setUi(tripId, { dayId: day.id })
          router.replace({ pathname: '/viaje/[tripId]/mapa', params: { tripId } })
        },
        viaje: () => router.replace({ pathname: '/viaje/[tripId]/plan', params: { tripId } }),
        entradas: () => router.replace({ pathname: '/viaje/[tripId]/entradas', params: { tripId } }),
      }} />

      {adding && day ? (
        <AddStop
          dayLabel={`DÍA ${pad2(day.number)}`}
          near={point}
          onClose={() => setAdding(false)}
          onAddHit={hit => addStop({ hit })}
          onAddManual={title => addStop({ title })}
        />
      ) : null}

      {/* Hora de salida del día: de ella cuelgan todas las horas calculadas */}
      <Modal visible={startOpen} transparent animationType="slide" onRequestClose={() => setStartOpen(false)} statusBarTranslucent>
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Pressable accessibilityLabel="Cerrar" onPress={() => setStartOpen(false)} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)' }} />
          <View style={{ backgroundColor: t.bg, borderTopWidth: 3, borderTopColor: t.accent, padding: 20, paddingBottom: 20 + insets.bottom, gap: 16 }}>
            <View style={{ gap: 4 }}>
              <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.dim, letterSpacing: 1.1 }}>SALIDA DEL DÍA</Text>
              <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: t.body }}>A qué hora sales del hotel. Las paradas sin hora fija se recolocan solas a partir de aquí.</Text>
            </View>
            <TimeGrid h={startH} m={startM} onChange={(h, m) => { setStartH(h); setStartM(m) }} />
            <Tap accessibilityRole="button" onPress={saveStart} style={{ height: 54, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: font.cond700, fontSize: 17, color: t.onAccent, textTransform: 'uppercase', letterSpacing: 0.68 }}>Guardar salida</Text>
            </Tap>
          </View>
        </View>
      </Modal>

      {editStop ? (
        <StopEditor
          key={editStop.id}
          stop={editStop}
          days={days}
          estimate={plan.rows[editStop.id]?.estimated ? plan.rows[editStop.id]?.time ?? null : null}
          autoStayMin={autoStayMin(editStop.title, editStop.category)}
          official={officialHours(editStop)}
          onClose={() => setEditId(null)}
          onPatch={patch => patchStop(editStop.id, patch)}
          onMoveDay={dayId => moveToDay(editStop.id, dayId)}
          onDelete={() => deleteStop(editStop.id)}
        />
      ) : null}
    </View>
  )
}
