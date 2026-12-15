import { Text, View } from 'react-native'
import { font, useTheme } from '../theme'
import { pad2 } from '../data/places'
import type { DayBand } from '@/lib/places/card'

const DAY = 1440
const hm = (min: number) => (min >= DAY ? '24:00' : `${pad2(Math.floor(min / 60))}:${pad2(min % 60)}`)
const pct = (min: number) => `${(Math.max(0, Math.min(DAY, min)) / DAY) * 100}%` as const

// Horario del lugar ese día, dibujado: las franjas en que abre sobre una regla de
// 24 h y, encima, el rato que se piensa estar. `bands` vacío = ese día no abre.
export function HoursBar({ bands, always = false, visit, source, headline: showHeadline = true }: {
  bands: DayBand[]
  always?: boolean
  // Llegada y salida previstas (minutos desde medianoche), si la parada tiene hora.
  visit: { startMin: number; endMin: number } | null
  // De dónde sale el horario ('GOOGLE · FICHA SENSO-JI'); null si lo puso el usuario.
  source: string | null
  // false cuando las horas ya se ven al lado (al ponerlas a mano).
  headline?: boolean
}) {
  const t = useTheme()
  const open = always ? [{ openMin: 0, closeMin: DAY }] : bands
  const closedDay = open.length === 0

  const inBand = visit ? open.find(b => visit.startMin >= b.openMin && visit.startMin < b.closeMin) : undefined
  const missing = visit && inBand ? Math.max(0, visit.endMin - inBand.closeMin) : 0
  const bad = !!visit && (!inBand || missing > 0)
  const later = visit ? open.find(b => b.openMin > visit.startMin) : undefined
  const verdict = !visit ? null
    : closedDay ? 'ESE DÍA NO ABRE'
      : !inBand ? (later ? `AÚN CERRADO · ABRE ${hm(later.openMin)}` : `YA CERRADO · CERRÓ ${hm(open[open.length - 1].closeMin)}`)
        : missing > 0 ? `CIERRA ${hm(inBand.closeMin)} · TE FALTAN ${missing} MIN`
          : 'DENTRO DEL HORARIO'

  const headline = always ? 'ABIERTO 24 H' : closedDay ? 'CERRADO' : open.map(b => `${hm(b.openMin)} → ${hm(b.closeMin)}`).join('   ')
  const spoken = `${always ? 'Abierto 24 horas' : closedDay ? 'Cerrado ese día' : `Abre ${open.map(b => `de ${hm(b.openMin)} a ${hm(b.closeMin)}`).join(' y ')}`}.${visit ? ` Tu visita, de ${hm(visit.startMin)} a ${hm(visit.endMin)}: ${verdict?.toLowerCase()}.` : ''}`

  return (
    <View accessible accessibilityLabel={spoken} style={{ gap: 10 }}>
      {showHeadline ? <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
        <Text style={{ fontFamily: font.mono600, fontSize: open.length > 1 ? 17 : 24, color: closedDay ? t.warn : t.fg, letterSpacing: 0.4 }}>{headline}</Text>
        {source ? <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: font.mono, fontSize: 10, color: t.dim, letterSpacing: 0.8 }}>{source}</Text> : null}
      </View> : null}

      <View>
        <View style={{ height: 30, backgroundColor: t.panel, overflow: 'hidden' }}>
          {open.map(b => (
            <View key={b.openMin} style={{ position: 'absolute', top: 0, bottom: 0, left: pct(b.openMin), width: pct(b.closeMin - b.openMin), backgroundColor: t.ok, opacity: 0.55 }} />
          ))}
          {[360, 720, 1080].map(x => (
            <View key={x} style={{ position: 'absolute', top: 0, bottom: 0, left: pct(x), width: 1, backgroundColor: t.bg, opacity: 0.6 }} />
          ))}
          {visit ? (
            <View style={{ position: 'absolute', top: 7, bottom: 7, left: pct(visit.startMin), width: pct(Math.max(12, visit.endMin - visit.startMin)), backgroundColor: bad ? t.warn : t.fg }} />
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
          {['00', '06', '12', '18', '24'].map(x => (
            <Text key={x} style={{ fontFamily: font.mono, fontSize: 9, color: t.dim, letterSpacing: 0.5 }}>{x}</Text>
          ))}
        </View>
      </View>

      {visit && verdict ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ width: 10, height: 10, backgroundColor: bad ? t.warn : t.fg }} />
          <Text style={{ flex: 1, fontFamily: font.mono600, fontSize: 11, color: bad ? t.warn : t.body, letterSpacing: 0.7 }}>
            TU VISITA {hm(visit.startMin)}–{hm(visit.endMin)} · {verdict}
          </Text>
        </View>
      ) : null}
    </View>
  )
}
