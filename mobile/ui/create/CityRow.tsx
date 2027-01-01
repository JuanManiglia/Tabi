import { Pressable, Text, View } from 'react-native'
import { Image } from 'expo-image'
import { photoSource } from '../../data/photos'
import { font, useTheme } from '../../theme'

// Los − y + de los días de una ciudad y el botón de quitarla
export type CityControls = { canAdd: boolean; canRemoveDay: boolean; onMinus: () => void; onPlus: () => void; onRemove: () => void }

export function CityRow({ name, meta, photo, days, tone, controls, few, hardNote, missing, big }: {
  name: string
  meta: string
  photo: string | null
  days: number
  tone: 'short' | 'excursion' | 'base'
  controls: CityControls | null // null: es la única ciudad del viaje
  few: string | null            // aviso de «se queda corta»
  hardNote: string | null       // por qué el mes es difícil allí
  missing: string | null        // lugares que no caben
  big: boolean
}) {
  const t = useTheme()
  const box = { width: 44, height: 44, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.bg }
  return (
    <View style={{ flexDirection: big ? 'column' : 'row', alignItems: 'flex-start', gap: 10, paddingRight: 6, backgroundColor: t.panel, borderLeftWidth: 3, borderLeftColor: tone === 'short' ? t.warn : tone === 'excursion' ? t.line : t.accent }}>
      <View style={{ width: 64, height: 64, backgroundColor: t.photo }}>
        {photo ? <Image source={photoSource(photo, 250)} contentFit="cover" style={{ flex: 1 }} accessible={false} /> : null}
      </View>
      <View style={{ flex: big ? undefined : 1, alignSelf: 'stretch', paddingVertical: 6, paddingLeft: big ? 10 : 0, gap: 4 }}>
        <View>
          <Text numberOfLines={big ? 2 : 1} style={{ fontFamily: font.cond700, fontSize: 18, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.3 }}>{name}</Text>
          <Text style={{ fontFamily: font.mono, fontSize: 10, color: t.dim, letterSpacing: 0.8 }}>{meta}</Text>
        </View>
        {controls ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 8 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Un día menos en ${name}`} accessibilityState={{ disabled: !controls.canRemoveDay }} disabled={!controls.canRemoveDay} onPress={controls.onMinus} style={{ ...box, opacity: controls.canRemoveDay ? 1 : 0.3 }}>
              <Text style={{ fontFamily: font.mono600, fontSize: 20, color: t.fg }}>−</Text>
            </Pressable>
            <Text accessibilityLabel={`${days} días en ${name}`} style={{ minWidth: 26, textAlign: 'center', fontFamily: font.mono600, fontSize: 16, color: t.fg }}>{days}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={`Un día más en ${name}`} accessibilityState={{ disabled: !controls.canAdd }} disabled={!controls.canAdd} onPress={controls.onPlus} style={{ ...box, opacity: controls.canAdd ? 1 : 0.3 }}>
              <Text style={{ fontFamily: font.mono600, fontSize: 20, color: t.fg }}>+</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`Quitar ${name} del viaje`} onPress={controls.onRemove} style={{ minWidth: 56, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: font.mono600, fontSize: 10, color: t.dim, letterSpacing: 0.8 }}>QUITAR</Text>
            </Pressable>
          </View>
        ) : null}
        {few ? <Text style={{ fontFamily: font.mono600, fontSize: 10, lineHeight: 15, color: t.warn, letterSpacing: 0.6 }}>{few}</Text> : null}
        {hardNote ? <Text style={{ fontFamily: font.sans, fontSize: 12, lineHeight: 17, color: t.body }}>{hardNote}</Text> : null}
        {missing ? <Text style={{ fontFamily: font.mono600, fontSize: 10, lineHeight: 15, color: t.warn, letterSpacing: 0.6 }}>{missing}</Text> : null}
      </View>
    </View>
  )
}
