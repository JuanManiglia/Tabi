import { useEffect, useState } from 'react'
import { Linking, Pressable, ScrollView, Text, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { font, useTheme } from '../../../theme'
import { DEMO_TRIP_ID, setDemoNet } from '../../../data/demo'
import { mutate, refresh, useTrip } from '../../../data/tripStore'
import { subscribeTrip } from '../../../data/remote'
import { useSession } from '../../../data/auth'
import { formatDayDate, mapsUrl, pad2, pickDayIndex, selectDays, stopsOfDay } from '../../../data/places'

const tabs = ['Hoy', 'Mapa', 'Viaje', 'Entradas']

export default function Hoy() {
  const t = useTheme()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { tripId } = useLocalSearchParams<{ tripId: string }>()
  const isDemo = tripId === DEMO_TRIP_ID
  const { session } = useSession()
  const { view, pending, dead, online } = useTrip(tripId)
  const [dayOverride, setDayOverride] = useState<number | null>(null)

  // Viaje real: una descarga al abrir y escucha de cambios mientras la pantalla vive.
  useEffect(() => {
    if (isDemo) return
    void refresh(tripId)
    return subscribeTrip(tripId)
  }, [tripId, isDemo])

  const days = selectDays(view)
  const dayIdx = Math.min(Math.max(dayOverride ?? pickDayIndex(days), 0), Math.max(days.length - 1, 0))
  const day = days[dayIdx]
  const places = stopsOfDay(view, day?.id ?? null)
  const next = places.find(pl => !pl.visited)
  const nextPos = next ? places.indexOf(next) + 1 : 0
  const others = places.filter(pl => pl !== next)

  const dateLabel = formatDayDate(day?.date ?? null)
  const dayLine = day ? `DÍA ${pad2(day.number)} / ${pad2(day.total)}${dateLabel ? ` · ${dateLabel}` : ''}` : 'SIN DÍAS'
  const title = !day ? 'Viaje' : isDemo ? (day.city ?? 'Viaje') : (day.title ?? `DÍA ${day.number}`)

  const openLugar = (id: string) => router.push({ pathname: '/viaje/[tripId]/lugar', params: { tripId, id } })
  const goBack = () => router.replace(session ? '/viajes' : '/login')
  const markVisited = (id: string) =>
    mutate(tripId, {
      table: 'places', rowId: id, kind: 'update',
      patch: { visited_at: new Date().toISOString(), visited_by: isDemo ? 'demo' : (session?.user.id ?? null) },
    })
  const navUrl = next && !isDemo ? mapsUrl(next) : null
  const comoLlegar = () => { if (navUrl) void Linking.openURL(navUrl) }
  const navDisabled = !isDemo && navUrl == null

  const stat = (label: string, value: string, color?: string) => (
    <View style={{ flex: 1, backgroundColor: t.panel, padding: 10, gap: 3 }}>
      <Text style={{ fontFamily: font.mono, fontSize: 10, color: t.dim, letterSpacing: 0.6 }}>{label}</Text>
      <Text style={{ fontFamily: font.mono600, fontSize: 15, color: color ?? t.fg }}>{value}</Text>
    </View>
  )

  const arrow = (label: string, symbol: string, to: number) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => setDayOverride(to)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: font.mono600, fontSize: 16, color: t.fg }}>{symbol}</Text>
    </Pressable>
  )
  const multi = days.length > 1

  const status = pending > 0
    ? { text: `SIN ENVIAR · ${pending}`, color: t.warn }
    : dead.length > 0
      ? { text: `${dead.length} RECHAZADOS`, color: t.warn }
      : { text: 'AL DÍA', color: t.dim }

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={{ paddingTop: 8 + insets.top, paddingHorizontal: 20, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: t.line }}>
        <Pressable accessibilityRole="button" onPress={goBack} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
          <Text style={{ fontFamily: font.mono600, fontSize: 13, color: t.fg, letterSpacing: 0.52 }}>← VIAJES</Text>
        </Pressable>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <View style={{ gap: 4, flexShrink: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: multi ? -14 : 0 }}>
              {multi ? (dayIdx > 0 ? arrow('Día anterior', '‹', dayIdx - 1) : <View style={{ width: 44, height: 44 }} />) : null}
              <Text style={{ fontFamily: font.mono500, fontSize: 12, color: t.dim, letterSpacing: 0.72 }}>{dayLine}</Text>
              {multi && dayIdx < days.length - 1 ? arrow('Día siguiente', '›', dayIdx + 1) : null}
            </View>
            <Text accessibilityRole="header" style={{ fontFamily: font.cond700, fontSize: 34, lineHeight: 34, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.34 }}>
              {title}
              {isDemo && day?.cityJa ? <Text style={{ fontFamily: font.jp, fontSize: 22, fontWeight: '500', color: t.dim, textTransform: 'none' }}> {day.cityJa}</Text> : null}
            </Text>
          </View>
          {isDemo ? (
            <View style={{ alignItems: 'flex-end', gap: 4 }}>
              <Text style={{ fontFamily: font.mono600, fontSize: 22, color: t.fg }}>14°</Text>
              <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.warn, letterSpacing: 0.66 }}>LLUVIA 15–17</Text>
            </View>
          ) : null}
        </View>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }}>
        <View style={{ paddingTop: 16, paddingHorizontal: 20, paddingBottom: 18, gap: 12, borderBottomWidth: 1, borderBottomColor: t.line }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            {next ? (
              <Text style={{ fontFamily: font.mono600, fontSize: 11, letterSpacing: 0.88, color: t.onAccent, backgroundColor: t.accent, paddingVertical: 4, paddingHorizontal: 8 }}>SIGUIENTE · {pad2(nextPos)}/{pad2(places.length)}</Text>
            ) : <View />}
            <Text style={{ fontFamily: font.mono, fontSize: 12, color: status.color }}>{status.text}</Text>
          </View>

          {next ? (
            <>
              <Pressable accessibilityRole="button" accessibilityLabel={`Abrir ${next.title}`} onPress={() => openLugar(next.id)} style={{ minHeight: 44, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 }}>
                <View style={{ gap: 4, flexShrink: 1 }}>
                  {next.titleJa ? <Text style={{ fontFamily: font.jp, fontSize: 34, fontWeight: '700', lineHeight: 37, color: t.fg }}>{next.titleJa}</Text> : null}
                  <Text style={{ fontFamily: font.cond600, fontSize: 22, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.44 }}>{next.title}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ fontFamily: font.mono600, fontSize: 40, lineHeight: 40, color: t.accentText }}>{next.time}</Text>
                  {next.walkMin != null ? <Text style={{ fontFamily: font.mono, fontSize: 12, color: t.dim, marginTop: 4 }}>{next.walkMin} MIN A PIE</Text> : null}
                </View>
              </Pressable>

              {isDemo ? (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {stat('PABELLÓN', '→ 18:00')}
                  {stat('ENTRADA', 'ADJUNTA', t.ok)}
                  {stat('GOSHUIN', 'SÍ · 500¥')}
                </View>
              ) : null}

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Pressable accessibilityRole="button" disabled={navDisabled} onPress={comoLlegar} style={{ flex: 1.3, height: 52, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center', opacity: navDisabled ? 0.4 : 1 }}>
                  <Text style={{ fontFamily: font.cond700, fontSize: 17, color: t.onAccent, textTransform: 'uppercase', letterSpacing: 0.68 }}>Cómo llegar</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={() => markVisited(next.id)} style={{ flex: 1, height: 52, borderWidth: 1, borderColor: t.fg, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontFamily: font.cond700, fontSize: 17, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.68 }}>Visitado</Text>
                </Pressable>
              </View>
            </>
          ) : places.length > 0 ? (
            <Text accessibilityRole="header" style={{ fontFamily: font.cond700, fontSize: 34, lineHeight: 37, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.34 }}>DÍA COMPLETO</Text>
          ) : null}
        </View>

        {isDemo ? (
          <View style={{ paddingVertical: 10, paddingHorizontal: 20, backgroundColor: t.warnBg, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <Text style={{ flexShrink: 1, fontFamily: font.sans, fontSize: 13, lineHeight: 17.55, color: t.warnText }}>Yasaka-jinja queda bajo la lluvia</Text>
            <Pressable accessibilityRole="link" style={{ minHeight: 44, justifyContent: 'center' }}>
              <Text style={{ fontFamily: font.mono600, fontSize: 12, color: t.warn, letterSpacing: 0.48 }}>REORDENAR</Text>
            </Pressable>
          </View>
        ) : null}

        {places.length === 0 ? (
          <Text style={{ paddingHorizontal: 20, paddingTop: 16, fontFamily: font.mono, fontSize: 12, color: t.dim, letterSpacing: 0.72 }}>SIN PARADAS</Text>
        ) : null}

        <View style={{ paddingHorizontal: 20 }}>
          {others.map((s, i) => {
            const done = s.visited
            const rain = !done && s.tag === 'LLUVIA'
            const food = !done && s.kind === 'food'
            const tag = done ? 'HECHO' : s.tag ?? (s.walkMin != null ? `${s.walkMin} MIN` : '')
            return (
              <Pressable key={s.id} accessibilityRole="button" onPress={() => openLugar(s.id)} style={{ height: 50, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: i < others.length - 1 ? 1 : 0, borderBottomColor: t.line }}>
                <Text style={{ width: 56, fontFamily: font.mono, fontSize: 15, color: done ? t.done : t.fg }}>{s.time}</Text>
                <Text numberOfLines={1} style={{ flex: 1, fontFamily: font.cond600, fontSize: 16, textTransform: 'uppercase', color: done ? t.done : food ? t.accentText : t.fg }}>{s.title}</Text>
                <Text style={{
                  fontFamily: done || rain ? font.mono600 : font.mono, fontSize: 11, letterSpacing: 0.66,
                  color: done ? t.ok : rain ? t.warn : t.dim,
                }}>{tag}</Text>
              </Pressable>
            )
          })}
        </View>

        {/* Solo demo: simula la red sin depender de la conexión real */}
        {isDemo ? (
          <Pressable accessibilityRole="button" onPress={() => setDemoNet(!online)} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 20, marginTop: 16 }}>
            <Text style={{ fontFamily: font.mono, fontSize: 11, color: t.dim }}>{online ? 'DEMO · RED: SÍ' : 'DEMO · RED: NO'}</Text>
          </Pressable>
        ) : null}
      </ScrollView>

      <View accessibilityRole="tablist" style={{ height: 64 + insets.bottom, paddingBottom: insets.bottom, borderTopWidth: 1, borderTopColor: t.line, flexDirection: 'row' }}>
        {tabs.map((label, i) => (
          <Pressable key={label} accessibilityRole="tab" accessibilityState={{ selected: i === 0 }} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: i === 0 ? t.fg : undefined }}>
            <Text style={{ fontFamily: font.cond700, fontSize: 14, textTransform: 'uppercase', letterSpacing: 0.84, color: i === 0 ? t.bg : t.fg }}>{label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  )
}
