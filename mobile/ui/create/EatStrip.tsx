import { Pressable, ScrollView, Text, View } from 'react-native'
import { Image } from 'expo-image'
import type { CatalogDish } from '@/lib/create/types'
import { photoSource } from '../../data/photos'
import { font, useTheme } from '../../theme'
import { DISH_KIND } from './dishKind'

// Lo que se come en un día del borrador, en fichas que se deslizan de lado.
export function EatStrip({ eat, suggested, onOpen, note, big }: {
  eat: CatalogDish[]
  suggested: string[]
  onOpen: (dish: CatalogDish, suggested: boolean) => void
  note: boolean // la explicación de «sugerido» sale una sola vez por borrador
  big: boolean
}) {
  const t = useTheme()
  const width = big ? 150 : 104
  return (
    <View style={{ gap: 8, paddingTop: 6 }}>
      <Text accessibilityRole="header" style={{ fontFamily: font.mono600, fontSize: 11, color: t.accentText, letterSpacing: 0.9 }}>PARA COMER HOY · {eat.length}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginRight: -20 }} contentContainerStyle={{ gap: 6, paddingRight: 20 }}>
        {eat.map(d => {
          const mark = suggested.indexOf(d.id) >= 0
          return (
            <Pressable
              key={d.id}
              accessibilityRole="button"
              accessibilityLabel={`${d.name}. ${DISH_KIND[d.kind].toLowerCase()}${mark ? ', sugerido' : ''}. ${d.why}. Ver opciones`}
              onPress={() => onOpen(d, mark)}
              style={{ width, overflow: 'hidden', backgroundColor: mark ? undefined : t.panel, borderWidth: 1, borderStyle: mark ? 'dashed' : 'solid', borderColor: mark ? t.dim : t.panel }}
            >
              {d.photoUrl ? (
                <View style={{ height: 84, backgroundColor: t.photo }}>
                  <Image source={photoSource(d.photoUrl)} contentFit="cover" style={{ flex: 1 }} accessible={false} />
                </View>
              ) : (
                <View style={{ height: 84, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: t.panel }}>
                  <Text numberOfLines={3} style={{ fontFamily: font.cond700, fontSize: 14, lineHeight: 16, color: t.fg, textTransform: 'uppercase', textAlign: 'center' }}>{d.name}</Text>
                </View>
              )}
              <View style={{ paddingHorizontal: 5, paddingVertical: 6, gap: 2 }}>
                <Text style={{ fontFamily: font.mono600, fontSize: 9, color: t.dim, letterSpacing: 0.5 }}>{DISH_KIND[d.kind]}{mark ? ' · SUGERIDO' : ''}</Text>
                {/* Sin foto el nombre ya va en la ficha de arriba */}
                {d.photoUrl ? <Text numberOfLines={big ? 3 : 2} style={{ fontFamily: font.cond700, fontSize: 14, lineHeight: 17, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.3 }}>{d.name}</Text> : null}
              </View>
            </Pressable>
          )
        })}
      </ScrollView>
      {note ? <Text style={{ fontFamily: font.sans, fontSize: 12, lineHeight: 18, color: t.dim }}>Sugerido: no lo marcaste; lo propone Tabi para que no falte nada. Toca uno para cambiarlo.</Text> : null}
    </View>
  )
}
