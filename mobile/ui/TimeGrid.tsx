import { Pressable, Text, View } from 'react-native'
import { font, useTheme } from '../theme'
import { pad2 } from '../data/places'

// Selector de hora de dos toques: uno para la hora y otro para los minutos.
// Sin teclado ni ruedas: se ve todo a la vez y funciona con una mano.
const HOURS = Array.from({ length: 24 }, (_, i) => i)
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5)

export function TimeGrid({ h, m, onChange }: { h: number; m: number; onChange: (h: number, m: number) => void }) {
  const t = useTheme()
  const cell = (value: number, selected: boolean, a11y: string, onPress: () => void) => (
    <Pressable
      key={value}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{ width: '16.66%', height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? t.accent : t.panel, borderWidth: 1, borderColor: t.bg }}
    >
      <Text style={{ fontFamily: selected ? font.mono600 : font.mono, fontSize: 15, color: selected ? t.onAccent : t.fg }}>{pad2(value)}</Text>
    </Pressable>
  )
  const label = (text: string) => <Text style={{ fontFamily: font.mono, fontSize: 10, color: t.dim, letterSpacing: 0.7 }}>{text}</Text>
  // Minutos que no caen en múltiplo de cinco (venían así de la web): se marca el más cercano.
  const near = Math.round(m / 5) * 5 % 60
  return (
    <View style={{ gap: 8 }}>
      <Text accessibilityLabel={`Hora ${pad2(h)}:${pad2(m)}`} style={{ textAlign: 'center', fontFamily: font.mono600, fontSize: 44, lineHeight: 50, color: t.fg }}>{pad2(h)}:{pad2(m)}</Text>
      {label('HORA')}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {HOURS.map(v => cell(v, v === h, `${v} horas`, () => onChange(v, m)))}
      </View>
      {label('MINUTOS')}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {MINUTES.map(v => cell(v, v === near, `${v} minutos`, () => onChange(h, v)))}
      </View>
    </View>
  )
}

export const stayLabel = (min: number) =>
  min < 60 ? `${min} MIN` : min % 60 === 0 ? `${min / 60} H` : `${Math.floor(min / 60)} H ${min % 60}`
