import { useColorScheme } from 'react-native'

const dark = {
  bg: '#0F1012', fg: '#F2F0EA', body: '#DAD7D0', dim: '#9DA1A6', done: '#8A8E93',
  line: '#2A2D31', panel: '#17191C', ok: '#5FD08A', warn: '#F2B544', warnBg: '#221B0C',
  warnText: '#F4D58E', accent: '#FF5B3A', onAccent: '#0F1012', accentText: '#FF5B3A',
  photo: '#23262A', photoText: '#B6BABF', map: '#1B2A22', mapText: '#9FD3B4',
}

const light: typeof dark = {
  bg: '#F4F2EC', fg: '#0F1012', body: '#2B2D30', dim: '#5C6166', done: '#7A7E83',
  line: '#D9D6CE', panel: '#E9E6DE', ok: '#1E6B43', warn: '#8A5A0B', warnBg: '#F6E9C8',
  warnText: '#5E3E06', accent: '#FF5B3A', onAccent: '#0F1012', accentText: '#B8320F',
  photo: '#D5D2CA', photoText: '#4A4D51', map: '#CFE0D4', mapText: '#24402D',
}

export type Theme = typeof dark

// Sigue el sistema; oscuro por defecto si no hay valor.
export function useTheme(): Theme & { isDark: boolean } {
  const scheme = useColorScheme()
  const isDark = scheme !== 'light'
  return { ...(isDark ? dark : light), isDark }
}

// '#RRGGBB' con transparencia, para degradados que no viran a gris.
export function alpha(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

export const font = {
  mono: 'IBMPlexMono_400Regular',
  mono500: 'IBMPlexMono_500Medium',
  mono600: 'IBMPlexMono_600SemiBold',
  cond600: 'IBMPlexSansCondensed_600SemiBold',
  cond700: 'IBMPlexSansCondensed_700Bold',
  sans: 'IBMPlexSans_400Regular',
  // Sin fuente propia: Android usa la CJK del sistema.
  jp: undefined as string | undefined,
}
