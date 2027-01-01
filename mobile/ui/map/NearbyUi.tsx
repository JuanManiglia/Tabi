import { Pressable, ScrollView, Text, View } from 'react-native'
import { font, useTheme } from '../../theme'
import { Tap } from '../index'
import { formatDistance } from '@/lib/places/nearby'
import type { Poi, PoiGroup } from '@/lib/places/nearby'

const FILTERS: [PoiGroup | null, string][] = [
  [null, 'TODO'], ['food', 'COMIDA'], ['temple', 'TEMPLOS'], ['shop', 'TIENDAS'], ['view', 'MIRADORES Y PARQUES'], ['culture', 'CULTURA'],
]

// Fichas de filtro sobre el mapa.
export function PoiFilters({ value, onChange }: { value: PoiGroup | null; onChange: (g: PoiGroup | null) => void }) {
  const t = useTheme()
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="radiogroup" contentContainerStyle={{ paddingHorizontal: 14, gap: 6 }}>
      {FILTERS.map(([group, text]) => {
        const on = value === group
        return (
          <Pressable key={text} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => onChange(group)} style={{ height: 44, minWidth: 44, justifyContent: 'center' }}>
            <View style={{ height: 34, paddingHorizontal: 10, justifyContent: 'center', alignItems: 'center', backgroundColor: on ? t.fg : t.bg, borderWidth: 1, borderColor: on ? t.fg : t.line }}>
              <Text style={{ fontFamily: font.mono600, fontSize: 10, color: on ? t.bg : t.fg, letterSpacing: 0.8 }}>{text}</Text>
            </View>
          </Pressable>
        )
      })}
    </ScrollView>
  )
}

// Tarjeta del punto elegido, sobre la barra de pestañas.
export function PointCard({ poi, distanceM, canAdd, onAdd, onClose, onHeight }: {
  poi: Poi
  distanceM: number | null
  canAdd: boolean
  onAdd: (kind: 'stop' | 'via') => void
  onClose: () => void
  onHeight: (h: number) => void
}) {
  const t = useTheme()
  const kicker = distanceM == null ? poi.label : `${poi.label} · ${formatDistance(distanceM)} DE TU RUTA`
  const button = (kind: 'stop' | 'via', text: string, a11y: string) => (
    <Tap accessibilityRole="button" accessibilityLabel={a11y} accessibilityState={{ disabled: !canAdd }} disabled={!canAdd} onPress={() => onAdd(kind)} style={{ flex: kind === 'via' ? 1.3 : 1, height: 46, alignItems: 'center', justifyContent: 'center', opacity: canAdd ? 1 : 0.4, backgroundColor: kind === 'stop' ? t.accent : undefined, borderWidth: kind === 'via' ? 1.5 : 0, borderColor: t.fg }}>
      <Text numberOfLines={1} style={{ fontFamily: font.cond700, fontSize: 15, color: kind === 'stop' ? t.onAccent : t.fg, textTransform: 'uppercase', letterSpacing: 0.6 }}>{text}</Text>
    </Tap>
  )
  return (
    <View onLayout={e => onHeight(e.nativeEvent.layout.height)} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, minHeight: 118, backgroundColor: t.panel, borderTopWidth: 2, borderTopColor: t.fg, paddingHorizontal: 20, paddingTop: 4, paddingBottom: 10, gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View accessible accessibilityLiveRegion="polite" style={{ flex: 1, gap: 2 }}>
          <Text numberOfLines={1} style={{ fontFamily: font.mono600, fontSize: 10, color: t.dim, letterSpacing: 0.8 }}>{kicker}</Text>
          <Text numberOfLines={2} style={{ fontFamily: font.cond700, fontSize: 20, lineHeight: 23, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.3 }}>{poi.name}</Text>
          {poi.nameJa ? <Text numberOfLines={1} accessibilityLanguage="ja-JP" style={{ fontFamily: font.jp, fontSize: 13, color: t.dim }}>{poi.nameJa}</Text> : null}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar la tarjeta del punto" onPress={onClose} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: font.mono600, fontSize: 18, color: t.fg }}>×</Text>
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {button('stop', '+ Parada', `Añadir ${poi.name} como parada`)}
        {button('via', '+ Punto de guía', `Añadir ${poi.name} como punto de guía`)}
      </View>
    </View>
  )
}
