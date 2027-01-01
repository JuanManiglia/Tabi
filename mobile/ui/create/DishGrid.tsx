import { useMemo, useState } from 'react'
import type { ReactElement } from 'react'
import { Pressable, SectionList, Text, View, useWindowDimensions } from 'react-native'
import { Image } from 'expo-image'
import type { CatalogDish, DishKind } from '@/lib/create/types'
import { photoSource } from '../../data/photos'
import { font, useTheme } from '../../theme'
import { DISH_KIND } from './dishKind'

export type DishCity = { city: string; name: string; dishes: CatalogDish[] }

const FILTERS: { key: DishKind | null; text: string }[] = [
  { key: null, text: 'TODO' }, { key: 'plato', text: 'PLATOS' }, { key: 'dulce', text: 'DULCES' }, { key: 'bebida', text: 'BEBIDAS' },
]
const SIDE = 20
const GAP = 6

// Todos los platos de las ciudades del viaje, en losas. Tocar elige; mantener
// pulsado enseña qué es. Va virtualizada: pueden ser más de cien.
export function DishGrid({ cities, chosen, onToggle, onPeek, header, big }: {
  cities: DishCity[]
  chosen: string[]
  onToggle: (id: string) => void
  onPeek: (dish: CatalogDish) => void
  header: ReactElement
  big: boolean
}) {
  const t = useTheme()
  const win = useWindowDimensions()
  const [filter, setFilter] = useState<DishKind | null>(null)
  const columns = big ? 2 : 3
  const size = Math.floor((win.width - SIDE * 2 - GAP * (columns - 1)) / columns)
  const picked = useMemo(() => new Set(chosen), [chosen])

  // SectionList no sabe de columnas: cada elemento de la lista es una fila.
  const sections = useMemo(() => cities.map(c => {
    const shown = filter ? c.dishes.filter(d => d.kind === filter) : c.dishes
    const data: CatalogDish[][] = []
    for (let i = 0; i < shown.length; i += columns) data.push(shown.slice(i, i + columns))
    return { city: c.city, name: c.name, total: c.dishes.length, ids: c.dishes.map(d => d.id), data }
  }).filter(s => s.data.length > 0), [cities, filter, columns])

  const tile = (d: CatalogDish) => {
    const on = picked.has(d.id)
    return (
      <Pressable
        key={d.id}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: on }}
        accessibilityLabel={`${d.name}. ${DISH_KIND[d.kind].toLowerCase()}. ${d.why}`}
        onPress={() => onToggle(d.id)}
        onLongPress={() => onPeek(d)}
        style={{ width: size, height: size, overflow: 'hidden', backgroundColor: d.photoUrl ? t.photo : t.panel, justifyContent: d.photoUrl ? 'flex-end' : 'center' }}
      >
        {d.photoUrl ? (
          <>
            <Image source={photoSource(d.photoUrl, 330)} recyclingKey={d.id} contentFit="cover" transition={120} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} accessible={false} />
            <View style={{ paddingHorizontal: 7, paddingBottom: 6, paddingTop: 28, experimental_backgroundImage: 'linear-gradient(to top, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.6) 55%, rgba(0,0,0,0) 100%)' }}>
              <Text style={{ fontFamily: font.mono600, fontSize: 9, color: '#DAD7D0', letterSpacing: 0.7 }}>{DISH_KIND[d.kind]}</Text>
              <Text numberOfLines={3} style={{ fontFamily: font.cond700, fontSize: 14, lineHeight: 16, color: '#F2F0EA', textTransform: 'uppercase', letterSpacing: 0.3 }}>{d.name}</Text>
            </View>
          </>
        ) : (
          <View style={{ paddingHorizontal: 6, gap: 4, alignItems: 'center' }}>
            <Text style={{ fontFamily: font.mono600, fontSize: 9, color: t.dim, letterSpacing: 0.7 }}>{DISH_KIND[d.kind]}</Text>
            <Text numberOfLines={3} style={{ fontFamily: font.cond700, fontSize: 14, lineHeight: 16, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.3, textAlign: 'center' }}>{d.name}</Text>
          </View>
        )}
        {on ? (
          <>
            <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderWidth: 3, borderColor: t.accent }} />
            <View pointerEvents="none" style={{ position: 'absolute', top: 3, right: 3, width: 22, height: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: t.accent }}>
              <View style={{ width: 12, height: 7, marginTop: -3, borderLeftWidth: 2.5, borderBottomWidth: 2.5, borderColor: t.onAccent, transform: [{ rotate: '-45deg' }] }} />
            </View>
          </>
        ) : null}
      </Pressable>
    )
  }

  const filters = (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}>
      {FILTERS.map(f => {
        const on = filter === f.key
        return (
          <Pressable key={f.text} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setFilter(f.key)} style={{ minWidth: 44, minHeight: 44, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.fg : t.panel }}>
            <Text style={{ fontFamily: font.mono600, fontSize: 10, color: on ? t.bg : t.fg, letterSpacing: 0.8 }}>{f.text}</Text>
          </Pressable>
        )
      })}
    </View>
  )
  const top = <View style={{ gap: 10, paddingBottom: 4 }}>{header}{filters}</View>

  return (
    <View style={{ flex: 1 }}>
      {/* Con letra grande la cabecera se desplaza con la lista para dejarle sitio */}
      {big ? null : <View style={{ paddingHorizontal: SIDE }}>{top}</View>}
      <SectionList
        sections={sections}
        keyExtractor={row => row[0].id}
        extraData={picked}
        stickySectionHeadersEnabled={false}
        initialNumToRender={8}
        contentContainerStyle={{ paddingHorizontal: SIDE, paddingBottom: 12 }}
        ListHeaderComponent={big ? top : undefined}
        ListEmptyComponent={<Text style={{ paddingTop: 16, fontFamily: font.sans, fontSize: 14, lineHeight: 20, color: t.body }}>No hay nada de este tipo en tus ciudades. Puedes seguir.</Text>}
        renderSectionHeader={({ section }) => (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 10, paddingBottom: 8 }}>
            <Text accessibilityRole="header" style={{ fontFamily: font.mono600, fontSize: 11, color: t.dim, letterSpacing: 0.9 }}>{section.name.toUpperCase()} · {section.ids.filter(id => picked.has(id)).length} DE {section.total}</Text>
            <View style={{ flex: 1, height: 1, backgroundColor: t.line }} />
          </View>
        )}
        renderItem={({ item }) => <View style={{ flexDirection: 'row', gap: GAP, marginBottom: GAP }}>{item.map(tile)}</View>}
      />
    </View>
  )
}
