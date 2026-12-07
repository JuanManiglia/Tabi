import { Linking, Pressable, ScrollView, Text, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { font, useTheme } from '../../../theme'
import { DEMO_TRIP_ID } from '../../../data/demo'
import { mutate, useTrip } from '../../../data/tripStore'
import { useSession } from '../../../data/auth'
import { CATEGORY_LABEL, mapsUrl, pad2, pickDayIndex, selectAllStops, selectDays, stopsOfDay } from '../../../data/places'

export default function Lugar() {
  const t = useTheme()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { tripId, id } = useLocalSearchParams<{ tripId: string; id?: string }>()
  const isDemo = tripId === DEMO_TRIP_ID
  const { session } = useSession()
  const { view } = useTrip(tripId)
  const all = selectAllStops(view)
  const days = selectDays(view)
  const fallbackDay = days[pickDayIndex(days)]
  const found = all.find(pl => pl.id === id)
  const dayStops = stopsOfDay(view, found ? found.dayId : (fallbackDay?.id ?? null))
  const place = found ?? dayStops.find(pl => !pl.visited) ?? dayStops[0]
  if (!place) return <View style={{ flex: 1, backgroundColor: t.bg }} />
  const places = found ? dayStops : stopsOfDay(view, place.dayId)
  const pos = places.indexOf(place)
  const prev = places[pos - 1]
  const nextPlace = places[pos + 1]
  const visited = place.visited
  const navUrl = isDemo ? null : mapsUrl(place)
  const navDisabled = !isDemo && navUrl == null
  const toggleVisited = () =>
    mutate(tripId, {
      table: 'places', rowId: place.id, kind: 'update',
      patch: visited
        ? { visited_at: null, visited_by: null }
        : { visited_at: new Date().toISOString(), visited_by: isDemo ? 'demo' : (session?.user.id ?? null) },
    })
  const goTo = (pid: string) => router.replace({ pathname: '/viaje/[tripId]/lugar', params: { tripId, id: pid } })
  const comoLlegar = () => { if (navUrl) void Linking.openURL(navUrl) }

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

  const categoryLabel = isDemo ? 'TEMPLO · HIGASHIYAMA' : (place.category ? (CATEGORY_LABEL[place.category] ?? 'OTRO') : null)

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: insets.top, flexGrow: 1 }}>
        <View style={{ paddingTop: 20, paddingHorizontal: 20, paddingBottom: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: t.line }}>
          <Pressable accessibilityRole="button" onPress={() => router.back()} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ fontFamily: font.mono600, fontSize: 13, color: t.fg, letterSpacing: 0.52 }}>← HOY</Text>
          </Pressable>
          <Text style={mono(12, { color: t.dim, letterSpacing: 0.72 })}>PARADA {pad2(pos + 1)} / {pad2(places.length)}</Text>
        </View>

        <View style={{ padding: 20, gap: 14, borderBottomWidth: 1, borderBottomColor: t.line }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
            <View style={{ gap: 6, flexShrink: 1 }}>
              {categoryLabel ? <Text style={mono(11, { color: t.dim, letterSpacing: 0.88 })}>{categoryLabel}</Text> : null}
              {place.titleJa ? <Text style={{ fontFamily: font.jp, fontSize: 52, fontWeight: '700', lineHeight: 55, color: t.fg }}>{place.titleJa}</Text> : null}
              <Text accessibilityRole="header" style={{ fontFamily: font.cond700, fontSize: 26, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.52 }}>{place.title}</Text>
            </View>
            {isDemo ? (
              <Pressable accessibilityRole="button" style={{ height: 44, paddingHorizontal: 14, borderWidth: 1, borderColor: t.fg, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontFamily: font.mono600, fontSize: 12, color: t.fg, letterSpacing: 0.48 }}>ENSEÑAR</Text>
              </Pressable>
            ) : null}
          </View>
          {isDemo ? (
            <View style={{ flexDirection: 'row', gap: 8, height: 132 }}>
              <View style={{ flex: 2, backgroundColor: t.photo, justifyContent: 'flex-end', padding: 10 }}>
                <Text style={mono(10, { color: t.photoText, letterSpacing: 0.4 })}>FOTO · ESCENARIO DE MADERA</Text>
              </View>
              <View style={{ flex: 1, backgroundColor: t.map, justifyContent: 'flex-end', padding: 10 }}>
                <Text style={mono(10, { color: t.mapText, letterSpacing: 0.4 })}>MAPA</Text>
              </View>
            </View>
          ) : null}
          {!isDemo && place.address ? <Text style={body}>{place.address}</Text> : null}
          {!isDemo && place.notes ? <Text style={body}>{place.notes}</Text> : null}
        </View>

        {isDemo ? (
          <>
            <View style={{ paddingHorizontal: 20 }}>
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

        <View style={{ flex: 1 }} />
      </ScrollView>

      <View style={{ paddingTop: 12, paddingHorizontal: 20, paddingBottom: 16 + insets.bottom, borderTopWidth: 1, borderTopColor: t.line, gap: 8 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {/* Etiqueta y minutos en dos textos de una línea: juntos se partían en pantallas estrechas */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={place.walkMin != null ? `Cómo llegar, ${place.walkMin} minutos` : 'Cómo llegar'}
            disabled={navDisabled}
            onPress={comoLlegar}
            style={{ flex: 1.6, height: 54, backgroundColor: t.accent, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, gap: 8, opacity: navDisabled ? 0.4 : 1 }}
          >
            <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: font.cond700, fontSize: 17, color: t.onAccent, textTransform: 'uppercase', letterSpacing: 0.68 }}>Cómo llegar</Text>
            {place.walkMin != null ? <Text numberOfLines={1} style={{ fontFamily: font.mono600, fontSize: 13, color: t.onAccent }}>{place.walkMin} MIN</Text> : null}
          </Pressable>
          <Pressable accessibilityRole="button" onPress={toggleVisited} style={{ flex: 1, height: 54, borderWidth: 1, borderColor: t.fg, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: font.cond700, fontSize: 17, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.68 }}>{visited ? 'Deshacer' : 'Visitado'}</Text>
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {prev ? (
            <Pressable accessibilityRole="button" onPress={() => goTo(prev.id)} style={{ minHeight: 44, justifyContent: 'center' }}>
              <Text style={mono(12, { color: t.dim, letterSpacing: 0.48 })}>← {pad2(pos)} {prev.title.toUpperCase()}</Text>
            </Pressable>
          ) : <View />}
          {nextPlace ? (
            <Pressable accessibilityRole="button" onPress={() => goTo(nextPlace.id)} style={{ minHeight: 44, justifyContent: 'center' }}>
              <Text style={mono(12, { color: t.dim, letterSpacing: 0.48 })}>{pad2(pos + 2)} {nextPlace.title.toUpperCase()} →</Text>
            </Pressable>
          ) : <View />}
        </View>
      </View>
    </View>
  )
}
