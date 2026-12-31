import { Text, View } from 'react-native'
import { JAPAN_GOOD_MONTHS, JAPAN_HARD_MONTHS, MONTH_NAMES } from '@/lib/create/seasons'
import { alpha, font, useTheme } from '../../theme'

const INITIALS = ['E', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']

const words = (months: number[]) => {
  const names = months.map(m => MONTH_NAMES[m - 1])
  return `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`
}

// Los doce meses de Japón en general, con el de llegada marcado.
export function MonthStrip({ arrival, big }: { arrival: number | null; big: boolean }) {
  const t = useTheme()
  const rows = big ? [[1, 2, 3, 4, 5, 6], [7, 8, 9, 10, 11, 12]] : [[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]]
  const key = (color: string | null, text: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 8, height: 8, backgroundColor: color ?? undefined, borderWidth: color ? 0 : 2, borderColor: t.fg }} />
      <Text style={{ fontFamily: font.mono600, fontSize: 10, color: t.dim, letterSpacing: 0.8 }}>{text}</Text>
    </View>
  )
  return (
    <View
      accessible
      accessibilityLabel={`Cuándo ir a Japón en general. Buenos meses: ${words(JAPAN_GOOD_MONTHS)}. Difíciles: ${words(JAPAN_HARD_MONTHS)}.${arrival ? ` Llegas en ${MONTH_NAMES[arrival - 1]}.` : ''}`}
      style={{ gap: 6 }}
    >
      <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.dim, letterSpacing: 1.1 }}>CUÁNDO IR · JAPÓN EN GENERAL</Text>
      {rows.map(row => (
        <View key={row[0]} style={{ flexDirection: 'row', gap: 2 }}>
          {row.map(m => {
            const color = JAPAN_GOOD_MONTHS.indexOf(m) >= 0 ? t.ok : JAPAN_HARD_MONTHS.indexOf(m) >= 0 ? t.warn : null
            return (
              <View key={m} style={{ flex: 1, minHeight: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: color ? alpha(color, 0.18) : t.panel, borderWidth: 2, borderColor: arrival === m ? t.fg : 'transparent' }}>
                <Text style={{ fontFamily: font.mono600, fontSize: 11, color: color ?? t.dim }}>{INITIALS[m - 1]}</Text>
              </View>
            )
          })}
        </View>
      ))}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
        {key(t.ok, 'BUEN MES')}
        {key(t.warn, 'DIFÍCIL')}
        {arrival ? key(null, 'TU LLEGADA') : null}
      </View>
    </View>
  )
}
