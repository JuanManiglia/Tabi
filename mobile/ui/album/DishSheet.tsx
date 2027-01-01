import { useState } from 'react'
import { Modal, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native'
import { Image } from 'expo-image'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { AlbumCard } from '@/lib/album/album'
import { cityOf } from '@/lib/create/cities'
import { photoSource } from '../../data/photos'
import { alpha, font, useTheme } from '../../theme'
import { Scrim, Tap } from '..'
import { two } from './DishCard'

const MONTHS = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC']
function longDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} ${MONTHS[m - 1]} ${y}`
}

type Props = {
  card: AlbumCard
  onSave: (rating: number | null) => void
  onRemove: () => void
  onClose: () => void
}

// Hoja inferior de un cromo. Se monta al abrirlo: la nota elegida parte de la guardada.
export function DishSheet({ card, onSave, onRemove, onClose }: Props) {
  const t = useTheme()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const { dish, entry, number, total } = card
  const [rating, setRating] = useState<number | null>(entry?.rating ?? null)
  const [broken, setBroken] = useState(false)
  const photo = dish.photoUrl && !broken ? dish.photoUrl : null
  const cityName = cityOf(dish.city)?.name ?? dish.city
  const side = Math.min(56, Math.floor((width - 40 - 24) / 5))
  const credit = photo ? [dish.photoAuthor, dish.photoLicense].filter(Boolean).join(' · ') : ''
  const small = { fontFamily: font.mono600, fontSize: 10, lineHeight: 14, color: t.dim, letterSpacing: 0.8 } as const

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Cerrar" onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' }} />
      <View accessibilityViewIsModal style={{ maxHeight: '90%', backgroundColor: t.bg, borderTopWidth: 2, borderTopColor: t.accent }}>
        <ScrollView bounces={false} contentContainerStyle={{ paddingBottom: insets.bottom + 14 }}>
          <View style={{ minHeight: photo ? 170 : 110, justifyContent: 'flex-end', backgroundColor: photo ? t.panel : t.photo }}>
            {photo ? (
              <>
                <Image source={photoSource(photo)} contentFit="cover" transition={200} onError={() => setBroken(true)} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} accessibilityLabel={`Foto de ${dish.name}`} />
                <Scrim height={120} />
              </>
            ) : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 10, paddingHorizontal: 20, paddingTop: 56, paddingBottom: 10 }}>
              <Text accessibilityRole="header" style={{ fontFamily: font.cond700, fontSize: 28, lineHeight: 32, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.56 }}>{dish.name}</Text>
              {dish.nameJa ? <Text accessibilityLanguage="ja-JP" style={{ fontFamily: font.jp, fontSize: 16, color: t.body }}>{dish.nameJa}</Text> : null}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" onPress={onClose} style={{ position: 'absolute', right: 12, top: 12, width: 44, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: alpha(t.bg, 0.7) }}>
              <Text allowFontScaling={false} style={{ fontFamily: font.mono600, fontSize: 18, color: t.fg }}>✕</Text>
            </Pressable>
          </View>

          <View style={{ paddingHorizontal: 20, paddingTop: 12 }}>
            <Text style={small}>{`${dish.kind} · ${cityName}`.toUpperCase()} · CROMO {two(number)} DE {two(total)}</Text>
            <Text style={{ marginTop: 8, fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: t.body }}>{dish.why}</Text>
            {credit ? <Text style={{ marginTop: 6, fontFamily: font.mono, fontSize: 9, color: t.dim }}>Foto: {credit}</Text> : null}

            <Text style={[small, { marginTop: 14 }]}>TU NOTA</Text>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
              {[1, 2, 3, 4, 5].map(n => {
                const on = rating != null && n <= rating
                return (
                  <Tap
                    key={n}
                    accessibilityRole="button"
                    accessibilityLabel={`Nota ${n} de 5`}
                    accessibilityState={{ selected: rating === n }}
                    onPress={() => setRating(rating === n ? null : n)}
                    style={{ width: side, height: side, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.accent : t.panel }}
                  >
                    <Text allowFontScaling={false} style={{ fontFamily: font.mono600, fontSize: 18, color: on ? t.onAccent : t.fg }}>{n}</Text>
                  </Tap>
                )
              })}
            </View>

            <Tap accessibilityRole="button" onPress={() => onSave(rating)} style={{ marginTop: 16, minHeight: 56, paddingHorizontal: 12, paddingVertical: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: t.accent }}>
              <Text style={{ fontFamily: font.cond700, fontSize: 17, color: t.onAccent, textTransform: 'uppercase', letterSpacing: 0.68, textAlign: 'center' }}>{entry ? 'Guardar cambios' : 'Lo probé · Guardar'}</Text>
            </Tap>

            {entry ? (
              <>
                <Text style={[small, { marginTop: 10, textAlign: 'center' }]}>PROBADO EL {longDate(entry.tastedAt)}</Text>
                <Pressable accessibilityRole="button" onPress={onRemove} style={{ alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 }}>
                  <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.accentText, letterSpacing: 0.66 }}>QUITAR DEL ÁLBUM</Text>
                </Pressable>
              </>
            ) : null}
          </View>
        </ScrollView>
      </View>
    </Modal>
  )
}
