export const colors = {
  brand: {
    DEFAULT: '#FF6B6B',
    light:   '#FFB3B3',
    dark:    '#E71111',
  },
  surface: {
    DEFAULT: '#ffffff',
    muted:   '#f8f7f5',
    subtle:  '#f1ede8',
  },
  ink: {
    DEFAULT: '#1a1714',
    muted:   '#6b6560',
    faint:   '#a09890',
  },
} as const

export const radius = {
  sm:  '6px',
  md:  '10px',
  lg:  '14px',
  xl:  '20px',
  '2xl': '24px',
  '4xl': '32px',
  full: '9999px',
} as const

export const shadow = {
  card:      '0 2px 8px 0 rgba(26,23,20,0.06), 0 0 0 1px rgba(26,23,20,0.04)',
  cardHover: '0 8px 24px 0 rgba(26,23,20,0.12), 0 0 0 1px rgba(26,23,20,0.04)',
  hero:      '0 20px 60px 0 rgba(26,23,20,0.15)',
  floating:  '0 8px 32px 0 rgba(255,107,107,0.35)',
  modal:     '0 24px 80px 0 rgba(26,23,20,0.2)',
} as const

export const duration = {
  fast:   0.15,
  normal: 0.25,
  slow:   0.4,
} as const

export const easing = {
  spring:  [0.34, 1.56, 0.64, 1] as const,
  smooth:  [0.4, 0, 0.2, 1] as const,
  out:     [0, 0, 0.2, 1] as const,
} as const

export const sidebar = {
  width: 240,
} as const

export const bottomNav = {
  height: 64,
} as const
