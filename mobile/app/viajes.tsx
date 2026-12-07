import { useCallback, useEffect, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import { Redirect, useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { font, useTheme } from '../theme'
import { signOut, useSession } from '../data/auth'
import { listTrips } from '../data/remote'
import type { TripSummary } from '../data/remote'
import { formatRange } from '../data/places'

export default function Viajes() {
  const t = useTheme()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { session, loading } = useSession()
  const [data, setData] = useState<{ trips: TripSummary[]; fromCache: boolean } | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async () => { setData(await listTrips()) }, [])
  useEffect(() => { if (session) void load() }, [session, load])

  const onRefresh = async () => {
    setRefreshing(true)
    await load()
    setRefreshing(false)
  }
  const exit = async () => {
    await signOut()
    router.replace('/login')
  }

  if (!loading && !session) return <Redirect href="/login" />

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={{ paddingTop: 26 + insets.top, paddingHorizontal: 20, paddingBottom: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', borderBottomWidth: 1, borderBottomColor: t.line }}>
        <Text accessibilityRole="header" style={{ fontFamily: font.cond700, fontSize: 34, lineHeight: 34, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.34 }}>Viajes</Text>
        <Pressable accessibilityRole="button" onPress={exit} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text style={{ fontFamily: font.mono600, fontSize: 12, color: t.dim, letterSpacing: 0.48 }}>SALIR</Text>
        </Pressable>
      </View>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + 16 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={t.dim} />}
      >
        {data?.fromCache ? (
          <Text style={{ paddingHorizontal: 20, paddingTop: 12, fontFamily: font.mono, fontSize: 11, color: t.warn, letterSpacing: 0.44 }}>SIN CONEXIÓN · LISTA GUARDADA</Text>
        ) : null}
        {data && data.trips.length === 0 ? (
          <View style={{ paddingHorizontal: 20, paddingTop: 24, gap: 6 }}>
            <Text style={{ fontFamily: font.mono, fontSize: 12, color: t.dim, letterSpacing: 0.72 }}>SIN VIAJES</Text>
            <Text style={{ fontFamily: font.sans, fontSize: 15, lineHeight: 24, color: t.body }}>Crea uno en la web.</Text>
          </View>
        ) : null}
        <View style={{ paddingHorizontal: 20 }}>
          {(data?.trips ?? []).map((trip, i, all) => {
            const range = formatRange(trip.start_date, trip.end_date)
            return (
              <Pressable
                key={trip.id}
                accessibilityRole="button"
                onPress={() => router.push({ pathname: '/viaje/[tripId]', params: { tripId: trip.id } })}
                style={{ height: 64, justifyContent: 'center', gap: 4, borderBottomWidth: i < all.length - 1 ? 1 : 0, borderBottomColor: t.line }}
              >
                <Text numberOfLines={1} style={{ fontFamily: font.cond600, fontSize: 18, color: t.fg, textTransform: 'uppercase' }}>{trip.title}</Text>
                {range ? <Text style={{ fontFamily: font.mono, fontSize: 11, color: t.dim, letterSpacing: 0.44 }}>{range}</Text> : null}
              </Pressable>
            )
          })}
        </View>
      </ScrollView>
    </View>
  )
}
