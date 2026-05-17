import { cn } from '@/lib/utils'

interface TabiLogoProps {
  size?: 'sm' | 'md' | 'lg'
  className?: string
  /** Use on dark backgrounds — flips ink to white */
  dark?: boolean
}

const sizes = {
  //          kanji  divH  divMx  word   wordPx
  sm: { k: 28, dh: 22, dm: 8,  w: 19, lh: 1 },
  md: { k: 40, dh: 32, dm: 11, w: 28, lh: 1 },
  lg: { k: 56, dh: 44, dm: 14, w: 38, lh: 1 },
}

export function TabiLogo({ size = 'md', className, dark = false }: TabiLogoProps) {
  const s = sizes[size]

  return (
    <div className={cn('flex items-center select-none', className)}>
      {/* 旅 — Yuji Syuku brush calligraphy */}
      <span
        aria-hidden="true"
        style={{
          fontFamily:  '"Yuji Syuku", serif',
          fontSize:    s.k,
          lineHeight:  1,
          color:       dark ? 'rgba(255,255,255,0.88)' : '#1a1714',
          display:     'block',
          flexShrink:  0,
        }}
      >
        旅
      </span>

      {/* Divider */}
      <span
        aria-hidden="true"
        style={{
          display:    'block',
          width:      1.5,
          height:     s.dh,
          marginLeft: s.dm,
          marginRight: s.dm,
          background: dark ? 'rgba(255,255,255,0.18)' : 'rgba(26,23,20,0.14)',
          flexShrink: 0,
          borderRadius: 1,
        }}
      />

      {/* tabi — Playfair Display italic, bicolor */}
      <span
        style={{
          fontFamily:  'var(--font-playfair), Georgia, serif',
          fontStyle:   'italic',
          fontWeight:  800,
          fontSize:    s.w,
          lineHeight:  s.lh,
          display:     'block',
          flexShrink:  0,
        }}
      >
        <span style={{ color: dark ? 'rgba(255,255,255,0.9)' : '#1a1714' }}>ta</span>
        <span style={{ color: '#ff6b6b' }}>bi</span>
      </span>
    </div>
  )
}
