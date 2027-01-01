import { Modal, Pressable, ScrollView, Text, View } from 'react-native'
import { Image } from 'expo-image'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { CatalogDish } from '@/lib/create/types'
import { photoSource } from '../../data/photos'
import { font, useTheme } from '../../theme'
import { DISH_KIND } from './dishKind'

export type DishAction = { text: string; tone: 'ok' | 'plain' | 'warn'; onPress: () => void }

// Hoja de un plato: foto, qué es y, sobre el borrador, qué hacer con él.
export function DishSheet({ dish, suggested = false, actions = [], onClose }: {
  dish: CatalogDish | null
  suggested?: boolean
  actions?: DishAction[]
  onClose: () => void
}) {
  const t = useTheme()
  const insets = useSafeAreaInsets()
  const photo = dish?.photoUrl ?? null
  const onPhoto = photo ? '#F2F0EA' : t.fg
  const credit = photo ? [dish?.photoAuthor, dish?.photoLicense].filter((x, i, all) => Boolean(x) && all.indexOf(x) === i).join(' · ') : ''
  return (
    <Modal visible={dish != null} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Cerrar" onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' }} />
      {dish ? (
        <View style={{ maxHeight: '85%', backgroundColor: t.bg, borderTopWidth: 2, borderTopColor: t.accent, paddingBottom: insets.bottom + 14 }}>
          <ScrollView>
            <View style={{ minHeight: photo ? 200 : 72, justifyContent: 'flex-end', backgroundColor: photo ? t.photo : t.panel }}>
              {photo ? <Image source={photoSource(photo)} contentFit="cover" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} accessible={false} /> : null}
              <View style={{ paddingLeft: 20, paddingRight: photo ? 20 : 60, paddingBottom: 10, paddingTop: photo ? 56 : 20, experimental_backgroundImage: photo ? 'linear-gradient(to top, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.55) 55%, rgba(0,0,0,0) 100%)' : undefined }}>
                <Text accessibilityRole="header" style={{ fontFamily: font.cond700, fontSize: 28, lineHeight: 32, color: onPhoto, textTransform: 'uppercase', letterSpacing: 0.4 }}>{dish.name}</Text>
                {dish.nameJa ? <Text style={{ fontFamily: font.jp, fontSize: 16, color: onPhoto }}>{dish.nameJa}</Text> : null}
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" onPress={onClose} style={{ position: 'absolute', top: 8, right: 8, width: 44, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: photo ? 'rgba(0,0,0,0.6)' : t.bg }}>
                <Text style={{ fontFamily: font.mono600, fontSize: 16, color: onPhoto }}>✕</Text>
              </Pressable>
            </View>
            <View style={{ paddingHorizontal: 20, paddingTop: 12, gap: 10 }}>
              <Text style={{ fontFamily: font.mono600, fontSize: 10, color: t.dim, letterSpacing: 0.8 }}>{DISH_KIND[dish.kind]}{suggested ? ' · SUGERIDO' : ''}</Text>
              <Text style={{ fontFamily: font.sans, fontSize: 14, lineHeight: 20, color: t.body }}>{dish.why}</Text>
              {actions.map(a => (
                <Pressable key={a.text} accessibilityRole="button" onPress={a.onPress} style={{ minHeight: 52, paddingHorizontal: 14, paddingVertical: 8, justifyContent: 'center', backgroundColor: t.panel, borderLeftWidth: a.tone === 'warn' ? 3 : 0, borderLeftColor: t.warn }}>
                  <Text style={{ fontFamily: font.cond700, fontSize: 16, color: a.tone === 'ok' ? t.ok : a.tone === 'warn' ? t.warn : t.fg, textTransform: 'uppercase', letterSpacing: 0.4 }}>{a.text}</Text>
                </Pressable>
              ))}
              {credit ? <Text style={{ fontFamily: font.mono, fontSize: 9, color: t.dim, letterSpacing: 0.3 }}>FOTO: {credit}</Text> : null}
            </View>
          </ScrollView>
        </View>
      ) : null}
    </Modal>
  )
}
