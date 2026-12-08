import { useEffect, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import type { PressableProps, StyleProp, ViewStyle } from 'react-native'
import Animated, {
  FadeInDown, useAnimatedScrollHandler, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming,
} from 'react-native-reanimated'
import { alpha, font, useTheme } from '../theme'

const APressable = Animated.createAnimatedComponent(Pressable)

// Botón que cede un poco al tocarlo.
export function Tap({ style, children, ...rest }: Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; children?: React.ReactNode }) {
  const scale = useSharedValue(1)
  const pressed = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }))
  return (
    <APressable
      {...rest}
      onPressIn={() => { scale.set(withTiming(0.97, { duration: 90 })) }}
      onPressOut={() => { scale.set(withTiming(1, { duration: 180 })) }}
      style={[style, pressed]}
    >
      {children}
    </APressable>
  )
}

// Entrada escalonada de bloques y filas. Con "reducir movimiento" no anima.
export function Enter({ index = 0, style, children }: { index?: number; style?: StyleProp<ViewStyle>; children?: React.ReactNode }) {
  return (
    <Animated.View entering={FadeInDown.delay(Math.min(index, 10) * 55).duration(360)} style={style}>
      {children}
    </Animated.View>
  )
}

// Desplazamiento de la foto de cabecera al hacer scroll.
export function useParallax() {
  const y = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler(e => { y.set(e.contentOffset.y) })
  const imageStyle = useAnimatedStyle(() => {
    const v = y.get()
    return { transform: [{ translateY: v > 0 ? v * 0.45 : 0 }, { scale: v < 0 ? 1 - v / 300 : 1 }] }
  })
  return { onScroll, imageStyle }
}

// Degradado del fondo sobre una foto: 'down' oscurece hacia abajo, 'up' hacia arriba.
export function Scrim({ height, to = 'down', color }: { height: number; to?: 'down' | 'up'; color?: string }) {
  const t = useTheme()
  const c = color ?? t.bg
  const gradient = to === 'down'
    ? `linear-gradient(to bottom, ${alpha(c, 0)} 0%, ${alpha(c, 0.82)} 62%, ${c} 100%)`
    : `linear-gradient(to top, ${alpha(c, 0)} 0%, ${alpha(c, 0.78)} 100%)`
  return (
    <View
      pointerEvents="none"
      style={[
        { position: 'absolute', left: 0, right: 0, height, experimental_backgroundImage: gradient },
        to === 'down' ? { bottom: 0 } : { top: 0 },
      ]}
    />
  )
}

function FlapCell({ ch, index, size, still }: { ch: string; index: number; size: number; still: boolean }) {
  const t = useTheme()
  const isDigit = ch >= '0' && ch <= '9'
  const [rolling, setRolling] = useState<string | null>(null)

  useEffect(() => {
    if (still || !isDigit) return
    let n = 0
    const total = 9 + index * 5
    const id = setInterval(() => {
      n += 1
      if (n >= total) {
        setRolling(null)
        clearInterval(id)
      } else {
        setRolling(String((Number(ch) + total - n) % 10))
      }
    }, 55)
    return () => clearInterval(id)
  }, [ch, index, isDigit, still])

  const bg = t.isDark ? '#000000' : t.fg
  const fg = t.isDark ? t.fg : t.bg
  return (
    <View style={{ width: Math.round(size * 0.74), height: Math.round(size * 1.3), backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: font.mono600, fontSize: size, lineHeight: Math.round(size * 1.2), color: fg }}>{rolling ?? ch}</Text>
      <View style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 1.5, backgroundColor: t.bg, opacity: 0.9 }} />
    </View>
  )
}

// Cifras de panel de salidas: cada casilla rueda hasta su número.
export function Flap({ value, size = 44, label }: { value: string; size?: number; label?: string }) {
  const still = useReducedMotion()
  return (
    <View accessible accessibilityLabel={label ?? value} style={{ flexDirection: 'row', gap: 3 }}>
      {value.split('').map((ch, i) => <FlapCell key={i} ch={ch} index={i} size={size} still={still} />)}
    </View>
  )
}

// Etiqueta rectangular en monoespaciada.
export function Chip({ text, bg, fg }: { text: string; bg: string; fg: string }) {
  return (
    <View style={{ alignSelf: 'flex-start', backgroundColor: bg, paddingHorizontal: 9, height: 26, justifyContent: 'center' }}>
      <Text numberOfLines={1} style={{ fontFamily: font.mono600, fontSize: 11, color: fg, letterSpacing: 0.77 }}>{text}</Text>
    </View>
  )
}
