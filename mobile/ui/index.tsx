import { useEffect, useRef, useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import type { PressableProps, StyleProp, ViewStyle } from 'react-native'
import Animated, {
  FadeInDown, useAnimatedScrollHandler, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming,
} from 'react-native-reanimated'
import { alpha, font, useTheme } from '../theme'
import { formatDayDate, localDateString } from '../data/places'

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
      {/* Casilla de tamaño fijo: la cifra ya es grande y no escala con la letra del sistema */}
      <Text allowFontScaling={false} style={{ fontFamily: font.mono600, fontSize: size, lineHeight: Math.round(size * 1.2), color: fg }}>{rolling ?? ch}</Text>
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

const DAY_CHIP = 54

// Tira horizontal de días; se coloca sola en el elegido.
export function DayStrip({ days, index, onSelect, inset = 20 }: { days: { id: string; number: number; date: string | null }[]; index: number; onSelect: (i: number) => void; inset?: number }) {
  const t = useTheme()
  const strip = useRef<React.ComponentRef<typeof ScrollView>>(null)
  const today = localDateString()
  useEffect(() => {
    strip.current?.scrollTo({ x: Math.max(0, (index - 2) * DAY_CHIP), animated: false })
  }, [index, days.length])
  return (
    <ScrollView
      ref={strip}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ flexGrow: 0 }}
      contentContainerStyle={{ paddingHorizontal: inset, gap: 6 }}
    >
      {days.map((d, i) => {
        const selected = i === index
        const isToday = d.date === today
        const wd = formatDayDate(d.date)?.split(' ')[0] ?? ''
        return (
          <Pressable
            key={d.id}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={`Día ${d.number}${isToday ? ', hoy' : ''}`}
            onPress={() => onSelect(i)}
            style={{ width: DAY_CHIP - 6, height: 54, alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: selected ? t.accent : t.panel }}
          >
            <Text style={{ fontFamily: font.mono600, fontSize: 18, lineHeight: 21, color: selected ? t.onAccent : t.fg }}>{String(d.number).padStart(2, '0')}</Text>
            <Text style={{ fontFamily: font.mono, fontSize: 9, letterSpacing: 0.54, color: selected ? t.onAccent : isToday ? t.accentText : t.dim }}>{isToday ? 'HOY' : wd}</Text>
          </Pressable>
        )
      })}
    </ScrollView>
  )
}

export type TabKey ='hoy' | 'mapa' | 'viaje' | 'entradas'
const TABS: { key: TabKey; label: string }[] = [
  { key: 'hoy', label: 'Hoy' }, { key: 'mapa', label: 'Mapa' }, { key: 'viaje', label: 'Viaje' }, { key: 'entradas', label: 'Entradas' },
]

// Barra inferior del viaje. Las pestañas sin `onPress` aún no existen y salen apagadas.
export function TabBar({ active, bottom, onPress }: { active: TabKey; bottom: number; onPress: Partial<Record<TabKey, () => void>> }) {
  const t = useTheme()
  return (
    <View accessibilityRole="tablist" style={{ height: 64 + bottom, paddingBottom: bottom, borderTopWidth: 1, borderTopColor: t.line, flexDirection: 'row', backgroundColor: t.bg }}>
      {TABS.map(tab => {
        const selected = tab.key === active
        const go = onPress[tab.key]
        const off = !selected && !go
        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityState={{ selected, disabled: off }}
            accessibilityLabel={off ? `${tab.label}, próximamente` : tab.label}
            disabled={selected || off}
            onPress={go}
            style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: selected ? t.fg : undefined }}
          >
            {/* La barra tiene alto fijo: la letra crece hasta un tope y nunca se parte */}
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.4} style={{ fontFamily: font.cond700, fontSize: 14, textTransform: 'uppercase', letterSpacing: 0.84, color: selected ? t.bg : off ? t.done : t.fg }}>{tab.label}</Text>
            {off ? <Text style={{ fontFamily: font.mono, fontSize: 8, letterSpacing: 0.8, color: t.done }}>PRONTO</Text> : null}
          </Pressable>
        )
      })}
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
