import { Pressable, Text, View } from 'react-native'
import { Image } from 'expo-image'
import { photoSource } from '../../data/photos'
import { font, useTheme } from '../../theme'

export type CityTile = {
  key: string
  name: string
  meta: string   // 'MÍN 3 · IDEAL 4' o 'EXCURSIÓN · DESDE TOKIO'
  spoken: string // etiqueta accesible completa
  photo: string | null
}

// Todas las ciudades a la vez: tocar una la pone o la quita del viaje.
export function CityGrid({ tiles, chosen, onToggle, big }: { tiles: CityTile[]; chosen: string[]; onToggle: (key: string) => void; big: boolean }) {
  const t = useTheme()
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 }}>
      {tiles.map(c => {
        const on = chosen.indexOf(c.key) >= 0
        return (
          <Pressable
            key={c.key}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            accessibilityLabel={c.spoken}
            onPress={() => onToggle(c.key)}
            style={{ width: big ? '100%' : '48.8%', minHeight: 150, justifyContent: 'flex-end', backgroundColor: t.photo, borderWidth: 3, borderColor: on ? t.accent : 'transparent', overflow: 'hidden' }}
          >
            {c.photo ? (
              <Image source={photoSource(c.photo, 500)} contentFit="cover" transition={120} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: on ? 1 : 0.55 }} accessible={false} />
            ) : null}
            <View style={{ padding: 8, paddingTop: 44, gap: 2, experimental_backgroundImage: 'linear-gradient(to top, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.6) 55%, rgba(0,0,0,0) 100%)' }}>
              <Text style={{ fontFamily: font.mono600, fontSize: 10, color: '#F2F0EA', letterSpacing: 0.8 }}>{c.meta}</Text>
              <Text style={{ fontFamily: font.cond700, fontSize: 20, lineHeight: 24, color: '#F2F0EA', textTransform: 'uppercase', letterSpacing: 0.4 }}>{c.name}</Text>
            </View>
            <View style={{ position: 'absolute', top: 6, right: 6, width: 28, height: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.accent : 'rgba(0,0,0,0.35)', borderWidth: on ? 0 : 1.5, borderColor: '#F2F0EA' }}>
              {on ? <View style={{ width: 14, height: 8, marginTop: -3, borderLeftWidth: 2.5, borderBottomWidth: 2.5, borderColor: t.onAccent, transform: [{ rotate: '-45deg' }] }} /> : null}
            </View>
          </Pressable>
        )
      })}
    </View>
  )
}
