import { Pressable, Text, View } from 'react-native'
import { font, useTheme } from '../../theme'
import type { Stop } from '../../data/places'

// Fila fina de un punto de guía en las listas del día. `rail` la alinea con la
// columna de horas y la línea del día (pestaña Hoy).
export function ViaRow({ via, onPress, rail }: {
  via: Stop
  onPress: () => void
  rail?: { top: boolean; bottom: boolean }
}) {
  const t = useTheme()
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Punto de guía: la ruta pasa por ${via.title}, sin parada. Opciones`} onPress={onPress} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'stretch' }}>
      {rail ? <View style={{ width: 52 }} /> : null}
      <View style={{ width: 22, alignItems: 'center', justifyContent: 'center' }}>
        {rail ? <View style={{ position: 'absolute', top: rail.top ? 0 : '50%', bottom: rail.bottom ? 0 : '50%', width: 1.5, backgroundColor: t.line }} /> : null}
        <View style={{ width: 10, height: 10, backgroundColor: t.bg, borderWidth: 2, borderColor: t.accent, transform: [{ rotate: '45deg' }] }} />
      </View>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingLeft: rail ? 10 : 6 }}>
        <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: font.mono600, fontSize: 11, color: t.fg, letterSpacing: 0.7 }}>PASA POR · {via.title.toUpperCase()}</Text>
        <Text style={{ fontFamily: font.mono600, fontSize: 9, color: t.dim, letterSpacing: 0.7 }}>SIN PARADA</Text>
      </View>
    </Pressable>
  )
}
