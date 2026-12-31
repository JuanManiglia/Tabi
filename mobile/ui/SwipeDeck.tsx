import { useEffect, useRef, useState } from 'react'
import { Animated, Easing, Pressable, ScrollView, Text, Vibration, View, useWindowDimensions } from 'react-native'
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native'
import { Image } from 'expo-image'
import { PHOTO_HEADERS, photoSource, photoUri } from '../data/photos'
import { font, useTheme } from '../theme'

export type DeckPhoto = { url: string; credit: string | null }

export type DeckCard = {
  id: string
  title: string
  kicker: string | null // línea pequeña sobre el título: 'KIOTO · GION'
  body: string | null
  photos: DeckPhoto[] // la primera es la portada; con más de una hay carrusel
  badges?: string[] // fichas sobre la foto: 'IMPRESCINDIBLE', '2 H'
}

// Mazo de tarjetas. Deslizar a los lados pasa las fotos de la tarjeta (también
// vale tocar la mitad derecha o izquierda); "sí" y "no" se deciden solo con los
// dos botones, que lanzan la tarjeta hacia su lado. El padre decide qué tarjeta
// toca (`index`) y recibe cada respuesta.
export function SwipeDeck({ cards, index, onAnswer, yes = 'Me interesa', no = 'Paso' }: {
  cards: DeckCard[]
  index: number
  onAnswer: (card: DeckCard, liked: boolean) => void
  yes?: string
  no?: string
}) {
  const t = useTheme()
  const win = useWindowDimensions()
  // Dos posiciones que se alternan: la tarjeta de arriba usa una y la siguiente
  // la otra. Así, al salir una, la de debajo ya está quieta en su sitio y no hay
  // que recolocar nada mientras se ve.
  const slots = useRef([new Animated.ValueXY(), new Animated.ValueXY()]).current
  const pos = slots[index % 2]
  const busy = useRef(false)
  const card = cards[index]
  const next = cards[index + 1]

  // Ancho de la zona de fotos (igual en las dos tarjetas) y foto visible por id.
  const [photoW, setPhotoW] = useState(0)
  const [photoAt, setPhotoAt] = useState<Record<string, number>>({})
  const scrollers = useRef<Record<string, React.ComponentRef<typeof ScrollView> | null>>({})

  // La posición de la tarjeta que acaba de salir vuelve al centro cuando ya no se
  // ve, lista para la que viene detrás. Y se van bajando las fotos siguientes.
  useEffect(() => {
    slots[(index + 1) % 2].setValue({ x: 0, y: 0 })
    busy.current = false
    const mine = (cards[index]?.photos ?? []).slice(1).map(p => p.url)
    const ahead = cards.slice(index + 1, index + 3).flatMap(c => c.photos.map(p => p.url))
    const urls = [...mine, ...ahead]
    // Las de Wikimedia necesitan el identificador propio; a las demás no les estorba.
    if (urls.length > 0) void Image.prefetch(urls.map(photoUri), { headers: PHOTO_HEADERS })
  }, [index, cards, slots])

  const answer = (liked: boolean) => {
    if (!card || busy.current) return
    busy.current = true
    try { Vibration.vibrate(10) } catch { /* sin vibrador: se sigue igual */ }
    Animated.timing(pos, {
      toValue: { x: (liked ? 1 : -1) * win.width * 1.3, y: 0 },
      duration: 260,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start(() => onAnswer(card, liked))
  }

  const setAt = (id: string, to: number) => setPhotoAt(prev => (prev[id] ?? 0) === to ? prev : { ...prev, [id]: to })
  const onSettle = (c: DeckCard) => (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (photoW <= 0) return
    const to = Math.round(e.nativeEvent.contentOffset.x / photoW)
    setAt(c.id, Math.max(0, Math.min(c.photos.length - 1, to)))
  }
  // Tocar: mitad derecha de la pantalla, foto siguiente; izquierda, la anterior.
  const tap = (c: DeckCard, pageX: number) => {
    if (c.photos.length < 2 || photoW <= 0) return
    const at = photoAt[c.id] ?? 0
    const to = Math.max(0, Math.min(c.photos.length - 1, at + (pageX > win.width / 2 ? 1 : -1)))
    if (to === at) return
    scrollers.current[c.id]?.scrollTo({ x: to * photoW, animated: true })
    setAt(c.id, to)
  }

  if (!card) return null

  const rotate = pos.x.interpolate({ inputRange: [-win.width, 0, win.width], outputRange: ['-7deg', '0deg', '7deg'] })
  const yesOpacity = pos.x.interpolate({ inputRange: [0, 70], outputRange: [0, 1], extrapolate: 'clamp' })
  const noOpacity = pos.x.interpolate({ inputRange: [-70, 0], outputRange: [1, 0], extrapolate: 'clamp' })
  // La de debajo crece y se aclara a medida que la de arriba se aparta.
  const lift = pos.x.interpolate({ inputRange: [-140, 0, 140], outputRange: [1, 0, 1], extrapolate: 'clamp' })
  const nextScale = lift.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1] })
  const nextOpacity = lift.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] })

  // Las dos tarjetas se pintan igual (mismo carrusel): al pasar la de debajo
  // arriba no cambia nada de lo que hay dentro y no parpadea.
  const face = (c: DeckCard, top: boolean) => {
    const at = Math.min(photoAt[c.id] ?? 0, Math.max(0, c.photos.length - 1))
    const photo = c.photos[at]
    return (
      <View style={{ flex: 1, backgroundColor: t.panel, borderWidth: 1, borderColor: t.line }}>
        <View
          style={{ flex: 1, backgroundColor: t.photo, overflow: 'hidden' }}
          onLayout={e => { const w = Math.round(e.nativeEvent.layout.width); if (w > 0 && w !== photoW) setPhotoW(w) }}
        >
          {c.photos.length === 0 ? (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: font.mono, fontSize: 11, color: t.dim, letterSpacing: 1 }}>SIN FOTO</Text>
            </View>
          ) : photoW > 0 ? (
            <ScrollView
              ref={r => { scrollers.current[c.id] = r }}
              horizontal
              pagingEnabled
              scrollEnabled={top && c.photos.length > 1}
              showsHorizontalScrollIndicator={false}
              bounces={false}
              overScrollMode="never"
              decelerationRate="fast"
              scrollEventThrottle={16}
              onMomentumScrollEnd={onSettle(c)}
              style={{ flex: 1 }}
            >
              {c.photos.map(p => (
                <Pressable key={p.url} onPress={e => tap(c, e.nativeEvent.pageX)} style={{ width: photoW, height: '100%' }} accessible={false}>
                  <Image source={photoSource(p.url)} contentFit="cover" transition={120} style={{ flex: 1 }} accessible={false} />
                </Pressable>
              ))}
            </ScrollView>
          ) : null}
          {c.photos.length > 1 ? (
            <View pointerEvents="none" style={{ position: 'absolute', top: 8, left: 8, right: 8, flexDirection: 'row', gap: 4 }}>
              {c.photos.map((p, i) => (
                <View key={p.url} style={{ flex: 1, height: 3, backgroundColor: i === at ? '#F2F0EA' : 'rgba(242,240,234,0.35)' }} />
              ))}
            </View>
          ) : null}
          {c.badges && c.badges.length > 0 ? (
            // Por encima del crédito de la foto, que va pegado abajo a la derecha
            <View pointerEvents="none" style={{ position: 'absolute', left: 8, right: 8, bottom: photo?.credit ? 22 : 8, flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {c.badges.map(b => (
                <View key={b} style={{ backgroundColor: 'rgba(0,0,0,0.6)', paddingHorizontal: 8, paddingVertical: 5 }}>
                  <Text style={{ fontFamily: font.mono600, fontSize: 10, color: b === 'IMPRESCINDIBLE' ? t.accent : '#F2F0EA', letterSpacing: 0.8 }}>{b}</Text>
                </View>
              ))}
            </View>
          ) : null}
          {photo?.credit ? (
            <View pointerEvents="none" style={{ position: 'absolute', right: 0, bottom: 0, maxWidth: '80%', backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 6, paddingVertical: 3 }}>
              <Text numberOfLines={1} style={{ fontFamily: font.mono, fontSize: 8, color: '#F2F0EA', letterSpacing: 0.3 }}>{photo.credit}</Text>
            </View>
          ) : null}
          {top ? (
            <>
              <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 24, left: 16, opacity: yesOpacity, backgroundColor: t.ok, paddingHorizontal: 10, paddingVertical: 6 }}>
                <Text style={{ fontFamily: font.cond700, fontSize: 18, color: t.bg, letterSpacing: 0.9 }}>SÍ</Text>
              </Animated.View>
              <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 24, right: 16, opacity: noOpacity, backgroundColor: t.fg, paddingHorizontal: 10, paddingVertical: 6 }}>
                <Text style={{ fontFamily: font.cond700, fontSize: 18, color: t.bg, letterSpacing: 0.9 }}>NO</Text>
              </Animated.View>
            </>
          ) : null}
        </View>
        <View style={{ padding: 16, gap: 6, minHeight: 118 }}>
          {c.kicker ? <Text numberOfLines={2} style={{ fontFamily: font.mono600, fontSize: 11, color: t.dim, letterSpacing: 1 }}>{c.kicker}</Text> : null}
          <Text numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.6} style={{ fontFamily: font.cond700, fontSize: 28, lineHeight: 30, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.28 }}>{c.title}</Text>
          {c.body ? <Text numberOfLines={3} style={{ fontFamily: font.sans, fontSize: 14, lineHeight: 20, color: t.body }}>{c.body}</Text> : null}
        </View>
      </View>
    )
  }

  const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const
  const many = card.photos.length > 1

  return (
    <View style={{ flex: 1, gap: 14 }}>
      <View style={{ flex: 1 }}>
        {/* Las dos tarjetas llevan su id como clave: al pasar la de debajo arriba es
            la misma vista, con la foto ya pintada. */}
        {next ? (
          <Animated.View key={next.id} pointerEvents="none" style={[fill, { opacity: nextOpacity, transform: [{ scale: nextScale }] }]}>
            {face(next, false)}
          </Animated.View>
        ) : null}
        <Animated.View
          key={card.id}
          accessibilityLabel={`${card.kicker ? `${card.kicker}. ` : ''}${card.title}. ${card.badges?.length ? `${card.badges.join(', ')}. ` : ''}${card.body ?? ''}${many ? ` ${card.photos.length} fotos: desliza a los lados para verlas.` : ''} Decide con los botones de abajo.`}
          style={[fill, { transform: [{ translateX: pos.x }, { translateY: pos.y }, { rotate }] }]}
        >
          {face(card, true)}
        </Animated.View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable accessibilityRole="button" onPress={() => answer(false)} style={{ flex: 1, minHeight: 56, paddingVertical: 8, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: t.fg }}>
          <Text style={{ fontFamily: font.cond700, fontSize: 17, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.68, textAlign: 'center' }}>← {no}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => answer(true)} style={{ flex: 1.3, minHeight: 56, paddingVertical: 8, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: t.accent }}>
          <Text style={{ fontFamily: font.cond700, fontSize: 17, color: t.onAccent, textTransform: 'uppercase', letterSpacing: 0.68, textAlign: 'center' }}>{yes} →</Text>
        </Pressable>
      </View>
    </View>
  )
}
