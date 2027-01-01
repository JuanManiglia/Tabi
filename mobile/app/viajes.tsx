import { useCallback, useEffect, useState } from 'react'
import { Alert, Pressable, RefreshControl, Text, View, useWindowDimensions } from 'react-native'
import Animated from 'react-native-reanimated'
import { Image } from 'expo-image'
import { photoSource } from '../data/photos'
import { Redirect, useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { font, useTheme } from '../theme'
import { Chip, Enter, Flap, Scrim, Tap, useParallax } from '../ui'
import { signOut, unsentBeforeSignOut, useSession } from '../data/auth'
import { useAlbum } from '../data/album'
import { useCatalog } from '../data/catalog'
import { albumStats } from '@/lib/album/album'
import { deleteTrip, listTrips } from '../data/remote'
import { removeRecipe, uploadDrafts } from '../data/draft'
import type { TripSummary } from '../data/remote'
import { formatRange, localDateString, pad2 } from '../data/places'
import { pickFeaturedTrip, tripTiming } from '@/lib/trips/featured'
import type { TripTiming } from '@/lib/trips/featured'

const MONTHS = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC']
type Item = {
  trip: TripSummary; timing: TripTiming; days: number | null; status: string
}

function describe(trip: TripSummary, today: string): Item {
  const timing = tripTiming(trip, today)
  const status = timing.phase === 'undated' ? 'SIN FECHAS'
    : timing.phase === 'past' ? 'HECHO'
    : timing.phase === 'now' ? `EN CURSO · DÍA ${timing.dayNumber} DE ${timing.totalDays}`
    : timing.daysLeft === 1 ? 'SALE MAÑANA' : `FALTAN ${timing.daysLeft} DÍAS`
  return { trip, timing, days: timing.totalDays, status }
}

function cover(trip: TripSummary): string | null {
  return trip.cover_url && trip.cover_url.startsWith('http') ? trip.cover_url : null
}

export default function Viajes() {
  const t = useTheme()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const win = useWindowDimensions()
  const { onScroll, imageStyle } = useParallax()
  const { session, loading } = useSession()
  const [data, setData] = useState<{ trips: TripSummary[]; fromCache: boolean } | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const { dishes } = useCatalog()
  const album = useAlbum()

  // Antes de listar: lo creado sin cuenta en este móvil pasa a ser un viaje más.
  const load = useCallback(async () => {
    await uploadDrafts()
    setData(await listTrips())
  }, [])
  useEffect(() => { if (session) void load() }, [session, load])

  const onRefresh = async () => {
    setRefreshing(true)
    await load()
    setRefreshing(false)
  }
  const [leaving, setLeaving] = useState(false)
  const leave = async () => {
    await signOut()
    router.replace('/login')
  }
  // Salir borra lo guardado en el móvil: si queda algo sin enviar, se pregunta antes.
  const exit = async () => {
    if (leaving) return
    setLeaving(true)
    const unsent = await unsentBeforeSignOut()
    if (unsent === 0) { await leave(); return }
    Alert.alert(
      unsent === 1 ? 'Hay 1 cambio sin enviar' : `Hay ${unsent} cambios sin enviar`,
      'No han llegado al servidor. Si sales ahora se pierden. Con conexión se envían solos.',
      [
        { text: 'Quedarme', style: 'cancel', onPress: () => setLeaving(false) },
        { text: 'Salir y perderlos', style: 'destructive', onPress: () => { void leave() } },
      ],
      { cancelable: true, onDismiss: () => setLeaving(false) },
    )
  }
  const open = (id: string) => router.push({ pathname: '/viaje/[tripId]', params: { tripId: id } })

  // Eliminar un viaje: mantener pulsado y confirmar. No se puede deshacer.
  const [removing, setRemoving] = useState<string | null>(null)
  const remove = async (trip: TripSummary) => {
    setRemoving(trip.id)
    const result = await deleteTrip(trip.id)
    setRemoving(null)
    if (result === 'ok') {
      void removeRecipe(trip.id)
      setData(prev => (prev ? { ...prev, trips: prev.trips.filter(x => x.id !== trip.id) } : prev))
      return
    }
    Alert.alert(
      'No se ha eliminado',
      result === 'offline' ? 'Hace falta conexión para eliminar un viaje. Prueba de nuevo cuando la tengas.'
        : result === 'forbidden' ? 'Solo quien creó el viaje puede eliminarlo.'
        : 'El servidor no lo ha permitido. Prueba de nuevo en un momento.',
    )
  }
  const askRemove = (trip: TripSummary) => {
    if (removing) return
    Alert.alert(
      `¿Eliminar «${trip.title}»?`,
      'Se borra para todo el grupo, con sus días, paradas, reservas y gastos. No se puede deshacer.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Eliminar', style: 'destructive', onPress: () => { void remove(trip) } },
      ],
      { cancelable: true },
    )
  }

  if (!loading && !session) return <Redirect href="/login" />

  // «X / N» solo cuando se saben las dos cifras.
  const stats = album.ready && dishes.length > 0 ? albumStats(dishes, album.entries) : null

  const today = localDateString()
  const items = (data?.trips ?? []).map(trip => describe(trip, today))
  // Destacado: el viaje en curso; si no hay, el siguiente en salir.
  const featured = pickFeaturedTrip(data?.trips ?? [], today)
  const hero = items.find(i => i.trip === featured) ?? null
  const rest = items.filter(i => i !== hero)
  const byStart = (a: Item, b: Item) => (a.trip.start_date ?? '').localeCompare(b.trip.start_date ?? '')
  const later = rest.filter(i => i.timing.phase === 'now' || i.timing.phase === 'next').sort(byStart)
  const undated = rest.filter(i => i.timing.phase === 'undated')
  const past = rest.filter(i => i.timing.phase === 'past').sort((a, b) => byStart(b, a))

  const section = (label: string, count: number) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingTop: 30, paddingBottom: 12 }}>
      <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.dim, letterSpacing: 1.1 }}>{label}</Text>
      <View style={{ flex: 1, height: 1, backgroundColor: t.line }} />
      <Text style={{ fontFamily: font.mono, fontSize: 11, color: t.dim, letterSpacing: 0.44 }}>{pad2(count)}</Text>
    </View>
  )

  let order = 0
  const row = (item: Item, dimmed: boolean) => {
    const { trip } = item
    const src = cover(trip)
    const d = trip.start_date ? trip.start_date.slice(0, 10).split('-').map(Number) : null
    order += 1
    return (
      <Enter key={trip.id} index={order}>
        <Tap
          accessibilityRole="button"
          accessibilityLabel={`${trip.title}. ${item.status}`}
          accessibilityHint="Mantén pulsado para eliminarlo"
          onPress={() => open(trip.id)}
          onLongPress={() => askRemove(trip)}
          disabled={removing === trip.id}
          style={{
            opacity: removing === trip.id ? 0.4 : 1,
            flexDirection: 'row', alignItems: 'stretch', marginHorizontal: 20, marginBottom: 8, minHeight: 84,
            backgroundColor: t.panel, borderLeftWidth: 3, borderLeftColor: dimmed ? t.line : t.accent, overflow: 'hidden',
          }}
        >
          <View style={{ width: 66, alignItems: 'center', justifyContent: 'center', borderRightWidth: 1, borderRightColor: t.line }}>
            {d ? (
              <>
                <Text style={{ fontFamily: font.mono600, fontSize: 24, lineHeight: 28, color: dimmed ? t.done : t.fg }}>{pad2(d[2])}</Text>
                <Text style={{ fontFamily: font.mono, fontSize: 10, color: t.dim, letterSpacing: 0.6 }}>{MONTHS[d[1] - 1]} {String(d[0]).slice(2)}</Text>
              </>
            ) : (
              <Text style={{ fontFamily: font.mono600, fontSize: 24, color: t.dim }}>--</Text>
            )}
          </View>
          <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 12, gap: 6 }}>
            <Text numberOfLines={2} style={{ fontFamily: font.cond700, fontSize: 21, lineHeight: 23, color: dimmed ? t.body : t.fg, textTransform: 'uppercase', letterSpacing: 0.21 }}>{trip.title}</Text>
            <Text numberOfLines={1} style={{ fontFamily: font.mono, fontSize: 11, color: dimmed ? t.dim : t.accentText, letterSpacing: 0.44 }}>
              {item.status}{item.days ? ` · ${item.days} ${item.days === 1 ? 'DÍA' : 'DÍAS'}` : ''}
            </Text>
          </View>
          {src ? <Image source={photoSource(src, 250)} contentFit="cover" transition={200} style={{ width: 92, opacity: dimmed ? 0.5 : 1 }} accessible={false} /> : null}
        </Tap>
      </Enter>
    )
  }

  const heroSrc = hero ? cover(hero.trip) : null
  const heroRange = hero ? formatRange(hero.trip.start_date, hero.trip.end_date) : null
  // Cifra grande del destacado y su leyenda.
  const timing = hero?.timing
  const figure = timing?.phase === 'now' ? pad2(timing.dayNumber) : timing?.phase === 'next' ? pad2(timing.daysLeft) : null
  const figureLabel = timing?.phase === 'now' ? `DÍA ${timing.dayNumber} DE ${timing.totalDays}`
    : timing?.phase === 'next' ? (timing.daysLeft === 1 ? 'DÍA PARA SALIR' : 'DÍAS PARA SALIR') : ''
  // Letra del sistema grande: la cifra y su leyenda van una debajo de otra.
  const stacked = win.fontScale > 1.25
  const heroH = Math.round(Math.min(Math.max(win.height * 0.52, 340), 520))
  const topBarH = insets.top + 62

  const topBar = (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, paddingTop: insets.top + 10, paddingHorizontal: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
      <Text numberOfLines={1} style={{ flex: 1, fontFamily: font.mono600, fontSize: 12, color: t.fg, letterSpacing: 1.2 }}>TABI · {pad2(items.length)} {items.length === 1 ? 'VIAJE' : 'VIAJES'}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Crear un viaje nuevo" onPress={() => router.push('/crear')} style={{ minHeight: 44, justifyContent: 'center', paddingLeft: 16 }}>
        <Text style={{ fontFamily: font.mono600, fontSize: 12, color: t.accentText, letterSpacing: 0.48 }}>+ CREAR</Text>
      </Pressable>
      <Pressable accessibilityRole="button" disabled={leaving} onPress={() => { void exit() }} style={{ minHeight: 44, justifyContent: 'center', paddingLeft: 16, opacity: leaving ? 0.5 : 1 }}>
        <Text style={{ fontFamily: font.mono600, fontSize: 12, color: t.fg, letterSpacing: 0.48 }}>{leaving ? 'SALIENDO…' : 'SALIR'}</Text>
      </Pressable>
    </View>
  )

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + 28 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={t.dim} progressViewOffset={insets.top} />}
      >
        {hero ? (
          // Toda la tarjeta abre el viaje, como su fila. Para el lector de pantalla
          // no es un botón: taparía los dos de dentro.
          <Pressable
            accessible={false}
            onPress={() => open(hero.trip.id)}
            onLongPress={() => askRemove(hero.trip)}
            disabled={removing === hero.trip.id}
          >
            <View style={{ height: heroH, backgroundColor: t.panel, overflow: 'hidden' }}>
              {heroSrc ? (
                <Animated.View style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }, imageStyle]}>
                  <Image source={photoSource(heroSrc)} contentFit="cover" transition={300} style={{ flex: 1 }} accessible={false} />
                </Animated.View>
              ) : (
                // Sin portada: 旅 (tabi, "viaje") como marca de agua.
                <Text accessible={false} style={{ position: 'absolute', right: -40, top: insets.top + 10, fontFamily: font.jp, fontSize: 340, lineHeight: 380, fontWeight: '700', color: t.line }}>旅</Text>
              )}
              <Scrim height={topBarH + 50} to="up" />
              <Scrim height={Math.round(heroH * 0.66)} />
            </View>

            <Enter style={{ marginTop: -168, paddingHorizontal: 20, gap: 14 }}>
              <Chip text={hero.timing.phase === 'now' ? 'EN CURSO' : 'TU PRÓXIMO VIAJE'} bg={t.accent} fg={t.onAccent} />
              <Text accessibilityRole="header" numberOfLines={3} style={{ fontFamily: font.cond700, fontSize: 50, lineHeight: 49, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.25 }}>{hero.trip.title}</Text>
              <View style={{ flexDirection: stacked ? 'column' : 'row', alignItems: stacked ? 'flex-start' : 'flex-end', gap: stacked ? 8 : 14 }}>
                {figure ? <Flap value={figure} size={46} label={hero.status} /> : null}
                <View style={{ flex: stacked ? undefined : 1, gap: 5, paddingBottom: 3 }}>
                  <Text style={{ fontFamily: font.mono600, fontSize: 12, color: t.accentText, letterSpacing: 0.84 }}>{figureLabel}</Text>
                  <Text numberOfLines={stacked ? 2 : 1} style={{ fontFamily: font.mono, fontSize: 12, color: t.body, letterSpacing: 0.36 }}>
                    {(heroRange ?? '').toUpperCase()}{hero.timing.phase === 'next' && hero.days ? ` · ${hero.days} D` : ''}
                  </Text>
                </View>
              </View>
              <Tap
                accessibilityRole="button"
                accessibilityLabel={`Abrir ${hero.trip.title}`}
                onPress={() => open(hero.trip.id)}
                style={{ minHeight: 56, backgroundColor: t.accent, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, marginTop: 4 }}
              >
                <Text style={{ fontFamily: font.cond700, fontSize: 19, color: t.onAccent, textTransform: 'uppercase', letterSpacing: 0.76 }}>
                  {hero.timing.phase === 'now' ? 'Abrir hoy' : 'Abrir viaje'}
                </Text>
                <Text style={{ fontFamily: font.mono600, fontSize: 18, color: t.onAccent }}>→</Text>
              </Tap>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Eliminar ${hero.trip.title}`}
                disabled={removing === hero.trip.id}
                onPress={() => askRemove(hero.trip)}
                style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', opacity: removing === hero.trip.id ? 0.4 : 1 }}
              >
                <Text style={{ fontFamily: font.mono, fontSize: 11, color: t.dim, letterSpacing: 0.66 }}>{removing === hero.trip.id ? 'ELIMINANDO…' : 'ELIMINAR VIAJE'}</Text>
              </Pressable>
            </Enter>
          </Pressable>
        ) : (
          <View style={{ paddingTop: topBarH + 8, paddingHorizontal: 20, paddingBottom: 6 }}>
            <Text accessibilityRole="header" style={{ fontFamily: font.cond700, fontSize: 50, lineHeight: 50, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.25 }}>Viajes</Text>
          </View>
        )}

        {data?.fromCache ? (
          <View style={{ marginHorizontal: 20, marginTop: 16, paddingHorizontal: 12, paddingVertical: 9, backgroundColor: t.warnBg }}>
            <Text style={{ fontFamily: font.mono, fontSize: 11, color: t.warnText, letterSpacing: 0.44 }}>SIN CONEXIÓN · LISTA GUARDADA</Text>
          </View>
        ) : null}

        {data && items.length === 0 ? (
          <View style={{ marginHorizontal: 20, marginTop: 16, padding: 20, gap: 8, backgroundColor: t.panel, borderLeftWidth: 3, borderLeftColor: t.accent }}>
            <Text style={{ fontFamily: font.cond700, fontSize: 24, color: t.fg, textTransform: 'uppercase' }}>Sin viajes todavía</Text>
            <Text style={{ fontFamily: font.sans, fontSize: 15, lineHeight: 24, color: t.body }}>Crea el primero en la web y aparecerá aquí.</Text>
          </View>
        ) : null}

        {hero ? (
          // Con tarjeta, el resto va en una sola lista: cada fila ya dice su estado.
          rest.length > 0 ? <>{section('OTROS VIAJES', rest.length)}{[...later, ...undated].map(i => row(i, false))}{past.map(i => row(i, true))}</> : null
        ) : (
          <>
            {undated.length > 0 ? <>{section('SIN FECHAS', undated.length)}{undated.map(i => row(i, false))}</> : null}
            {past.length > 0 ? <>{section('HECHOS', past.length)}{past.map(i => row(i, true))}</> : null}
          </>
        )}
        {rest.length > 0 ? (
          <Text style={{ paddingHorizontal: 20, paddingTop: 10, fontFamily: font.mono, fontSize: 10, color: t.dim, letterSpacing: 0.6 }}>MANTÉN PULSADO UN VIAJE PARA ELIMINARLO</Text>
        ) : null}
        <Tap
          accessibilityRole="button"
          accessibilityLabel={stats ? `Álbum de comidas, ${stats.tasted} de ${stats.total} probados` : 'Álbum de comidas'}
          onPress={() => router.push('/album')}
          style={{ marginHorizontal: 20, marginTop: 24, minHeight: 56, paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: t.line }}
        >
          <Text style={{ flex: 1, fontFamily: font.cond700, fontSize: 17, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.51 }}>Álbum de comidas{stats ? ` · ${stats.tasted} / ${stats.total}` : ''}</Text>
          <Text style={{ fontFamily: font.mono600, fontSize: 16, color: t.accentText }}>→</Text>
        </Tap>
        {topBar}
      </Animated.ScrollView>
    </View>
  )
}
