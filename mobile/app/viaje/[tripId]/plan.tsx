import { useEffect, useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { Image } from 'expo-image'
import { photoSource } from '../../../data/photos'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { font, useTheme } from '../../../theme'
import { Enter, TabBar, Tap } from '../../../ui'
import { ViaRow } from '../../../ui/map/ViaRow'
import { ViaSheet } from '../../../ui/map/ViaSheet'
import { DEMO_TRIP_ID } from '../../../data/demo'
import { refresh, useTrip } from '../../../data/tripStore'
import { getTripSummary, subscribeTrip } from '../../../data/remote'
import { getDraftMeta, loadRecipe } from '../../../data/draft'
import { isDraftTrip } from '../../../data/tripStore'
import type { TripSummary } from '../../../data/remote'
import { useSession } from '../../../data/auth'
import { CITIES } from '@/lib/create/cities'
import { setUi } from '../../../data/uiState'
import { formatDayDate, formatRange, localDateString, pad2, routeOfDay, selectAllStops, selectDays } from '../../../data/places'

// Pestaña Viaje: el itinerario entero, un bloque por día.
export default function Plan() {
  const t = useTheme()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { tripId } = useLocalSearchParams<{ tripId: string }>()
  const isDemo = tripId === DEMO_TRIP_ID
  const { session } = useSession()
  const { view } = useTrip(tripId)
  const [trip, setTrip] = useState<TripSummary | null>(null)
  // Solo los viajes creados deslizando en este móvil guardan sus respuestas.
  const [canReplan, setCanReplan] = useState(false)
  const [viaId, setViaId] = useState<string | null>(null)

  useEffect(() => {
    if (isDemo) return
    void (isDraftTrip(tripId) ? getDraftMeta(tripId) : getTripSummary(tripId)).then(setTrip)
    void refresh(tripId)
    void loadRecipe(tripId).then(found => setCanReplan(found != null))
    return subscribeTrip(tripId)
  }, [tripId, isDemo])

  const days = selectDays(view)
  // Ciudades del catálogo que salen en los títulos de los días: abren el álbum ya filtrado
  const albumCities = CITIES.filter(c => days.some(d => (d.title ?? d.city ?? '').toLowerCase().indexOf(c.name.toLowerCase()) >= 0)).map(c => c.key).join(',')
  const stops = selectAllStops(view)
  const today = localDateString()
  const doneTotal = stops.filter(s => s.visited).length
  const range = trip ? formatRange(trip.start_date, trip.end_date) : null
  const title = isDemo ? 'Japón · demo' : (trip?.title ?? 'Viaje')

  const openDay = (dayId: string) => {
    setUi(tripId, { dayId, hoyY: 0, mapStopId: null })
    router.replace({ pathname: '/viaje/[tripId]', params: { tripId } })
  }
  const goBack = () => router.replace(session ? '/viajes' : '/login')

  const total = (label: string, value: string, first?: boolean) => (
    <View style={{ flex: 1, paddingVertical: 12, paddingHorizontal: 12, gap: 4, borderLeftWidth: first ? 0 : 1, borderLeftColor: t.line }}>
      <Text style={{ fontFamily: font.mono, fontSize: 10, color: t.dim, letterSpacing: 1 }}>{label}</Text>
      <Text style={{ fontFamily: font.mono600, fontSize: 20, color: t.fg }}>{value}</Text>
    </View>
  )

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={{ paddingTop: 6 + insets.top, paddingHorizontal: 20 }}>
        <Pressable accessibilityRole="button" onPress={goBack} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
          <Text style={{ fontFamily: font.mono600, fontSize: 13, color: t.fg, letterSpacing: 0.52 }}>← VIAJES</Text>
        </Pressable>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, paddingBottom: 24 }}>
        <View style={{ paddingHorizontal: 20, paddingTop: 8, gap: 8 }}>
          {range ? <Text style={{ fontFamily: font.mono500, fontSize: 12, color: t.dim, letterSpacing: 0.72 }}>{range.toUpperCase()}</Text> : null}
          <Text accessibilityRole="header" style={{ fontFamily: font.cond700, fontSize: 40, lineHeight: 40, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.3 }}>{title}</Text>
        </View>

        <View style={{ marginTop: 16, marginHorizontal: 20, flexDirection: 'row', backgroundColor: t.panel }}>
          {total('DÍAS', pad2(days.length), true)}
          {total('PARADAS', pad2(stops.length))}
          {total('HECHAS', pad2(doneTotal))}
        </View>

        {canReplan ? (
          <Tap
            accessibilityRole="button"
            accessibilityLabel="Replanificar: volver al borrador para cambiar ciudades, días o lugares"
            onPress={() => router.push({ pathname: '/crear', params: { replan: tripId } })}
            style={{ marginTop: 8, marginHorizontal: 20, minHeight: 52, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: t.panel, borderLeftWidth: 3, borderLeftColor: t.accent }}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontFamily: font.mono600, fontSize: 12, color: t.fg, letterSpacing: 0.9 }}>REPLANIFICAR</Text>
              <Text style={{ fontFamily: font.sans, fontSize: 12, lineHeight: 16, color: t.dim }}>Cambia ciudades, días o lugares sin empezar de cero.</Text>
            </View>
            <Text style={{ fontFamily: font.mono600, fontSize: 14, color: t.accentText }}>→</Text>
          </Tap>
        ) : null}

        <Tap
          accessibilityRole="button"
          accessibilityLabel="Álbum de comidas: marca lo que vas probando"
          onPress={() => router.push(albumCities ? { pathname: '/album', params: { cities: albumCities } } : { pathname: '/album' })}
          style={{ marginTop: 8, marginHorizontal: 20, minHeight: 52, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: t.panel, borderLeftWidth: 3, borderLeftColor: t.line }}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontFamily: font.mono600, fontSize: 12, color: t.fg, letterSpacing: 0.9 }}>ÁLBUM DE COMIDAS</Text>
            <Text style={{ fontFamily: font.sans, fontSize: 12, lineHeight: 16, color: t.dim }}>Marca lo que vas probando y ponle nota.</Text>
          </View>
          <Text style={{ fontFamily: font.mono600, fontSize: 14, color: t.accentText }}>→</Text>
        </Tap>

        {days.length === 0 ? (
          <View style={{ marginTop: 16, marginHorizontal: 20, padding: 18, gap: 6, backgroundColor: t.panel, borderLeftWidth: 3, borderLeftColor: t.line }}>
            <Text style={{ fontFamily: font.cond700, fontSize: 24, color: t.fg, textTransform: 'uppercase' }}>Viaje sin días</Text>
            <Text style={{ fontFamily: font.sans, fontSize: 15, lineHeight: 24, color: t.body }}>Planifícalo en la web; aparecerá aquí.</Text>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingTop: 26, paddingBottom: 10 }}>
            <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.dim, letterSpacing: 1.1 }}>ITINERARIO</Text>
            <View style={{ flex: 1, height: 1, backgroundColor: t.line }} />
          </View>
        )}

        {days.map((d, i) => {
          const dayStops = stops.filter(s => s.dayId === d.id)
          const done = dayStops.filter(s => s.visited).length
          const complete = dayStops.length > 0 && done === dayStops.length
          const isToday = d.date === today
          const dateLabel = formatDayDate(d.date)
          const name = isDemo ? (d.city ?? `Día ${d.number}`) : (d.title ?? `Día ${d.number}`)
          const thumbs = dayStops.filter(s => s.photoUrl).slice(0, 4)
          return (
            <Enter key={d.id} index={i}>
              <Tap
                accessibilityRole="button"
                accessibilityLabel={`Día ${d.number}. ${name}. ${done} de ${dayStops.length} paradas hechas`}
                onPress={() => openDay(d.id)}
                style={{ marginHorizontal: 20, marginBottom: 8, flexDirection: 'row', backgroundColor: t.panel, borderLeftWidth: 3, borderLeftColor: isToday ? t.accent : complete ? t.ok : t.line }}
              >
                <View style={{ width: 62, alignItems: 'center', justifyContent: 'center', paddingVertical: 14, borderRightWidth: 1, borderRightColor: t.line, gap: 2 }}>
                  <Text style={{ fontFamily: font.mono600, fontSize: 24, lineHeight: 28, color: complete ? t.done : t.fg }}>{pad2(d.number)}</Text>
                  <Text style={{ fontFamily: isToday ? font.mono600 : font.mono, fontSize: 10, letterSpacing: 0.6, color: isToday ? t.accentText : t.dim }}>{isToday ? 'HOY' : (dateLabel?.split(' ')[0] ?? 'DÍA')}</Text>
                </View>
                <View style={{ flex: 1, paddingHorizontal: 14, paddingVertical: 12, gap: 8 }}>
                  <View style={{ gap: 3 }}>
                    {dateLabel ? <Text style={{ fontFamily: font.mono, fontSize: 11, color: t.dim, letterSpacing: 0.66 }}>{dateLabel}</Text> : null}
                    <Text numberOfLines={2} style={{ fontFamily: font.cond700, fontSize: 21, lineHeight: 23, color: complete ? t.body : t.fg, textTransform: 'uppercase', letterSpacing: 0.21 }}>{name}</Text>
                  </View>
                  {dayStops.length > 0 ? (
                    <>
                      <View style={{ flexDirection: 'row', gap: 3 }}>
                        {dayStops.map(s => <View key={s.id} style={{ flex: 1, height: 4, backgroundColor: s.visited ? t.ok : t.line }} />)}
                      </View>
                      <Text numberOfLines={1} style={{ fontFamily: font.mono, fontSize: 11, color: complete ? t.ok : t.dim, letterSpacing: 0.44 }}>
                        {complete ? 'COMPLETO' : `${pad2(done)} / ${pad2(dayStops.length)} HECHAS`}{/* Sin horas puestas no se enseña un hueco vacío */}{dayStops[0].time !== '--:--' ? ` · ${dayStops[0].time}${dayStops.length > 1 && dayStops[dayStops.length - 1].time !== '--:--' ? ` → ${dayStops[dayStops.length - 1].time}` : ''}` : ''}
                      </Text>
                    </>
                  ) : (
                    <Text style={{ fontFamily: font.mono, fontSize: 11, color: t.dim, letterSpacing: 0.44 }}>SIN PARADAS</Text>
                  )}
                  {thumbs.length > 0 ? (
                    <View style={{ flexDirection: 'row', gap: 4 }}>
                      {thumbs.map(s => <Image key={s.id} source={photoSource(s.photoUrl, 250)} contentFit="cover" transition={150} style={{ width: 44, height: 44, opacity: complete ? 0.5 : 1 }} accessible={false} />)}
                    </View>
                  ) : null}
                </View>
              </Tap>
              {/* Puntos de guía del día: fuera de la tarjeta, cada uno abre sus opciones */}
              {routeOfDay(view, d.id).filter(s => s.via).map(v => (
                <View key={v.id} style={{ marginHorizontal: 20, marginTop: -6, marginBottom: 8 }}>
                  <ViaRow via={v} onPress={() => setViaId(v.id)} />
                </View>
              ))}
            </Enter>
          )
        })}
      </ScrollView>

      {viaId ? <ViaSheet tripId={tripId} viaId={viaId} onClose={() => setViaId(null)} /> : null}

      <TabBar active="viaje" bottom={insets.bottom} onPress={{
        hoy: () => router.replace({ pathname: '/viaje/[tripId]', params: { tripId } }),
        mapa: () => router.replace({ pathname: '/viaje/[tripId]/mapa', params: { tripId } }),
        entradas: () => router.replace({ pathname: '/viaje/[tripId]/entradas', params: { tripId } }),
      }} />
    </View>
  )
}
