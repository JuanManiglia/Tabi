import { View } from 'react-native'
import { useTheme } from '../../theme'

const MAX_DASHES = 24

// Por dónde va el mazo de la ciudad: una raya por carta, o una barra si son muchas.
export function DeckProgress({ total, at }: { total: number; at: number }) {
  const t = useTheme()
  const label = `Carta ${Math.min(at + 1, total)} de ${total}`
  if (total > MAX_DASHES) {
    return (
      <View accessible accessibilityLabel={label} style={{ flexDirection: 'row', height: 4, backgroundColor: t.line }}>
        <View style={{ width: `${(at / total) * 100}%`, backgroundColor: t.accent }} />
        <View style={{ width: `${100 / total}%`, backgroundColor: t.fg }} />
      </View>
    )
  }
  return (
    <View accessible accessibilityLabel={label} style={{ flexDirection: 'row', gap: 3 }}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={{ flex: 1, height: 4, backgroundColor: i < at ? t.accent : i === at ? t.fg : t.line }} />
      ))}
    </View>
  )
}
