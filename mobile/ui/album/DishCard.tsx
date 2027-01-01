import { useState } from 'react'
import { Text, View } from 'react-native'
import { Image } from 'expo-image'
import type { AlbumCard } from '@/lib/album/album'
import { photoSource } from '../../data/photos'
import { font, useTheme } from '../../theme'
import { Tap } from '..'

export const two = (n: number) => String(n).padStart(2, '0')

// Cromo del álbum: apagado (hueco discontinuo) hasta que se ha probado.
export function DishCard({ card, width, big, onPress }: { card: AlbumCard; width: number; big: boolean; onPress: () => void }) {
  const t = useTheme()
  const { dish, entry, number } = card
  const [broken, setBroken] = useState<string | null>(null)
  const photo = dish.photoUrl && dish.photoUrl !== broken ? dish.photoUrl : null
  const rating = entry?.rating ?? 0
  const label = `Cromo ${number}, ${dish.name}. ${
    !entry ? 'Sin probar' : entry.rating ? `Probado, puntuación ${entry.rating} de 5` : 'Probado, sin nota'
  }`

  if (!entry) {
    return (
      <Tap
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={{ width, minHeight: 140, borderWidth: 1, borderStyle: 'dashed', borderColor: t.line, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 6 }}
      >
        <Text style={{ fontFamily: font.mono600, fontSize: 22, lineHeight: 26, color: t.dim }}>{two(number)}</Text>
        <Text numberOfLines={3} style={{ fontFamily: font.mono600, fontSize: 9, lineHeight: 12, color: t.dim, textAlign: 'center', textTransform: 'uppercase', letterSpacing: 0.72 }}>{dish.name}</Text>
      </Tap>
    )
  }

  return (
    <Tap accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ width, minHeight: 140, backgroundColor: t.panel }}>
      {photo ? (
        <Image source={photoSource(photo)} contentFit="cover" transition={200} onError={() => setBroken(photo)} style={{ width: '100%', height: 100 }} accessible={false} />
      ) : (
        <View style={{ height: 100, backgroundColor: t.photo, alignItems: 'center', justifyContent: 'center', padding: 8 }}>
          <Text numberOfLines={3} style={{ fontFamily: font.cond700, fontSize: 15, lineHeight: 18, color: t.photoText, textAlign: 'center', textTransform: 'uppercase' }}>{dish.name}</Text>
        </View>
      )}
      <View style={{ paddingHorizontal: 6, paddingTop: 4, paddingBottom: 6, gap: 4 }}>
        <Text numberOfLines={big ? 2 : 1} style={{ fontFamily: font.cond700, fontSize: 13, lineHeight: 16, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.26 }}>{dish.name}</Text>
        <View style={{ flexDirection: 'row', gap: 3 }}>
          {[1, 2, 3, 4, 5].map(n => <View key={n} style={{ width: 8, height: 8, backgroundColor: n <= rating ? t.accent : t.line }} />)}
        </View>
      </View>
    </Tap>
  )
}
