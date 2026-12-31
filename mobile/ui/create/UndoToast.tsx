import { Pressable, Text, View } from 'react-native'
import { font, useTheme } from '../../theme'

// Lo que se acaba de cambiar, con el deshacer a mano.
export function UndoToast({ text, onUndo }: { text: string; onUndo: () => void }) {
  const t = useTheme()
  return (
    <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 20, marginVertical: 8, paddingLeft: 12, backgroundColor: t.fg }}>
      <Text numberOfLines={3} style={{ flex: 1, paddingVertical: 8, fontFamily: font.sans, fontSize: 13, lineHeight: 18, color: t.bg }}>{text}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`Deshacer: ${text}`} onPress={onUndo} style={{ minHeight: 48, paddingHorizontal: 14, justifyContent: 'center' }}>
        <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.bg, letterSpacing: 0.8, textDecorationLine: 'underline' }}>DESHACER</Text>
      </Pressable>
    </View>
  )
}
