'use client'

// Maleta de carga animada — el icono de Tabi (maleta con el monte Fuji + camino
// dentro y la etiqueta 旅 colgando). Para splash, login y cargas que llevan tiempo.
// Recreado en SVG (no el PNG) para animar cada parte. Solo CSS transform.
//
// Dos variantes de movimiento:
//   'hop'    — rebota con squash & stretch, la etiqueta se balancea y la sombra
//              pulsa. Para el splash grande y el login.
//   'tumble' — la maleta entera da una voltereta con un saltito (da vueltas).
//              Sin sombra ni balanceo suelto. Para el mini spinner inline
//              (p. ej. "Preguntar a la IA"), sustituye al reloj circular.

export function TabiLoader({ size = 96, label, className, variant = 'hop' }: {
  size?: number
  label?: string
  className?: string
  variant?: 'hop' | 'tumble'
}) {
  const tumble = variant === 'tumble'
  return (
    <div className={`inline-flex flex-col items-center ${label ? 'gap-4' : ''} ${className ?? ''}`}>
      <svg width={size} height={size * 1.16} viewBox="0 0 200 232" fill="none" role="img" aria-label="Cargando">
        {/* Sombra en el suelo — solo cuando rebota (al dar la voltereta no toca el suelo) */}
        {!tumble && (
          <ellipse className="tabi-loader-shadow" cx="100" cy="222" rx="46" ry="7" fill="#1a1714" />
        )}

        {/* En 'tumble' todo (maleta + etiqueta) gira junto desde el centro.
            En 'hop' la maleta rebota y la etiqueta se balancea por separado. */}
        <g className={tumble ? 'tabi-loader-tumble' : undefined}>
          {/* Maleta */}
          <g className={tumble ? undefined : 'tabi-loader-bag'}>
            {/* Asa */}
            <path d="M74 72 V56 a10 10 0 0 1 10 -10 h32 a10 10 0 0 1 10 10 V72"
                  stroke="#2b3a4a" strokeWidth="7" strokeLinecap="round" fill="none" />
            {/* Cuerpo */}
            <rect x="42" y="68" width="116" height="112" rx="20" fill="#f4efe6" stroke="#2b3a4a" strokeWidth="8" />
            {/* Recorte del interior para la escena */}
            <clipPath id="tabi-bag-clip">
              <rect x="47" y="73" width="106" height="102" rx="15" />
            </clipPath>
            <g clipPath="url(#tabi-bag-clip)">
              {/* cielo cálido */}
              <rect x="47" y="73" width="106" height="102" fill="#f7ede4" />
              {/* montaña (Fuji) */}
              <path d="M47 176 L92 108 L118 140 L138 118 L153 176 Z" fill="#38495c" />
              {/* nieve del pico */}
              <path d="M92 108 L82 122 q10 -6 20 0 Z" fill="#f4efe6" />
              {/* camino serpenteante */}
              <path d="M100 176 q-6 -22 8 -34 q12 -10 2 -26" stroke="#f4efe6" strokeWidth="7" fill="none" strokeLinecap="round" opacity="0.9" />
            </g>
            {/* Costura central */}
            <line x1="80" y1="70" x2="80" y2="178" stroke="#2b3a4a" strokeWidth="5" opacity="0.85" />
            {/* Patas */}
            <rect x="58" y="178" width="16" height="12" rx="4" fill="#2b3a4a" />
            <rect x="126" y="178" width="16" height="12" rx="4" fill="#2b3a4a" />
          </g>

          {/* Etiqueta 旅 (en 'hop' se balancea colgando del asa) */}
          <g className={tumble ? undefined : 'tabi-loader-tag'}>
            <path d="M119 58 q10 -4 16 6" stroke="#2b3a4a" strokeWidth="3.5" fill="none" strokeLinecap="round" />
            <path d="M132 64 l22 8 8 22 -14 26 -24 -9 -6 -24 Z" fill="#ff6b6b" stroke="#e14b4b" strokeWidth="2" />
            <circle cx="141" cy="74" r="3" fill="#f4efe6" />
            <text x="146" y="100" fontSize="22" fontWeight="700" fill="#f4efe6" textAnchor="middle"
                  fontFamily="system-ui, sans-serif">旅</text>
          </g>
        </g>
      </svg>

      {label && (
        <p className="text-[12px] tracking-wide text-ink-faint flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-brand-400 animate-pulse" />
          {label}
        </p>
      )}
    </div>
  )
}
