import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: {
          50:  '#fff1f1',
          100: '#ffe0e0',
          200: '#ffc5c5',
          300: '#ff9d9d',
          400: '#ff6b6b',
          500: '#fa3333',
          600: '#e71111',
          700: '#c30a0a',
          800: '#a10d0d',
          900: '#851212',
          950: '#490404',
        },
        surface: {
          DEFAULT: 'rgb(var(--surface) / <alpha-value>)',
          muted:   'rgb(var(--surface-muted) / <alpha-value>)',
          subtle:  'rgb(var(--surface-subtle) / <alpha-value>)',
        },
        ink: {
          DEFAULT: 'rgb(var(--ink) / <alpha-value>)',
          muted:   'rgb(var(--ink-muted) / <alpha-value>)',
          faint:   'rgb(var(--ink-faint) / <alpha-value>)',
        },
      },
      fontFamily: {
        sans:    ['var(--font-inter)', 'system-ui', 'sans-serif'],
        display: ['var(--font-playfair)', 'Georgia', 'serif'],
      },
      fontSize: {
        // Token de cuerpo pequeño (11px) — reemplaza los text-[11px]/[11.5px]
        // arbitrarios que estaban por toda la app.
        '2xs': ['0.6875rem', { lineHeight: '1rem' }],
        'display-2xl': ['4.5rem',  { lineHeight: '1.1', letterSpacing: '-0.02em' }],
        'display-xl':  ['3.75rem', { lineHeight: '1.1', letterSpacing: '-0.02em' }],
        'display-lg':  ['3rem',    { lineHeight: '1.15', letterSpacing: '-0.015em' }],
        'display-md':  ['2.25rem', { lineHeight: '1.2', letterSpacing: '-0.01em' }],
        'display-sm':  ['1.875rem', { lineHeight: '1.25' }],
        'display-xs':  ['1.5rem',  { lineHeight: '1.3' }],
      },
      boxShadow: {
        card:         'var(--shadow-card)',
        'card-hover': 'var(--shadow-card-hover)',
        // Sombra de reposo de tarjetas del dashboard (antes literal arbitrario x5)
        'card-rest':  '0 1px 2px rgba(26,23,20,0.04)',
        hero:         '0 20px 60px 0 rgba(26,23,20,0.15)',
        floating:     '0 8px 32px 0 rgba(255,107,107,0.35)',
        modal:        '0 24px 80px 0 rgba(26,23,20,0.2)',
      },
      borderRadius: {
        '4xl': '2rem',
        '5xl': '2.5rem',
      },
      backgroundImage: {
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'gradient-conic':  'conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))',
        'card-overlay':    'linear-gradient(to top, rgba(26,23,20,0.85) 0%, rgba(26,23,20,0.3) 50%, transparent 100%)',
        'hero-overlay':    'linear-gradient(to right, rgba(26,23,20,0.7) 0%, rgba(26,23,20,0.2) 60%, transparent 100%)',
      },
      transitionTimingFunction: {
        spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
      },
      keyframes: {
        shimmer: {
          '0%':   { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
      animation: {
        shimmer: 'shimmer 1.8s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}

export default config
