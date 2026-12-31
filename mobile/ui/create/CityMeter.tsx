import { Text, View } from 'react-native'
import { font, useTheme } from '../../theme'

// Cuánto del viaje llevan gastado las ciudades elegidas.
export function CityMeter({ used, ideal, days }: { used: number; ideal: number; days: number }) {
  const t = useTheme()
  const over = used > days
  return (
    <View style={{ gap: 6 }}>
      <Text accessibilityLiveRegion="polite" style={{ fontFamily: font.mono600, fontSize: 11, color: over ? t.warn : t.dim, letterSpacing: 1 }}>
        {`LLEVAS ${used} DE ${days} DÍAS · MÍNIMO DE CADA CIUDAD`}
      </Text>
      <View style={{ height: 10, backgroundColor: t.line }}>
        <View style={{ height: 10, width: `${Math.min(100, (used / Math.max(1, days)) * 100)}%`, backgroundColor: over ? t.warn : t.accent }} />
      </View>
      {ideal > 0 ? (
        <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 18, color: t.body }}>Con lo ideal de cada una {ideal === 1 ? 'sería 1 día' : `serían ${ideal} días`}.</Text>
      ) : null}
    </View>
  )
}
