import { Pressable, Text, View } from 'react-native'
import { Image } from 'expo-image'
import type { DraftStop } from '@/lib/create/draft'
import { photoSource } from '../../data/photos'
import { pad2 } from '../../data/places'
import { font, useTheme } from '../../theme'
import { stayLabel } from '../TimeGrid'

// Un día del borrador: cabecera, resumen y una tarjeta por parada.
export function DayCard({ number, date, title, stops, eat, onRemove, onOpen, big }: {
  number: number
  date: string | null // ya formateada
  title: string
  stops: DraftStop[]
  eat: string[]
  onRemove: (() => void) | null
  onOpen: (stop: DraftStop) => void
  big: boolean
}) {
  const t = useTheme()
  const total = stops.reduce((s, x) => s + x.place.stayMin, 0)
  const dashed = { borderWidth: 1, borderStyle: 'dashed' as const, borderColor: t.dim }
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.dim, letterSpacing: 1 }}>DÍA {pad2(number)}{date ? ` · ${date}` : ''}</Text>
        <View style={{ flex: 1, height: 1, backgroundColor: t.line }} />
        {onRemove ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Quitar el día ${number}`} onPress={onRemove} style={{ minHeight: 48, paddingLeft: 10, justifyContent: 'center' }}>
            <Text style={{ fontFamily: font.mono600, fontSize: 10, color: t.dim, letterSpacing: 0.8 }}>QUITAR DÍA</Text>
          </Pressable>
        ) : null}
      </View>
      <Text accessibilityRole="header" style={{ fontFamily: font.cond700, fontSize: 22, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.4 }}>{title}</Text>
      {stops.length === 0 ? (
        <View style={{ ...dashed, padding: 14 }}>
          <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: t.body }}>Nada planeado. Para descansar, repetir o añadir lo tuyo.</Text>
        </View>
      ) : (
        <>
          <Text style={{ fontFamily: font.mono600, fontSize: 10, color: t.dim, letterSpacing: 0.8 }}>
            {stops.length === 1 ? '1 PARADA' : `${stops.length} PARADAS`}{total > 0 ? ` · ${stayLabel(total)} DE VISITA` : ''}
          </Text>
          {stops.map((x, i) => {
            const mark = x.suggested ? (x.place.passing ? 'DE PASO' : 'SUGERIDO') : null
            const stay = x.place.stayMin > 0 ? stayLabel(x.place.stayMin) : null
            return (
              <Pressable
                key={x.place.id}
                accessibilityRole="button"
                accessibilityLabel={[`${i + 1}. ${x.place.name}`, stay, mark?.toLowerCase(), x.place.why, 'Quitar o mover'].filter(Boolean).join('. ')}
                onPress={() => onOpen(x)}
                style={{ flexDirection: 'row', alignItems: 'center', minHeight: 86, backgroundColor: x.suggested ? undefined : t.panel, ...(x.suggested ? dashed : { borderWidth: 1, borderColor: t.panel }) }}
              >
                <View style={{ flex: 1, paddingHorizontal: 10, paddingVertical: 8, gap: 2 }}>
                  <Text style={{ fontFamily: font.mono600, fontSize: 10, color: t.dim, letterSpacing: 0.8 }}>{[pad2(i + 1), stay, mark].filter(Boolean).join(' · ')}</Text>
                  <Text numberOfLines={big ? 3 : 2} style={{ fontFamily: font.cond700, fontSize: 18, lineHeight: 21, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.3 }}>{x.place.name}</Text>
                  {x.place.why ? <Text numberOfLines={big ? 4 : 2} style={{ fontFamily: font.sans, fontSize: 12, lineHeight: 16, color: t.body }}>{x.place.why}</Text> : null}
                </View>
                {x.place.photoUrl ? (
                  <View style={{ width: 84, height: 84, backgroundColor: t.photo }}>
                    <Image source={photoSource(x.place.photoUrl)} contentFit="cover" style={{ flex: 1 }} accessible={false} />
                  </View>
                ) : null}
              </Pressable>
            )
          })}
        </>
      )}
      {eat.length > 0 ? (
        <View style={{ flexDirection: 'row', gap: 10, paddingVertical: 6, paddingHorizontal: 10, backgroundColor: t.panel }}>
          <Text style={{ fontFamily: font.mono600, fontSize: 10, color: t.accentText, letterSpacing: 0.8, lineHeight: 19 }}>PROBAR</Text>
          <Text style={{ flex: 1, fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: t.body }}>{eat.join(', ')}</Text>
        </View>
      ) : null}
    </View>
  )
}
