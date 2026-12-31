import { Pressable, ScrollView, Text, View } from 'react-native'
import { font, useTheme } from '../../theme'

export type RouteSegment = { key: string; name: string; days: number; excursion: boolean }

// El viaje entero en una franja: un tramo por ciudad, tan ancho como sus días.
// Con muchas ciudades cada tramo conserva 44 de ancho y la franja se desplaza.
export function RouteStrip({ segments, onPress }: { segments: RouteSegment[]; onPress: (key: string) => void }) {
  const t = useTheme()
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ flexGrow: 1, gap: 2 }}>
      {segments.map(s => (
        <Pressable
          key={s.key}
          accessibilityRole="button"
          accessibilityLabel={`${s.name}, ${s.days === 1 ? '1 día' : `${s.days} días`}${s.excursion ? ', excursión' : ''}. Ir a su primer día`}
          onPress={() => onPress(s.key)}
          style={{ flexGrow: s.days, flexBasis: 0, minWidth: 44, gap: 4 }}
        >
          <View style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: t.panel, borderTopWidth: 3, borderTopColor: s.excursion ? t.dim : t.accent }}>
            <Text style={{ fontFamily: font.mono600, fontSize: 13, color: t.fg }}>{s.days}</Text>
          </View>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ textAlign: 'center', fontFamily: font.mono600, fontSize: 10, color: t.dim, letterSpacing: 0.8 }}>{s.name.slice(0, 3).toUpperCase()}</Text>
        </Pressable>
      ))}
    </ScrollView>
  )
}
