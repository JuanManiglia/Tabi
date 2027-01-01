import { Pressable, Text, View } from 'react-native'
import { font, useTheme } from '../../theme'

// Lo que llevas elegido; con `onPress` lleva al borrador.
export function SummaryBar({ days, cities, places, dishes = 0, onPress, big }: { days: number; cities: number; places: number; dishes?: number; onPress?: () => void; big: boolean }) {
  const t = useTheme()
  const n = (x: number, one: string, many: string) => `${x} ${x === 1 ? one : many}`
  const text = [n(days, 'DÍA', 'DÍAS'), n(cities, 'CIUDAD', 'CIUDADES'), n(places, 'LUGAR', 'LUGARES'), ...(dishes > 0 ? [n(dishes, 'COMIDA', 'COMIDAS')] : [])].join(' · ')
  const body = (
    <>
      <Text style={{ flex: big ? undefined : 1, fontFamily: font.mono600, fontSize: 11, color: t.fg, letterSpacing: 0.8 }}>{text}</Text>
      {onPress ? <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.accentText, letterSpacing: 0.8 }}>VER BORRADOR →</Text> : null}
    </>
  )
  const style = { flexDirection: big ? 'column' as const : 'row' as const, alignItems: big ? 'flex-start' as const : 'center' as const, justifyContent: 'center' as const, gap: 6, paddingHorizontal: 12, paddingVertical: 6, minHeight: onPress ? 44 : 32, backgroundColor: t.panel }
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={`${text}. Ver borrador`} onPress={onPress} style={style}>{body}</Pressable>
  ) : (
    <View accessible accessibilityLabel={text} style={style}>{body}</View>
  )
}
