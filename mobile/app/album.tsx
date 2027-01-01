import { useEffect, useMemo, useState } from 'react'
import { Pressable, SectionList, Text, View, useWindowDimensions } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { albumStats, sections, type AlbumCard } from '@/lib/album/album'
import { cityOf } from '@/lib/create/cities'
import { orderCities } from '@/lib/create/deck'
import { useAlbum } from '../data/album'
import { useCatalog } from '../data/catalog'
import { font, useTheme } from '../theme'
import { Flap, Tap } from '../ui'
import { DishCard } from '../ui/album/DishCard'
import { DishSheet } from '../ui/album/DishSheet'

const GAP = 6

// Álbum de comidas, estilo cromos. `?cities=osaka,kioto` añade el filtro «solo mi viaje».
export default function Album() {
  const t = useTheme()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const win = useWindowDimensions()
  const params = useLocalSearchParams<{ cities?: string }>()
  const catalog = useCatalog()
  const album = useAlbum()
  const [mine, setMine] = useState(true)
  const [openId, setOpenId] = useState<string | null>(null)
  const [retrying, setRetrying] = useState(false)
  useEffect(() => { setRetrying(false) }, [catalog.places])

  const big = win.fontScale > 1.25
  const columns = big ? 2 : 3
  const cardWidth = Math.floor((win.width - 40 - GAP * (columns - 1)) / columns)

  const tripCities = typeof params.cities === 'string' ? params.cities.split(',').map(c => c.trim()).filter(Boolean) : []
  const hasTrip = catalog.dishes.some(d => tripCities.includes(d.city))
  const onlyTrip = hasTrip && mine
  const tripKey = tripCities.join(',')
  const dishes = useMemo(
    () => (onlyTrip ? catalog.dishes.filter(d => tripKey.split(',').includes(d.city)) : catalog.dishes),
    [catalog.dishes, onlyTrip, tripKey],
  )
  const stats = albumStats(dishes, album.entries)
  const list = useMemo(() => sections(dishes, album.entries, orderCities(Array.from(new Set(dishes.map(d => d.city))))), [dishes, album.entries])
  const rows = useMemo(() => list.map(s => {
    const data: AlbumCard[][] = []
    for (let i = 0; i < s.cards.length; i += columns) data.push(s.cards.slice(i, i + columns))
    return { ...s, data }
  }), [list, columns])
  const openCard = list.flatMap(s => s.cards).find(c => c.dish.id === openId) ?? null

  const back = () => (router.canGoBack() ? router.back() : router.replace('/viajes'))
  const label = { fontFamily: font.mono600, fontSize: 11, color: t.dim, letterSpacing: 0.88 } as const
  const ready = album.ready && catalog.dishes.length > 0

  const header = (
    <View style={{ paddingHorizontal: 20, paddingBottom: 4 }}>
      <Text accessibilityRole="header" style={{ fontFamily: font.cond700, fontSize: 30, lineHeight: 34, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.6 }}>Álbum de comidas</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 8 }}>
        <Flap value={String(stats.tasted).padStart(3, '0')} size={28} label={`${stats.tasted} de ${stats.total} platos probados`} />
        <Text style={label}>DE {stats.total} PROBADOS</Text>
      </View>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Progreso del álbum"
        accessibilityValue={{ min: 0, max: stats.total, now: stats.tasted }}
        style={{ marginTop: 10, height: 6, backgroundColor: t.line }}
      >
        <View style={{ height: 6, width: `${stats.total ? (100 * stats.tasted) / stats.total : 0}%`, backgroundColor: t.accent }} />
      </View>
      {hasTrip ? (
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: GAP, marginTop: 12 }}>
          {[{ only: false, text: 'Todo Japón' }, { only: true, text: 'Solo mi viaje' }].map(o => {
            const selected = o.only === mine
            return (
              <Tap
                key={o.text}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => setMine(o.only)}
                style={{ flex: 1, minHeight: 44, paddingHorizontal: 8, paddingVertical: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? t.fg : t.panel }}
              >
                <Text style={{ fontFamily: font.cond700, fontSize: 14, color: selected ? t.bg : t.fg, textTransform: 'uppercase', letterSpacing: 0.84, textAlign: 'center' }}>{o.text}</Text>
              </Tap>
            )
          })}
        </View>
      ) : null}
    </View>
  )

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Atrás" onPress={back} style={{ minWidth: 44, minHeight: 44, justifyContent: 'center' }}>
          <Text style={{ fontFamily: font.mono600, fontSize: 13, color: t.fg, letterSpacing: 1.04 }}>← ATRÁS</Text>
        </Pressable>
        <Text style={label}>JAPÓN</Text>
      </View>

      {ready ? (
        <SectionList
          sections={rows}
          keyExtractor={row => row[0].dish.id}
          stickySectionHeadersEnabled={false}
          ListHeaderComponent={header}
          contentContainerStyle={{ paddingBottom: insets.bottom + 28 }}
          renderSectionHeader={({ section }) => {
            const name = cityOf(section.city)?.name ?? section.city
            return (
              <View accessible accessibilityRole="header" accessibilityLabel={`${name}, ${section.tasted} de ${section.total} probados`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8 }}>
                <Text style={label}>{name.toUpperCase()} · {section.tasted} / {section.total}</Text>
                <View style={{ flex: 1, height: 1, backgroundColor: t.line }} />
              </View>
            )
          }}
          renderItem={({ item }) => (
            <View style={{ flexDirection: 'row', gap: GAP, paddingHorizontal: 20, marginBottom: GAP }}>
              {item.map(card => <DishCard key={card.dish.id} card={card} width={cardWidth} big={big} onPress={() => setOpenId(card.dish.id)} />)}
            </View>
          )}
        />
      ) : catalog.loading || !album.ready || retrying ? (
        <Text accessibilityLiveRegion="polite" style={[label, { paddingHorizontal: 20, paddingTop: 24 }]}>CARGANDO PLATOS…</Text>
      ) : (
        <View style={{ marginHorizontal: 20, marginTop: 16, padding: 20, gap: 12, backgroundColor: t.panel, borderLeftWidth: 3, borderLeftColor: t.accent }}>
          <Text accessibilityRole="header" style={{ fontFamily: font.cond700, fontSize: 24, color: t.fg, textTransform: 'uppercase' }}>No hay platos que enseñar</Text>
          <Text style={{ fontFamily: font.sans, fontSize: 15, lineHeight: 24, color: t.body }}>No se ha podido descargar el catálogo. Comprueba la conexión y vuelve a probar.</Text>
          <Tap accessibilityRole="button" onPress={() => { setRetrying(true); catalog.reload() }} style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: t.accent }}>
            <Text style={{ fontFamily: font.cond700, fontSize: 17, color: t.onAccent, textTransform: 'uppercase', letterSpacing: 0.68 }}>Reintentar</Text>
          </Tap>
        </View>
      )}

      {openCard ? (
        <DishSheet
          key={openCard.dish.id}
          card={openCard}
          onSave={rating => { album.mark(openCard.dish.id, rating); setOpenId(null) }}
          onRemove={() => { album.unmark(openCard.dish.id); setOpenId(null) }}
          onClose={() => setOpenId(null)}
        />
      ) : null}
    </View>
  )
}
