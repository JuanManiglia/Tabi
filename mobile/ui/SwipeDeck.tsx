import { useEffect, useRef, useState } from 'react'
import { Animated, Easing, PanResponder, Pressable, Text, View, useWindowDimensions } from 'react-native'
import { Image } from 'expo-image'
import { font, useTheme } from '../theme'

export type DeckPhoto = { url: string; credit: string | null }

export type DeckCard = {
  id: string
  title: string
  kicker: string | null // línea pequeña sobre el título: 'KIOTO · GION'
  body: string | null
  photos: DeckPhoto[] // la primera es la portada; con más de una hay carrusel
}

const TAP_SLOP = 8 // px que puede moverse un dedo y seguir siendo un toque
const THROW_PX = 90
const THROW_V = 0.6

// Mazo de tarjetas que se deslizan: a la derecha "sí", a la izquierda "no".
// Tocar la mitad derecha o izquierda de la foto pasa a la siguiente o la anterior.
// Los dos botones hacen lo mismo que el gesto, para quien no puede o no quiere
// deslizar. El padre decide qué tarjeta toca (`index`) y recibe cada respuesta.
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
  // que recolocar nada mientras se ve (eso era el salto).
  const slots = useRef([new Animated.ValueXY(), new Animated.ValueXY()]).current
  const pos = slots[index % 2]
  const busy = useRef(false)
  const card = cards[index]
  const next = cards[index + 1]

  // Foto visible de cada tarjeta, por id.
  const [photoAt, setPhotoAt] = useState<Record<string, number>>({})

  // La posición de la tarjeta que acaba de salir vuelve al centro cuando ya no se
  // ve, lista para la que viene detrás. Y se van bajando las fotos siguientes.
  useEffect(() => {
    slots[(index + 1) % 2].setValue({ x: 0, y: 0 })
    busy.current = false
    const ahead = cards.slice(index + 1, index + 4).flatMap(c => c.photos.slice(0, 1).map(p => p.url))
    const rest = (cards[index]?.photos ?? []).slice(1).map(p => p.url)
    const urls = [...rest, ...ahead]
    if (urls.length > 0) void Image.prefetch(urls)
  }, [index, cards, slots])

  const answer = (liked: boolean, velocity = 0) => {
    if (!card || busy.current) return
    busy.current = true
    const duration = Math.max(140, Math.min(260, 260 - Math.abs(velocity) * 60))
    Animated.timing(pos, {
      toValue: { x: (liked ? 1 : -1) * win.width * 1.3, y: 0 },
      duration,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start(() => onAnswer(card, liked))
  }
  const turn = (dir: 1 | -1) => {
    if (!card || card.photos.length < 2) return
    setPhotoAt(prev => {
      const at = prev[card.id] ?? 0
      const to = Math.max(0, Math.min(card.photos.length - 1, at + dir))
      return to === at ? prev : { ...prev, [card.id]: to }
    })
  }

  // El gesto se crea una vez; lee lo vigente por referencia.
  const live = useRef({ answer, turn, pos, mid: win.width / 2 })
  live.current = { answer, turn, pos, mid: win.width / 2 }

  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > TAP_SLOP && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderMove: (_, g) => { if (!busy.current) live.current.pos.setValue({ x: g.dx, y: g.dy * 0.2 }) },
    onPanResponderRelease: (_, g) => {
      const { answer: go, turn: flip, pos: p, mid } = live.current
      if (Math.abs(g.dx) < TAP_SLOP && Math.abs(g.dy) < TAP_SLOP) {
        // La tarjeta está centrada en la pantalla: mitad derecha, foto siguiente.
        flip(g.x0 > mid ? 1 : -1)
        return
      }
      if (Math.abs(g.dx) > THROW_PX || Math.abs(g.vx) > THROW_V) go(g.dx > 0, g.vx)
      else Animated.spring(p, { toValue: { x: 0, y: 0 }, useNativeDriver: true, speed: 18, bounciness: 5 }).start()
    },
    onPanResponderTerminate: () => {
      Animated.spring(live.current.pos, { toValue: { x: 0, y: 0 }, useNativeDriver: true, speed: 18, bounciness: 5 }).start()
    },
  })).current

  if (!card) return null

  const rotate = pos.x.interpolate({ inputRange: [-win.width, 0, win.width], outputRange: ['-7deg', '0deg', '7deg'] })
  const yesOpacity = pos.x.interpolate({ inputRange: [0, 70], outputRange: [0, 1], extrapolate: 'clamp' })
  const noOpacity = pos.x.interpolate({ inputRange: [-70, 0], outputRange: [1, 0], extrapolate: 'clamp' })
  // La de debajo crece y se aclara a medida que la de arriba se aparta.
  const lift = pos.x.interpolate({ inputRange: [-140, 0, 140], outputRange: [1, 0, 1], extrapolate: 'clamp' })
  const nextScale = lift.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1] })
  const nextOpacity = lift.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] })

  const face = (c: DeckCard, top: boolean) => {
    const at = Math.min(photoAt[c.id] ?? 0, Math.max(0, c.photos.length - 1))
    const photo = c.photos[at]
    return (
      <View style={{ flex: 1, backgroundColor: t.panel, borderWidth: 1, borderColor: t.line }}>
        <View style={{ flex: 1, backgroundColor: t.photo, overflow: 'hidden' }}>
          {photo ? <Image source={photo.url} recyclingKey={c.id} contentFit="cover" transition={120} style={{ flex: 1 }} accessible={false} /> : (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: font.mono, fontSize: 11, color: t.dim, letterSpacing: 1 }}>SIN FOTO</Text>
            </View>
          )}
          {c.photos.length > 1 ? (
            <View style={{ position: 'absolute', top: 8, left: 8, right: 8, flexDirection: 'row', gap: 4 }}>
              {c.photos.map((p, i) => (
                <View key={p.url} style={{ flex: 1, height: 3, backgroundColor: i === at ? '#F2F0EA' : 'rgba(242,240,234,0.35)' }} />
              ))}
            </View>
          ) : null}
          {photo?.credit ? (
            <View style={{ position: 'absolute', right: 0, bottom: 0, maxWidth: '80%', backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 6, paddingVertical: 3 }}>
              <Text numberOfLines={1} style={{ fontFamily: font.mono, fontSize: 8, color: '#F2F0EA', letterSpacing: 0.3 }}>{photo.credit}</Text>
            </View>
          ) : null}
          {top ? (
            <>
              <Animated.View style={{ position: 'absolute', top: 24, left: 16, opacity: yesOpacity, backgroundColor: t.ok, paddingHorizontal: 10, paddingVertical: 6 }}>
                <Text style={{ fontFamily: font.cond700, fontSize: 18, color: t.bg, letterSpacing: 0.9 }}>SÍ</Text>
              </Animated.View>
              <Animated.View style={{ position: 'absolute', top: 24, right: 16, opacity: noOpacity, backgroundColor: t.fg, paddingHorizontal: 10, paddingVertical: 6 }}>
                <Text style={{ fontFamily: font.cond700, fontSize: 18, color: t.bg, letterSpacing: 0.9 }}>NO</Text>
              </Animated.View>
            </>
          ) : null}
        </View>
        <View style={{ padding: 16, gap: 6, minHeight: 118 }}>
          {c.kicker ? <Text numberOfLines={1} style={{ fontFamily: font.mono600, fontSize: 11, color: t.dim, letterSpacing: 1 }}>{c.kicker}</Text> : null}
          <Text numberOfLines={2} style={{ fontFamily: font.cond700, fontSize: 28, lineHeight: 30, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.28 }}>{c.title}</Text>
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
            la misma vista, con la foto ya pintada, y no parpadea. */}
        {next ? (
          <Animated.View key={next.id} pointerEvents="none" style={[fill, { opacity: nextOpacity, transform: [{ scale: nextScale }] }]}>
            {face(next, false)}
          </Animated.View>
        ) : null}
        <Animated.View
          key={card.id}
          {...pan.panHandlers}
          accessible
          accessibilityLabel={`${card.kicker ? `${card.kicker}. ` : ''}${card.title}. ${card.body ?? ''} Desliza a la derecha si te interesa, a la izquierda si no.${many ? ' Toca la foto para ver más.' : ''}`}
          style={[fill, { transform: [{ translateX: pos.x }, { translateY: pos.y }, { rotate }] }]}
        >
          {face(card, true)}
        </Animated.View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable accessibilityRole="button" onPress={() => answer(false)} style={{ flex: 1, height: 56, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: t.fg }}>
          <Text style={{ fontFamily: font.cond700, fontSize: 17, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.68 }}>← {no}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => answer(true)} style={{ flex: 1.3, height: 56, alignItems: 'center', justifyContent: 'center', backgroundColor: t.accent }}>
          <Text style={{ fontFamily: font.cond700, fontSize: 17, color: t.onAccent, textTransform: 'uppercase', letterSpacing: 0.68 }}>{yes} →</Text>
        </Pressable>
      </View>
    </View>
  )
}
