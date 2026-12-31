import { Pressable, Text, View } from 'react-native'
import { font, useTheme } from '../../theme'

export type SummaryChip = { key: string; text: string; tone: 'warn' | 'plain' | 'accent'; label: string; disabled?: boolean; onPress: () => void }

// Fichas que resumen lo que está más abajo: tocar lleva allí.
export function SummaryChips({ chips, big }: { chips: SummaryChip[]; big: boolean }) {
  const t = useTheme()
  if (chips.length === 0) return null
  return (
    <View style={{ flexDirection: big ? 'column' : 'row', flexWrap: big ? 'nowrap' : 'wrap', gap: 6 }}>
      {chips.map(c => (
        <Pressable
          key={c.key}
          accessibilityRole="button"
          accessibilityLabel={c.label}
          accessibilityState={{ disabled: c.disabled === true }}
          disabled={c.disabled}
          onPress={c.onPress}
          style={{
            flexGrow: big ? 0 : 1, minHeight: 44, paddingHorizontal: 10, paddingVertical: 8, justifyContent: 'center', backgroundColor: t.panel,
            borderLeftWidth: 3, borderLeftColor: c.tone === 'warn' ? t.warn : c.tone === 'accent' ? t.accent : t.line, opacity: c.disabled ? 0.35 : 1,
          }}
        >
          <Text style={{ fontFamily: font.mono600, fontSize: 10, color: c.tone === 'accent' ? t.accentText : t.fg, letterSpacing: 0.8 }}>{c.text}</Text>
        </Pressable>
      ))}
    </View>
  )
}
