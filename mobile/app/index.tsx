import { Pressable, ScrollView, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { font, useTheme } from '../theme'

const stops = [
  { time: '09:10', name: 'Fushimi Inari Taisha', tag: 'HECHO', state: 'done' },
  { time: '13:00', name: 'Sannenzaka', tag: '8 MIN', state: 'normal' },
  { time: '13:45', name: 'Comer · udon', tag: '3 MIN', state: 'accent' },
  { time: '15:00', name: 'Mercado de Nishiki', tag: 'CUBIERTO', state: 'normal' },
  { time: '17:15', name: 'Yasaka-jinja', tag: 'LLUVIA', state: 'rain' },
] as const

const tabs = ['Hoy', 'Mapa', 'Viaje', 'Entradas']

export default function Hoy() {
  const t = useTheme()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const openLugar = () => router.push('/lugar')

  const stat = (label: string, value: string, color?: string) => (
    <View style={{ flex: 1, backgroundColor: t.panel, padding: 10, gap: 3 }}>
      <Text style={{ fontFamily: font.mono, fontSize: 10, color: t.dim, letterSpacing: 0.6 }}>{label}</Text>
      <Text style={{ fontFamily: font.mono600, fontSize: 15, color: color ?? t.fg }}>{value}</Text>
    </View>
  )

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={{ paddingTop: 26 + insets.top, paddingHorizontal: 20, paddingBottom: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', borderBottomWidth: 1, borderBottomColor: t.line }}>
        <View style={{ gap: 4 }}>
          <Text style={{ fontFamily: font.mono500, fontSize: 12, color: t.dim, letterSpacing: 0.72 }}>DÍA 06 / 14 · JUE 12 NOV</Text>
          <Text accessibilityRole="header" style={{ fontFamily: font.cond700, fontSize: 34, lineHeight: 34, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.34 }}>
            Kioto <Text style={{ fontFamily: font.jp, fontSize: 22, fontWeight: '500', color: t.dim, textTransform: 'none' }}>京都</Text>
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <Text style={{ fontFamily: font.mono600, fontSize: 22, color: t.fg }}>14°</Text>
          <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.warn, letterSpacing: 0.66 }}>LLUVIA 15–17</Text>
        </View>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }}>
        <View style={{ paddingTop: 16, paddingHorizontal: 20, paddingBottom: 18, gap: 12, borderBottomWidth: 1, borderBottomColor: t.line }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ fontFamily: font.mono600, fontSize: 11, letterSpacing: 0.88, color: t.onAccent, backgroundColor: t.accent, paddingVertical: 4, paddingHorizontal: 8 }}>SIGUIENTE · 02/05</Text>
            <Text style={{ fontFamily: font.mono, fontSize: 12, color: t.dim }}>GUÍA: JUAN</Text>
          </View>

          <Pressable accessibilityRole="button" accessibilityLabel="Abrir Kiyomizu-dera" onPress={openLugar} style={{ minHeight: 44, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 }}>
            <View style={{ gap: 4, flexShrink: 1 }}>
              <Text style={{ fontFamily: font.jp, fontSize: 34, fontWeight: '700', lineHeight: 37, color: t.fg }}>清水寺</Text>
              <Text style={{ fontFamily: font.cond600, fontSize: 22, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.44 }}>Kiyomizu-dera</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ fontFamily: font.mono600, fontSize: 40, lineHeight: 40, color: t.accentText }}>11:30</Text>
              <Text style={{ fontFamily: font.mono, fontSize: 12, color: t.dim, marginTop: 4 }}>12 MIN A PIE</Text>
            </View>
          </Pressable>

          <View style={{ flexDirection: 'row', gap: 8 }}>
            {stat('PABELLÓN', '→ 18:00')}
            {stat('ENTRADA', 'ADJUNTA', t.ok)}
            {stat('GOSHUIN', 'SÍ · 500¥')}
          </View>

          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable accessibilityRole="button" style={{ flex: 1.3, height: 52, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: font.cond700, fontSize: 17, color: t.onAccent, textTransform: 'uppercase', letterSpacing: 0.68 }}>Cómo llegar</Text>
            </Pressable>
            <Pressable accessibilityRole="button" style={{ flex: 1, height: 52, borderWidth: 1, borderColor: t.fg, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: font.cond700, fontSize: 17, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.68 }}>Visitado</Text>
            </Pressable>
          </View>
        </View>

        <View style={{ paddingVertical: 10, paddingHorizontal: 20, backgroundColor: t.warnBg, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <Text style={{ flexShrink: 1, fontFamily: font.sans, fontSize: 13, lineHeight: 17.55, color: t.warnText }}>Yasaka-jinja queda bajo la lluvia</Text>
          <Pressable accessibilityRole="link" style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ fontFamily: font.mono600, fontSize: 12, color: t.warn, letterSpacing: 0.48 }}>REORDENAR</Text>
          </Pressable>
        </View>

        <View style={{ paddingHorizontal: 20 }}>
          {stops.map((s, i) => {
            const done = s.state === 'done'
            return (
              <Pressable key={s.time} accessibilityRole="button" style={{ height: 50, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: i < stops.length - 1 ? 1 : 0, borderBottomColor: t.line }}>
                <Text style={{ width: 56, fontFamily: font.mono, fontSize: 15, color: done ? t.done : t.fg }}>{s.time}</Text>
                <Text numberOfLines={1} style={{ flex: 1, fontFamily: font.cond600, fontSize: 16, textTransform: 'uppercase', color: done ? t.done : s.state === 'accent' ? t.accentText : t.fg }}>{s.name}</Text>
                <Text style={{
                  fontFamily: done || s.state === 'rain' ? font.mono600 : font.mono, fontSize: 11, letterSpacing: 0.66,
                  color: done ? t.ok : s.state === 'rain' ? t.warn : t.dim,
                }}>{s.tag}</Text>
              </Pressable>
            )
          })}
        </View>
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
