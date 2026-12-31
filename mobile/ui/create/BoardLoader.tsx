import { useEffect, useState } from 'react'
import { Text, View } from 'react-native'
import { useReducedMotion } from 'react-native-reanimated'
import { font, useTheme } from '../../theme'

const LETTERS = 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ'
const FIRST = 5 // vueltas de la primera casilla; cada una de las siguientes da una más

// Espera en forma de panel de salidas: las casillas pasan letras hasta fijar el
// texto, una palabra por fila. Con "reducir movimiento" sale ya fijo.
export function BoardLoader({ text }: { text: string }) {
  const t = useTheme()
  const still = useReducedMotion()
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (still) return
    let n = 0
    const id = setInterval(() => {
      n += 1
      setTick(n)
      if (n >= FIRST + text.length) clearInterval(id)
    }, 70)
    return () => clearInterval(id)
  }, [text, still])

  const bg = t.isDark ? '#000000' : t.fg
  const fg = t.isDark ? t.fg : t.bg
  let at = 0
  const rows = text.split(' ').map(word => word.split('').map(ch => {
    const left = still ? 0 : Math.max(0, FIRST + at - tick)
    at += 1
    const i = LETTERS.indexOf(ch)
    return left > 0 && i >= 0 ? LETTERS[(i + LETTERS.length - (left % LETTERS.length)) % LETTERS.length] : ch
  }))

  return (
    <View accessible accessibilityLabel={text} accessibilityLiveRegion="polite" style={{ gap: 6 }}>
      {rows.map((row, r) => (
        <View key={r} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 3 }}>
          {row.map((ch, i) => (
            <View key={i} style={{ width: 22, height: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: bg }}>
              {/* La casilla tiene tamaño fijo: la letra no crece (el texto va en la etiqueta accesible) */}
              <Text allowFontScaling={false} style={{ fontFamily: font.mono600, fontSize: 18, color: fg }}>{ch}</Text>
              <View style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 1.5, backgroundColor: t.bg, opacity: 0.9 }} />
            </View>
          ))}
        </View>
      ))}
    </View>
  )
}
